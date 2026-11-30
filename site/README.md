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
npm run deploy        # upload build/ to Cloudflare Pages project brewed-insights-lab
```

Build the warehouse first (`cd transform && dbt build`). The connector opens it **read-only**.

## What can reach the public site

Only tables named in `sources/lake/*.sql`. Each file is one exported table; pages can query
nothing else. **Add public marts only** (never `private_*` schemas or `fct_traffic_cases`).

| Source table | From |
|---|---|
| `lake.coffee_prices` | `marts.fct_coffee_prices_monthly` (FRED / IMF) |
| `lake.denton_crime_incidents` | `marts.fct_crime_incidents`, current records system (2019-11-06+). Block-level points nudged ≤30 m; no incident IDs or raw labels; sex offense and human trafficking locations dropped |
| `lake.denton_crime_monthly` | `marts.agg_crime_monthly`, full history, by crime category and era |
| `lake.denton_crime_categories` | `marts.dim_crime_offense` + counts: NIBRS offense → category |

The warehouse path is `sources/lake/connection.yaml` (relative to that folder). In CI, override it
with `EVIDENCE_SOURCE__lake__filename=/abs/path/warehouse.duckdb`.

## Pages

| Route | File |
|---|---|
| `/` | `pages/index.md` (placeholder; full landing page is step 10) |
| `/coffee-markets` | `pages/coffee-markets.md` |
| `/denton-crime` | `pages/denton-crime.md`: explorer with the animated `<CrimeMap>` plus trend, seasonality, hour × weekday and busiest-block views |

## Custom components

`components/` is copied into the Evidence app (`$lib`), and every `.svelte` file there can be used
in any page.

- `CrimeMap.svelte`: deck.gl dots / heat map on a MapLibre basemap (CARTO Positron / Dark Matter,
  following the site theme), with back-to-back time windows (1W–1Y), a slider, play/pause and
  a category legend for toggling or showing just one. All points load once and the time filter
  runs on the GPU, so playback stays smooth.
- `crimeCategories.js`: category order and `[light, dark]` colors, shared by the map and the
  page's charts (`seriesColors`), so a category keeps its color everywhere.

## Gotchas (Evidence v40)

- **No apostrophes in SQL comments inside pages.** `-- don't ...` in a page query froze the browser
  tab (the in-page SQL handling treats it as an open string). Source `.sql` files are fine.
- **Don't use `rows=all` on `DataTable`.** `rows` is parsed as a number; use an explicit count.
- **A grouped `DataTable` (`groupBy`) inside `<Details>` froze the page.** Avoid that combination.
- `npm run build` doesn't clear `build/`; the `prebuild` scripts do it so stale bundles don't pile up.

## Cloudflare's 25 MiB file limit

Cloudflare Pages (and Workers static assets) reject any file over 25 MiB. DuckDB-WASM's engine
files are 34 MB (`duckdb-eh.wasm`) and 39 MB (`duckdb-mvp.wasm`), and every interactive page
needs one. `scripts/externalize-duckdb-wasm.mjs` runs after each build (`postbuild`): it points
those two URLs at jsDelivr's copy of the exact installed `@duckdb/duckdb-wasm` version (the
same bytes Vite would copy), deletes the local files, and fails the build if any file is still
over 25 MiB. The build drops from ~97 MB to ~27 MB.

Trade-off: interactive queries depend on jsDelivr being up (pages still render their
pre-built results without it). If that becomes a problem, host the two files in Cloudflare R2
and change the URL in the script.