"""Geocode addresses with the US Census batch geocoder, caching results in raw/census/geocodes/.

Usage:
    uv run python -m ingest.sources.census_geocode                    # new keys only
    uv run python -m ingest.sources.census_geocode --retry-unmatched 90
    uv run python -m ingest.sources.census_geocode --limit 200        # try a small batch

Input: $LAKE_ROOT/lake/intermediate/int_geocode_requests.parquet (built by dbt):
    geocode_key, kind, candidates (list of street strings to try in order), city, state

Stability contract:
  * The cache is the source of truth, not the API. A key is sent once; its result is kept
    forever (append-only parquet files, like any other landed data).
  * Results are stamped with RULE_VERSION (how candidates are built) and BENCHMARK (which Census
    address-range vintage). The benchmark is pinned, not "Current", so the same input always
    maps to the same output. Changing either constant re-geocodes everything into new rows;
    staging decides which version wins.
  * --retry-unmatched N re-sends keys whose latest result is a No_Match/Tie older than N days,
    since Census reference data improves over time.
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import csv
import datetime as dt
import io
import sys
import tempfile
import time
from pathlib import Path

import duckdb
import requests

from ingest.land import lake_root, land_file

URL = "https://geocoding.geo.census.gov/geocoder/locations/addressbatch"
BENCHMARK = "Public_AR_ACS2026"
# Must match vars.geocode_rule_version in transform/dbt_project.yml.
# v1: hundred-blocks try NN50 then NN00; exact addresses as published
# v2: + TIGER street-name normalization (STATE LOOP 288, I 35E) and suite/unit stripping
# v3: + odd-numbered candidates (NN51, NN01): TIGER ranges are per street side
RULE_VERSION = "v3"
BATCH = 1000          # API max is 10k; smaller batches time out less and parallelize
WORKERS = 4
UA = {"User-Agent": "datalake-geocoder/0.1"}


def requests_path(root: Path) -> Path:
    return root / "lake" / "intermediate" / "int_geocode_requests.parquet"


def cache_glob(root: Path) -> str:
    return str(root / "raw" / "census" / "geocodes" / "*" / "*.parquet")


def pending(con, root: Path, retry_days: int | None, limit: int | None) -> list[tuple]:
    req = requests_path(root)
    if not req.exists():
        sys.exit(f"geocode: {req} not found; run `dbt build -s +int_geocode_requests` first")
    has_cache = bool(list((root / "raw" / "census" / "geocodes").glob("*/*.parquet")))
    if has_cache:
        con.execute(f"""
            create temp view cache as
            select * from read_parquet('{cache_glob(root)}', union_by_name=true)
            where rule_version = '{RULE_VERSION}' and benchmark = '{BENCHMARK}'
            qualify row_number() over (partition by geocode_key order by geocoded_at desc) = 1
        """)
    else:
        con.execute("create temp view cache as select null::varchar geocode_key, "
                    "null::varchar match_status, null::timestamp geocoded_at where false")
    retry = (f"or (c.match_status <> 'Match' and c.geocoded_at < now() - interval {int(retry_days)} day)"
             if retry_days is not None else "")
    sql = f"""
        select r.geocode_key, r.candidates, r.city, r.state
        from read_parquet('{req}') r
        left join cache c using (geocode_key)
        where c.geocode_key is null {retry}
        order by r.geocode_key
        {f'limit {int(limit)}' if limit else ''}
    """
    return con.execute(sql).fetchall()


def geocode_batch(rows: list[tuple[str, str, str, str]]) -> dict[str, list[str]]:
    """rows: (id, street, city, state). Returns id -> raw response columns."""
    buf = io.StringIO()
    w = csv.writer(buf)
    for rid, street, city, state in rows:
        w.writerow([rid, street, city, state, ""])
    files = {"addressFile": ("batch.csv", buf.getvalue(), "text/csv")}
    for attempt in range(1, 4):
        try:
            r = requests.post(URL, files=files, data={"benchmark": BENCHMARK},
                              headers=UA, timeout=600)
            r.raise_for_status()
            return {rec[0]: rec for rec in csv.reader(io.StringIO(r.text)) if rec}
        except requests.RequestException as e:
            if attempt == 3:
                raise
            print(f"  batch retry {attempt}: {e}", file=sys.stderr)
            time.sleep(10 * attempt)
    return {}


def run_round(items: list[tuple[str, str, str, str]]) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    chunks = [items[i:i + BATCH] for i in range(0, len(items), BATCH)]
    with cf.ThreadPoolExecutor(WORKERS) as ex:
        for i, res in enumerate(ex.map(geocode_batch, chunks), 1):
            out.update(res)
            print(f"  batch {i}/{len(chunks)} done", file=sys.stderr)
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="census_geocode", description=__doc__.splitlines()[0])
    ap.add_argument("--retry-unmatched", type=int, metavar="DAYS",
                    help="also re-send keys whose latest result is unmatched and older than DAYS")
    ap.add_argument("--limit", type=int, help="geocode at most N keys (for testing)")
    a = ap.parse_args(argv)

    root = lake_root()
    con = duckdb.connect()
    todo = pending(con, root, a.retry_unmatched, a.limit)
    if not todo:
        print("geocode: nothing new to geocode")
        return 0
    print(f"geocode: {len(todo)} keys to geocode (benchmark={BENCHMARK}, rule={RULE_VERSION})")

    # Try each key's candidates in order; later rounds only carry keys still unmatched.
    results: dict[str, dict] = {}
    unresolved = {k: (cands, city, state) for k, cands, city, state in todo}
    max_rounds = max(len(c) for c, _, _ in unresolved.values())
    for rnd in range(max_rounds):
        items, ids = [], {}
        for key, (cands, city, state) in unresolved.items():
            if rnd < len(cands):
                rid = str(len(items))
                ids[rid] = (key, cands[rnd])
                items.append((rid, cands[rnd], city, state))
        if not items:
            break
        print(f"round {rnd + 1}: {len(items)} addresses", file=sys.stderr)
        resp = run_round(items)
        now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
        for rid, (key, street) in ids.items():
            rec = resp.get(rid, [])
            status = rec[2] if len(rec) > 2 else "Error"
            lon = lat = None
            if status == "Match" and len(rec) > 5 and "," in rec[5]:
                lon, lat = (float(x) for x in rec[5].split(","))
            results[key] = {
                "geocode_key": key,
                "input_address": street,
                "candidate_rank": rnd + 1,
                "match_status": status,
                "match_type": rec[3] if status == "Match" else None,
                "matched_address": rec[4] if status == "Match" else None,
                "longitude": lon,
                "latitude": lat,
                "tiger_line_id": rec[6] if status == "Match" and len(rec) > 6 else None,
                "side": rec[7] if status == "Match" and len(rec) > 7 else None,
                "benchmark": BENCHMARK,
                "rule_version": RULE_VERSION,
                "geocoded_at": now,
            }
            if status == "Match":
                unresolved.pop(key)

    # API errors are not cached, so the next run retries them.
    rows = [r for r in results.values() if r["match_status"] != "Error"]
    errors = len(results) - len(rows)
    types = {"candidate_rank": "integer", "longitude": "double", "latitude": "double",
             "geocoded_at": "timestamp"}
    if rows:
        cols = list(rows[0])
        con.execute("create temp table out (" + ", ".join(
            f"{c} {types.get(c, 'varchar')}" for c in cols) + ")")
        con.executemany(f"insert into out values ({', '.join('?' * len(cols))})",
                        [[r[c] for c in cols] for r in rows])
        stamp = dt.datetime.now().strftime("%H%M%S")
        with tempfile.TemporaryDirectory() as td:
            tmp = Path(td) / f"geocodes_{stamp}.parquet"
            con.execute(f"copy out to '{tmp}' (format parquet)")
            land_file(tmp, tmp.name, "census", "geocodes", origin=f"{URL}?benchmark={BENCHMARK}")

    summary = con.execute("select match_status, count(*) from out group by 1 order by 2 desc").fetchall() if rows else []
    print("geocode: " + ", ".join(f"{s}={n}" for s, n in summary) + (f", errors={errors} (will retry)" if errors else ""))
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
