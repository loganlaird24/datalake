"""Land City of Denton open data (CKAN, https://data.cityofdenton.com) into raw/denton/<dataset>/.

Usage:
    uv run python -m ingest.sources.denton             # all datasets
    uv run python -m ingest.sources.denton crime_current health_scores
    uv run python -m ingest.sources.denton --list

How it works:
  * DATASETS maps our dataset name -> CKAN package. Every DataStore-backed resource in the package
    is pulled through /datastore/dump/<resource_id>, which returns clean CSV even when the
    published file is XLSX, so every dataset lands in one format.
  * A resource is only downloaded when CKAN says it changed since we last landed it
    (resource last_modified vs. the manifest's ingested_at for that origin URL).
  * Files are gzipped deterministically (mtime=0) so land's sha256 dedupe still works; a
    re-published file with identical content is skipped.
  * Each run records the package's current resource list in _manifest/listings.parquet;
    staging reads only those resources (see transform/macros/latest_snapshot.sql).
  * Datasets with personal data about private individuals land under private/ (never in git/CI);
    their staging models drop those columns.
"""
from __future__ import annotations

import argparse
import datetime as dt
import gzip
import json
import re
import shutil
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

import duckdb

from ingest.land import land_file, lake_root, manifest_path

BASE = "https://data.cityofdenton.com"
UA = {"User-Agent": "datalake-denton/0.1"}

# dataset -> (ckan package name, private?)
DATASETS: dict[str, tuple[str, bool]] = {
    # public safety
    "crime_current": ("denton-crime-data", False),           # 2019-11 -> today, refreshed daily
    "crime_historic": ("crime-dataset", False),              # 2008-12 -> 2019-11, frozen
    # health
    "health_scores": ("restaurant-health-scores", False),
    # development
    "building_permits": ("building-safety-yearly-permits", False),
    "building_releases": ("ffbf8782-b192-4f73-89e3-2a6167a60cc5", False),
    # finance
    "budget_actuals": ("city-of-denton-operating-budget-actuals", False),
    "ap_checks": ("city-of-denton-ap-check-register", False),
    "ap_wires": ("city-of-denton-ap-wire-payment", False),
    "pcard": ("city-of-denton-p-card", False),
    "payroll_costs": ("payroll-costs", False),
    # environment (2014-2018, frozen)
    "watershed_sensors": ("watershed-environmental-sensors", False),
    # municipal court: names/addresses/ages of private people -> private namespace
    "traffic_violations": ("traffic-violations", True),
    "traffic_closed_cases": ("traffic-closed-cases", True),
    "dsc_list": ("dsc-listing", True),
}


def ckan(action: str, **params) -> dict:
    qs = "&".join(f"{k}={v}" for k, v in params.items())
    req = urllib.request.Request(f"{BASE}/api/3/action/{action}?{qs}", headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        body = json.load(r)
    if not body.get("success"):
        raise RuntimeError(f"CKAN {action} failed: {body.get('error')}")
    return body["result"]


def slug(s: str) -> str:
    s = re.sub(r"\.(csv|xlsx?|json)$", "", s.strip(), flags=re.I)
    return re.sub(r"[^a-z0-9]+", "_", s.lower()).strip("_")


def last_landed(origin: str) -> dt.datetime | None:
    m = manifest_path(lake_root())
    if not m.exists():
        return None
    row = duckdb.execute(
        "SELECT max(ingested_at) FROM read_parquet(?) WHERE origin = ?", [str(m), origin]
    ).fetchone()
    return row[0] if row else None


def parse_ts(s: str | None) -> dt.datetime | None:
    return dt.datetime.fromisoformat(s) if s else None


def download_gz(url: str, dest: Path, retries: int = 3) -> None:
    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=600) as r, dest.open("wb") as raw, \
                    gzip.GzipFile(fileobj=raw, mode="wb", mtime=0, filename="") as gz:
                shutil.copyfileobj(r, gz, 1 << 20)
            return
        except Exception as e:  # noqa: BLE001 - network flakiness; retry then surface
            if attempt == retries:
                raise
            print(f"  retry {attempt} after error: {e}", file=sys.stderr)
            time.sleep(5 * attempt)


