# Decision records

Short notes on choices that aren't obvious from the code: what we picked, why, what it costs,
and when to revisit. Read the relevant one before changing the thing it covers; add one when you
make a choice a future reader (human or agent) would otherwise have to rediscover.

| # | Decision | Status |
|---|---|---|
| [0001](0001-open-source-evidence-v40.md) | Showcase site uses open-source Evidence v40, not Evidence Studio | Accepted |
| [0002](0002-duckdb-wasm-from-jsdelivr.md) | DuckDB-WASM engine served from jsDelivr (Cloudflare 25 MiB limit); R2 is the fallback | Accepted |
| [0003](0003-crime-categories-fbi.md) | Denton crime grouped into 8 categories on FBI definitions | Accepted |
| [0004](0004-published-crime-data.md) | What Denton crime data the public site may publish | Accepted |
| [0005](0005-classic-cloudflare-pages.md) | Host on classic Cloudflare Pages (direct upload), not Workers, while DNS is at Porkbun | Accepted |
| [0006](0006-public-dbt-docs.md) | Public dbt docs show only published lineage (allowlist + leak check) | Accepted |
| [0007](0007-design-system-on-the-lab-site.md) | Lab site uses the Brewed Insights design system (vendored copy, charts.js for charts) | Accepted |

## Template

```markdown
# NNNN: Title

Status: Accepted | Superseded by NNNN | Proposed   ·   Date: YYYY-MM-DD

## Context
What forced a choice.

## Decision
What we do.

## Trade-offs
What it costs; what we gave up.

## Revisit when
Concrete triggers. Include the fallback plan if there is one.
```
