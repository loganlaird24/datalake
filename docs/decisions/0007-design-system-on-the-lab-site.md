# 0007: The lab site uses the Brewed Insights design system, vendored, with its own chart renderer

Status: Accepted · Date: 2026-12-14

## Context
The main site (brewed-insights-website) now has a design system: tokens, Figtree type, cards,
tables, and chart anatomy rules with a renderer (`design-system/assets/charts.js`). The lab site
had copied a few brand hex values into `evidence.config.yaml` and drew everything with Evidence's
ECharts components, so it looked like a different product: other fonts, rainbow chart palettes,
axis titles, no table views, different tables and KPI tiles.

Two constraints shape the fix. The site is built on the laptop (the warehouse is there) and
uploaded as static files (0005). And restyling must not need the data rebuilt: the Parquet that
`npm run sources` extracts stays cached in `site/.evidence/`, so a page or component change only
needs `npm run build:strict`.

## Decision
- **Vendor, don't link.** `site/scripts/sync-design-system.mjs` copies the design system's built
  files (`dist/` CSS, fonts, `numbers.js`, `charts.js`, `cards.js`, `tables.js`) into
  `site/static/design-system/`, and writes `components/designTokens.js` (the `viz.*`, `bg.*`,
  `text.*`, `border.*` tokens as `[light, dark]` pairs) for code that can't read CSS variables.
  `SOURCE.txt` records the commit copied. The lab site never loads assets from brewedinsights.me
  at runtime, so the two deploy independently.
- **Draw line, column and bar charts with `charts.js`** through `components/BiChart.svelte`
  (and `BiMultiples.svelte` for small multiples), so lab charts follow the same anatomy rules and
  get the table view and keyboard support for free. Tables use `BiTable.svelte` (tables.js) and KPI
  tiles `StatTile.svelte` (cards.js).
- **Keep Evidence components where the design system has no equivalent** (heatmaps, the
  dropdown filter, `<Value>`), themed with token values in `evidence.config.yaml` and framed in
  `ChartCard.svelte`. The crime map keeps deck.gl/MapLibre, restyled with tokens.
- Evidence sets `html[data-theme]` to light or dark; `tokens.css` reads the same attribute, so
  one switch themes both.
- Evidence's `base` color is the card surface (charts paint their background in it);
  `components/lab.css` paints the page itself in `bg.page`.
- Crime categories take `viz.categorical.1-8` in category order, as the palette rules require.
  Violent crime is no longer red; color only identifies the category.

## Trade-offs
- Two copies of the design system can drift. Re-run the sync script (and check
  `evidence.config.yaml` against `designTokens.js`) after the design system changes.
- `charts.js` draws SVG on the client: charts appear after hydration, not in the prerendered
  HTML (Evidence's ECharts behave the same way). A placeholder holds the space.
- There is no stacked area chart in the design system (an area wash is for one series), so
  incidents per month became a total line plus one small chart per category.

## Revisit when
- The design system ships an npm package or heatmap support: import that instead of the copy,
  and move the heatmaps to it.
- Evidence is replaced (0001), at which point the wrappers in `site/components/` are the part to
  port.