def listings_path() -> Path:
    return lake_root() / "_manifest" / "listings.parquet"


def write_listing(dataset: str, rows: list[dict]) -> None:
    """Replace this dataset's rows in _manifest/listings.parquet with what CKAN lists right now.

    Staging's latest_snapshot() reads only resources in the current listing, keyed by resource
    (origin URL), so two resources with the same name both count, and a resource the city
    deleted or re-created under a new id stops counting instead of doubling rows.
    """
    path = listings_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".parquet.tmp")
    con = duckdb.connect()
    con.execute("CREATE TABLE new (source VARCHAR, dataset VARCHAR, resource_id VARCHAR, "
                "name VARCHAR, origin VARCHAR, listed_at TIMESTAMP)")
    con.executemany("INSERT INTO new VALUES (?, ?, ?, ?, ?, ?)",
                    [[r["source"], r["dataset"], r["resource_id"], r["name"], r["origin"],
                      r["listed_at"]] for r in rows])
    keep = (f"SELECT * FROM read_parquet('{path}') WHERE NOT (source = 'denton' AND dataset = ?)"
            if path.exists() else "SELECT * FROM new WHERE false")
    con.execute(f"COPY ({keep} UNION ALL BY NAME SELECT * FROM new ORDER BY source, dataset, name)"
                f" TO '{tmp}' (FORMAT parquet)", [dataset] if path.exists() else [])
    tmp.replace(path)  # atomic swap


def land_dataset(name: str, package: str, private: bool, force: bool) -> tuple[int, int, int]:
    pkg = ckan("package_show", id=package)
    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    listing = [
        {"source": "denton", "dataset": name, "resource_id": res["id"],
         "name": res.get("name") or res["id"], "listed_at": now,
         "origin": f"{BASE}/datastore/dump/{res['id']}?format=csv"}
        for res in pkg["resources"] if res.get("datastore_active")
    ]
    landed = skipped = failed = 0
    for res in pkg["resources"]:
        if not res.get("datastore_active"):
            continue
        origin = f"{BASE}/datastore/dump/{res['id']}?format=csv"
        changed = parse_ts(res.get("last_modified")) or parse_ts(res.get("metadata_modified"))
        prev = last_landed(origin)
        if not force and prev and changed and changed <= prev:
            skipped += 1
            continue
        fname = f"{slug(res.get('name') or res['id'])}.csv.gz"
        try:
            with tempfile.TemporaryDirectory() as td:
                tmp = Path(td) / fname
                download_gz(origin, tmp)
                out = land_file(tmp, fname, "denton", name, private=private, force=force,
                                origin=origin)
                landed += out is not None
                skipped += out is None
        except Exception as e:  # noqa: BLE001 - one bad resource shouldn't stop the run
            failed += 1
            print(f"  FAILED {name}/{fname}: {e}", file=sys.stderr)
    # recorded even if a download failed: the listing is what CKAN publishes, and staging still
    # falls back to the newest copy we already hold for a resource that failed today. An empty
    # listing is treated as a CKAN glitch and leaves the previous listing in place.
    if listing:
        write_listing(name, listing)
    return landed, skipped, failed


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="denton", description=__doc__.splitlines()[0])
    ap.add_argument("datasets", nargs="*", help="subset of datasets (default: all)")
    ap.add_argument("--force", action="store_true", help="re-download even if unchanged")
    ap.add_argument("--list", action="store_true", help="list configured datasets and exit")
    a = ap.parse_args(argv)

    if a.list:
        for k, (pkg, priv) in DATASETS.items():
            print(f"{k:22} {pkg:45} {'private' if priv else 'public'}")
        return 0
    unknown = set(a.datasets) - DATASETS.keys()
    if unknown:
        sys.exit(f"denton: unknown dataset(s): {', '.join(sorted(unknown))}")

    total_failed = 0
    for name in a.datasets or DATASETS:
        pkg, priv = DATASETS[name]
        landed, skipped, failed = land_dataset(name, pkg, priv, a.force)
        total_failed += failed
        print(f"{name}: landed={landed} unchanged={skipped} failed={failed}")
    return 1 if total_failed else 0


if __name__ == "__main__":
    sys.exit(main())
