# 0006: Public dbt docs show only published lineage

Status: Accepted · Date: 2026-12-01

## Context
The showcase publishes dbt docs (`/lakehouse/dbt-docs/`) so visitors can see models, tests and
lineage. But `dbt docs generate` always writes the whole project into `manifest.json`, whatever
`--select`/`--exclude` says: private models (`transform/models/private/`), the court model
`fct_traffic_cases` (never published, see [0004](0004-published-crime-data.md)), their SQL, and
absolute paths from the laptop in every compiled source query. Copying `transform/target/` to the
site would publish all of that.

## Decision
`bin/build-dbt-docs` builds the public docs from an **allowlist**, not a blocklist:
- Keep only the models, seeds and sources upstream of the marts behind `site/sources/lake/*.sql`
  (`PUBLISHED_MARTS` in the script), plus tests whose dependencies are all inside that set, plus
  the macros those nodes use and dbt's built-in macros.
- Replace the repo's absolute path with `<repo>` and clear invocation/user ids.
- Inline manifest and catalog into one static page (the same thing `--static` does) at
  `site/static/lakehouse/dbt-docs/index.html`, which is generated and gitignored.
- **Refuse to write** if any model outside the allowlist survives or the payload contains a
  blocked term (home path, `private`, `samplebank`, `traffic`, `court`, `payroll`, `pcard`).
  The check covers the JSON payload only; dbt's own page code contains words like `private`.
- `npm run build:strict` (the publish build) regenerates the docs first and fails if they are
  missing.

## Trade-offs
- Public Denton models with no page yet (permits, finance, health, watershed) are left out, so
  the lineage graph is smaller than the real project. That is deliberate: the docs describe what
  the site publishes.
- The blocked-term list is a second line of defense; the allowlist is the real control.
- Rebuilding from dbt's `index.html` placeholders depends on dbt's docs template; the script
  fails loudly if the placeholders change.
- Pages link to `/lakehouse/dbt-docs/index.html` (not the folder) with `data-sveltekit-reload`:
  SvelteKit's prerender crawler can't resolve a folder URL to a static file, and client-side
  routing would 404 on a page it doesn't own.

## Revisit when
- A new table is added to `site/sources/lake/`: add its mart to `PUBLISHED_MARTS`.
- dbt changes how docs are generated or offers a supported way to scope the manifest.
