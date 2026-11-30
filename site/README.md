# site/ — Brewed Insights Lab (Evidence)

The public showcase (`lab.brewedinsights.me`), built with open-source
[Evidence](https://github.com/evidence-dev/evidence) (`@evidence-dev/evidence` v40, MIT).
It builds a static site: SQL runs at build time and results are baked into Parquet files next to
the HTML, so hosting needs no database.

> Evidence's default template now targets *Evidence Studio* (hosted, `evidence` CLI, markdoc
> syntax). This project uses the open-source v40 line instead: `npx degit evidence-dev/template#legacy`,
> docs at <https://docs.evidence.dev>.

## Run it

```bash
cd site
npm install
npm run sources     # query the warehouse -> .evidence/template/static/data (Parquet)
npm run dev         # http://localhost:3000, hot reload
npm run build:strict  # static site in build/, fails on any query/component error
```

Build the warehouse first (`cd transform && dbt build`). The connector opens it **read-only**.

## What can reach the public site

Only tables named in `sources/lake/*.sql`. Each file is one exported table; pages can query
nothing else. **Add public marts only** (never `private_*` schemas or `fct_traffic_cases`).

| Source table | From |
|---|---|
| `lake.coffee_prices` | `marts.fct_coffee_prices_monthly` (FRED / IMF) |

The warehouse path is `sources/lake/connection.yaml` (relative to that folder). In CI, override it
with `EVIDENCE_SOURCE__lake__filename=/abs/path/warehouse.duckdb`.

## Pages

| Route | File |
|---|---|
| `/` | `pages/index.md` (placeholder; full landing page is step 10) |
| `/coffee-markets` | `pages/coffee-markets.md` |
