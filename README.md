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

## City of Denton

Fourteen datasets from [data.cityofdenton.com](https://data.cityofdenton.com) (CKAN), refreshed
daily by a systemd timer: `bin/refresh-denton` → land changed files → geocode new addresses →
`dbt build` → source freshness.

| Domain | Marts | Notes |
|---|---|---|
| Public safety | `fct_crime_incidents`, `dim_crime_offense`, `dim_crime_location`, `agg_crime_monthly` | 175k incidents, 2009 to today; two source eras unioned; offenses mapped to NIBRS (`seeds/denton_offense_map.csv`), then to 8 `crime_category` groups on FBI definitions (`seeds/nibrs_crime_categories.csv`); ~96% of block addresses geocoded |
| Health | `dim_restaurant`, `fct_health_inspections` | source repeats each inspection ~150x; staging collapses 391k rows to ~2.6k inspections |
| Development | `fct_building_permits` | sum `construction_value`, not `job_value` (ancillary permits repeat whole-project values) |
| Finance | `fct_budget_vs_actual`, `fct_city_spending`, `fct_payroll_periods` | FY2025 check register is missing at the source (wire file published in its place) |
| Environment | `fct_watershed_daily` | creek sondes, 2014-2017, frozen |
| Court | `fct_traffic_cases` | raw lands under `private/`; no defendant identifiers past staging |

**How the Denton ingest works** (`ingest/sources/denton.py`): every DataStore resource is pulled
through `/datastore/dump/<id>` (clean CSV even when the published file is XLSX), gzipped
deterministically so `land`'s hash dedupe still works, and skipped entirely when CKAN's
`last_modified` is older than our last landing. Each run also records the portal's current
resource list (`_manifest/listings.parquet`); staging reads only the newest copy of each listed
resource via the `latest_snapshot()` macro, while raw keeps every version.

**Geocoding** (`ingest/sources/census_geocode.py`, free US Census batch API): the cache in
`raw/census/geocodes/` is the source of truth, not the API. Each key is sent once, under a pinned
benchmark (`Public_AR_ACS2026`) and rule version (`v3`), so a block's coordinates never change
run to run unless you deliberately bump one of them (`dbt_project.yml` vars + the script
constant). Hundred-blocks try `NN50, NN51, NN00, NN01` (TIGER ranges are per street side);
street names are normalized toward TIGER (`STATE LOOP 288`, `I 35E`); approximate matches whose
direction differs from the input (`E` → `W`) are rejected. Unmatched keys are retried after 90 days.

```bash
mise exec -- bin/refresh-denton                      # run the whole pipeline now
systemctl --user list-timers datalake-denton.timer   # next scheduled run
journalctl --user -u datalake-denton -e              # last run's log
```

## Showcase site

`site/` is the public Evidence site (Brewed Insights Lab): a coffee-market dashboard and a Denton
crime explorer (animated category map, trends, seasonality). Only tables listed in `site/sources/lake/*.sql` are published.
See [`site/README.md`](site/README.md).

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
| Snapshot sources (whole file republished) | staging wraps the source in `latest_snapshot()` |
| PII | dropped in staging; `tests/assert_no_pii_columns.sql` fails the build if it leaks |

## Public vs private

Personal data lands with `--private` under `data/private/` and is modelled only in
`transform/models/private/` (tagged `private`). Nothing under `data/` is ever in git.
CI and the public site build with `dbt build --exclude tag:private`.

Public datasets that contain private individuals' details (Denton court data) also land under
`data/private/`, but their models drop those fields and are tagged `private_raw` rather than
`private`: the output is publishable, the input is not.

`ingest/samples/sample_bank_transactions.csv` is synthetic and stands in for a real bank export.

## Setup

```bash
mise install && uv sync      # python 3.12, uv, duckdb CLI, dbt-duckdb, dlt, harlequin, polars
```
