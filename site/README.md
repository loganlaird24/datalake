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
npm run docs:dbt      # public dbt docs -> static/lakehouse/dbt-docs/ (allowlist + leak check)
npm run build:strict  # static site in build/, fails on any query/component error;
                      #   runs docs:dbt first and fails if the docs are missing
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
| `/` | `pages/index.md`: landing page, one card per project with a headline number |
| `/coffee-markets` | `pages/coffee-markets.md` |
| `/denton-crime` | `pages/denton-crime.md`: explorer with the animated `<CrimeMap>` plus trend, seasonality, hour × weekday and busiest-block views |
| `/lakehouse` | `pages/lakehouse.md`: architecture, tools, testing, what is published |
| `/lakehouse/dbt-docs/` | static file from `bin/build-dbt-docs`, only the published lineage ([decision 0006](../docs/decisions/0006-public-dbt-docs.md)). Link to `.../index.html` with `data-sveltekit-reload` |

## Design system

The site uses the Brewed Insights design system from the main site
([brewed-insights-website](https://github.com/loganlaird24/brewed-insights-website),
`design-system/`), so lab pages look like the rest of brewedinsights.me. See
[decision 0007](../docs/decisions/0007-design-system-on-the-lab-site.md).

- `static/design-system/` is a **copy** of its built files (tokens, Figtree and IBM Plex Mono,
  component CSS, `numbers.js`, `charts.js`, `cards.js`, `tables.js`). Don't edit it. To update:
  build the design system in that repo, then
  `node scripts/sync-design-system.mjs [path/to/brewed-insights-website/design-system]`
  (default: a sibling checkout). The script also regenerates `components/designTokens.js`.
  Then check `evidence.config.yaml`'s colors against `designTokens.js` (the comment there says
  which token each comes from).
- `pages/+layout.svelte` links the CSS; `components/lab.css` maps Evidence's shell (fonts,
  headings, page background) onto the tokens. Use tokens (`var(--bi-…)`) for any new color,
  size or space.
- Evidence's `base` color is the card surface, so its charts blend into cards; the page
  background comes from `lab.css`.
- `static/brand/` holds copies of the main site's logos; `wordmark-{light,dark}.svg` are generated
  from them. `static/icon.svg`, `favicon.ico`, `apple-touch-icon.png` and `icon-{192,512}.png`
  replace Evidence's icons. `pages/+layout.svelte` also adds the "← brewedinsights.me" back link
  (Evidence's header has no slot for extra links).

Restyling needs no data rebuild: `npm run sources` caches the Parquet in `.evidence/`, and
`npm run build:strict` reuses it.

## Custom components

`components/` is copied into the Evidence app (`$lib`), and every `.svelte` file there can be used
in any page.

- `BiChart.svelte`: an Evidence query drawn by the design system's `charts.js` (line, column,
  bar) in a chart card: title that states the finding, subtitle, source, table view. Wide data
  (`y={['a', 'b']}`) or long data (`series=col`). Options pass through to charts.js.
- `BiMultiples.svelte`: one small `BiChart` per value of a column (small multiples).
- `BiTable.svelte`: a query as a design system table (`tables.js`): one scale per column, unit
  in the header, inline bars, sorting, a totals row.
- `StatTile.svelte`: a stat tile with a change label (IBCS: "+4.3% vs PY").
- `ChartCard.svelte`: the chart card frame around anything else (Evidence heatmaps, the map).
- `CrimeMap.svelte`: deck.gl dots / heat map on a MapLibre basemap (CARTO Positron / Dark Matter,
  following the site theme), with back-to-back time windows (1W–1Y), a slider, play/pause and
  a category legend for toggling or showing just one. All points load once and the time filter
  runs on the GPU, so playback stays smooth.
- `crimeCategories.js`: category order, palette slots and `[light, dark]` colors
  (`viz.categorical.1-8` in category order), shared by the map and the charts, so a category
  keeps its color everywhere.
- `designSystem.js`: loads the design system scripts on demand; `designTokens.js` is generated.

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