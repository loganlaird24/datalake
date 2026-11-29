"""land: copy a file or URL into the raw/ landing zone with hash dedupe and a manifest.

Usage:
    land <file|url> --source chase --dataset transactions [--private] [--force]

Layout:
    $LAKE_ROOT/raw/<source>/<dataset>/ingested=YYYY-MM-DD/<filename>
    $LAKE_ROOT/private/raw/...            (with --private)
    $LAKE_ROOT/_manifest/ingestions.parquet  (one row per landed file)

Raw is immutable and append-only: a file whose sha256 is already in the manifest for the
same source/dataset is skipped. Schema drift is handled at read time with union_by_name=true.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import os
import re
import shutil
import sys
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

import duckdb

NAME_RE = re.compile(r"^[a-z0-9][a-z0-9_]*$")


def lake_root() -> Path:
    return Path(os.environ.get("LAKE_ROOT", "./data")).expanduser().resolve()


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch(src: str, tmpdir: Path) -> tuple[Path, str]:
    """Return a local path for src (downloading URLs) and the filename to land it as."""
    if re.match(r"^https?://", src):
        name = Path(urllib.parse.urlparse(src).path).name or "download"
        dest = tmpdir / name
        req = urllib.request.Request(src, headers={"User-Agent": "datalake-land/0.1"})
        with urllib.request.urlopen(req, timeout=120) as r, dest.open("wb") as f:
            shutil.copyfileobj(r, f)
        return dest, name
    p = Path(src).expanduser()
    if not p.is_file():
        sys.exit(f"land: not a file: {src}")
    return p, p.name


def manifest_path(root: Path) -> Path:
    return root / "_manifest" / "ingestions.parquet"


def already_landed(con, manifest: Path, source: str, dataset: str, digest: str) -> str | None:
    if not manifest.exists():
        return None
    row = con.execute(
        "SELECT landed_path FROM read_parquet(?) WHERE source=? AND dataset=? AND sha256=? LIMIT 1",
        [str(manifest), source, dataset, digest],
    ).fetchone()
    return row[0] if row else None


def append_manifest(con, manifest: Path, row: dict) -> None:
    manifest.parent.mkdir(parents=True, exist_ok=True)
    cols = ", ".join(f"? AS {k}" for k in row)
    con.execute(f"CREATE TEMP TABLE new_row AS SELECT {cols}", list(row.values()))
    if manifest.exists():
        con.execute("CREATE TEMP TABLE m AS SELECT * FROM read_parquet(?) UNION ALL BY NAME SELECT * FROM new_row", [str(manifest)])
    else:
        con.execute("CREATE TEMP TABLE m AS SELECT * FROM new_row")
    tmp = manifest.with_suffix(".parquet.tmp")
    con.execute(f"COPY m TO '{tmp}' (FORMAT parquet)")
    tmp.replace(manifest)  # atomic swap


def land_file(local: Path, name: str, source: str, dataset: str, *, private: bool = False,
              force: bool = False, origin: str | None = None) -> Path | None:
    """Land a local file. Returns the landed path, or None if an identical file was seen before."""
    for label, val in (("source", source), ("dataset", dataset)):
        if not NAME_RE.match(val):
            sys.exit(f"land: --{label} must be lowercase snake_case, got {val!r}")

    root = lake_root()
    base = root / "private" if private else root
    today = dt.date.today().isoformat()
    digest = sha256_of(local)
    con = duckdb.connect()
    manifest = manifest_path(root)

    prior = already_landed(con, manifest, source, dataset, digest)
    if prior and not force:
        print(f"skip: identical file already landed at {prior}")
        return None

    dest_dir = base / "raw" / source / dataset / f"ingested={today}"
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / name
    if dest.exists():  # same name, different content, same day
        stem, _, ext = name.partition(".")
        dest = dest_dir / f"{stem}__{digest[:8]}.{ext}"
    shutil.copy2(local, dest)

    append_manifest(con, manifest, {
        "ingested_at": dt.datetime.now(dt.timezone.utc).replace(tzinfo=None),
        "source": source,
        "dataset": dataset,
        "private": private,
        "origin": origin or str(local),
        "landed_path": str(dest.relative_to(root)),
        "bytes": dest.stat().st_size,
        "sha256": digest,
    })
    print(f"landed: {dest.relative_to(root)} ({dest.stat().st_size:,} bytes)")
    return dest


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(prog="land", description=__doc__.splitlines()[0])
    ap.add_argument("src", help="local file path or http(s) URL")
    ap.add_argument("--source", required=True, help="system it came from, e.g. chase, ico")
    ap.add_argument("--dataset", required=True, help="dataset within the source, e.g. transactions")
    ap.add_argument("--private", action="store_true", help="land under private/ (never published)")
    ap.add_argument("--force", action="store_true", help="land even if the hash was seen before")
    ap.add_argument("--name", help="filename to land as (default: from path/URL)")
    ap.add_argument("--origin", help="record this as the origin instead of src (e.g. the real URL)")
    a = ap.parse_args(argv)

    with tempfile.TemporaryDirectory() as td:
        local, name = fetch(a.src, Path(td))
        land_file(local, a.name or name, a.source, a.dataset, private=a.private,
                  force=a.force, origin=a.origin or a.src)


if __name__ == "__main__":
    main()
