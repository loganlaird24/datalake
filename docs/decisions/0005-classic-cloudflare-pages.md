# 0005: Host the site on classic Cloudflare Pages (direct upload), not Workers

Status: Accepted · Date: 2026-11-29

## Context
Cloudflare now recommends Workers for new static sites, and wrangler 4.x routes
`wrangler pages project create` to Workers unless you pass `--force`. But the custom domain
needs to be `lab.brewedinsights.me`, and `brewedinsights.me` DNS lives at Porkbun. Per
Cloudflare's Pages→Workers migration guide, "Workers does not support any domain whose
nameservers are not managed by Cloudflare". Classic Pages supports a subdomain CNAME from
external DNS (<https://developers.cloudflare.com/pages/configuration/custom-domains/>).
Classic Pages has no deprecation notice or end-of-life date as of this writing.

## Decision
- The project `brewed-insights-lab` is a classic Pages **direct upload** project (created once
  with `wrangler pages project create brewed-insights-lab --production-branch main --force`).
  Later wrangler commands go straight to Pages; **don't pass `--force` again**.
- Deploy with `cd site && npm run deploy` (`wrangler pages deploy build --branch main`). The
  build needs the warehouse, so Cloudflare never builds anything; we upload finished files.
- Custom domain: add `lab.brewedinsights.me` in the Pages dashboard **first**, then a Porkbun
  `CNAME lab → brewed-insights-lab.pages.dev`. Doing it in the other order gives a 522.

## Trade-offs
Pages gets fewer new features than Workers, and Cloudflare may sunset it eventually. Limits are
the same either way (25 MiB per file, 20k files on Free; see 0002).

## Revisit when
- `brewedinsights.me` moves to Cloudflare DNS (the planned full move). Then migrate to Workers
  static assets with a Workers custom domain. That also makes an R2 custom domain possible for
  the DuckDB-WASM files (0002).
- Cloudflare announces a Pages end-of-life date.
