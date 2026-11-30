# 0001: Showcase site uses open-source Evidence v40, not Evidence Studio

Status: Accepted · Date: 2026-11-29

## Context
The plan calls for a free, static showcase site. In late 2026 the default
`evidence-dev/template` targets **Evidence Studio**: hosted, needs `evidence login`, uses markdoc
syntax (`{% table %}`) and ClickHouse SQL. The open-source line (`@evidence-dev/evidence` v40, MIT)
still builds a static site but hasn't had a release since 2026-02.

## Decision
`site/` is scaffolded from `npx degit evidence-dev/template#legacy` and uses v40: markdown
pages with ```` ```sql ```` blocks and Svelte components, docs at <https://docs.evidence.dev>
(not docs.evidence.studio). Don't follow Evidence Studio docs or syntax here.

## Trade-offs
- No new features or fixes upstream. Known v40 bugs are listed under "Gotchas" in `site/README.md`.
- Custom behaviour goes in our own Svelte components (`site/components/`), which keeps us less
  tied to Evidence internals anyway.

## Revisit when
- A dependency upgrade (Node, Vite, DuckDB-WASM) breaks the v40 build, or a security issue lands
  with no upstream fix.
- Fallbacks named in the plan: Observable Framework (best DuckDB-WASM story) or Quarto. The
  `site/sources/*.sql` allowlist and the marts carry over unchanged; only pages are rewritten.
