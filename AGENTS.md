# Agent guide: datalake

A single-analyst lakehouse (DuckDB + dbt + Parquet) and a public Evidence showcase site.
`README.md` is the architecture and conventions; this file is what an agent needs before
changing things.

## Rules
- **`main` changes only through pull requests.** Work on a feature branch, push it, and open a
  PR with `gh pr create`. Never commit to or push `main`, and never merge PRs; the owner merges.
  (A ruleset and a local pre-commit hook enforce this.)
- **Private data never leaves the laptop.** Nothing under `data/` goes in git;
  `transform/models/private/` (tag `private`) never runs in CI; the site publishes only what
  `site/sources/lake/*.sql` selects. See [decision 0004](docs/decisions/0004-published-crime-data.md).
  Public dbt docs come only from `bin/build-dbt-docs` (allowlist + leak check); never copy
  `transform/target/` to the site. See [decision 0006](docs/decisions/0006-public-dbt-docs.md).

## Where context lives
- `docs/decisions/`: **why** things are the way they are, the trade-offs, fallback plans. Check
  the index before changing the site build, hosting, crime categories, or published data. Add a
  record when you make a choice like that.
- `site/README.md`: how the Evidence site works, its custom components, and v40 gotchas (e.g.
  no apostrophes in page SQL comments; they freeze the page).
- The site follows the Brewed Insights design system (a vendored copy in
  `site/static/design-system/`, decision 0007). Draw charts with `BiChart`/`BiTable`/`StatTile`
  and use `--bi-*` tokens, not new hex values. Restyling needs no data rebuild.
- Roadmap: phases and steps are tracked outside the repo by the owner; ask if a step's scope
  is unclear.

## Commands
```bash
cd transform && dbt build --exclude tag:private     # models + tests
cd site && npm run sources && npm run build:strict  # site; regenerates public dbt docs first,
                                                    #   postbuild externalizes DuckDB-WASM
cd site && npm run deploy                           # upload build/ to Cloudflare Pages (needs wrangler login)
mise exec -- bin/refresh-denton                     # full Denton refresh
```
