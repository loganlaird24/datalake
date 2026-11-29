# datalake

A single-analyst lakehouse on one laptop: **DuckDB + dbt + Parquet + git**, no servers.
One habit for landing any data, SQL on it immediately, and a dbt layer for what's worth keeping.

```
 file / URL / API
        │  land  (sha256 dedupe, manifest row)
        ▼
 data/raw/<source>/<dataset>/ingested=YYYY-MM-DD/   Bronze: as received, immutable
        │  dbt staging (external)
        ▼
 data/lake/staging/stg_<source>__<dataset>.parquet  Silver: typed, renamed, deduped
        │  dbt marts
        ▼
 data/warehouse.duckdb  →  marts.fct_* / dim_*      Gold: analysis-ready
```

Every path derives from `LAKE_ROOT` (default `./data`, set by `.mise.toml`), so the lake can
later move to `s3://lake` (MinIO / Cloudflare R2) without touching models.

## The loop

```bash
# 1. land it
land ~/Downloads/export.csv --source chase --dataset transactions --private
land "https://example.com/file.csv" --source acme --dataset widgets --name widgets.csv

# 2. query it right away
wh            # harlequin on warehouse.duckdb, with raw.<source>__<dataset> views
wh --cli      # plain duckdb CLI

# 3. keep it: add a source + stg_ model, then
cd transform && dbt build
```

Recurring public sources live in `ingest/sources/` (`uv run python -m ingest.sources.fred`).

## Conventions

| Thing | Rule |
|---|---|
| `--source`, `--dataset` | lowercase snake_case; source = the system it came from |
| Raw files | never edited or deleted; re-landing the same bytes is a no-op |
| Same name, new bytes, same day | landed as `<stem>__<hash8>.<ext>` |
| Schema drift | handled at read time: `union_by_name=true` |
| Messy CSVs (mixed line endings) | `strict_mode=false` on the read |
| Staging models | `stg_<source>__<dataset>`; one per raw dataset; only place types are cast |
| Mart models | `fct_<event>` / `dim_<entity>`, grouped by domain folder |
| Tests | every model's primary key gets `unique` + `not_null` |

## Public vs private

Personal data lands with `--private` under `data/private/` and is modelled only in
`transform/models/private/` (tagged `private`). Nothing under `data/` is ever in git.
CI and the public site build with `dbt build --exclude tag:private`.

`ingest/samples/sample_bank_transactions.csv` is synthetic and stands in for a real bank export.

## Setup

```bash
mise install && uv sync      # python 3.12, uv, duckdb CLI, dbt-duckdb, dlt, harlequin, polars
```
