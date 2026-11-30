# 0002: DuckDB-WASM engine served from jsDelivr; R2 is the fallback

Status: Accepted · Date: 2026-11-29

## Context
Evidence pages run their interactive queries in the browser with DuckDB-WASM. Its engine files
are `duckdb-eh.wasm` (34 MB) and `duckdb-mvp.wasm` (39 MB); the browser loads one, depending on
feature support. Cloudflare Pages and Workers static assets reject **any file over 25 MiB**
(<https://developers.cloudflare.com/pages/platform/limits/>, on free and paid plans), so the
site can't be deployed with them. The files can't be shrunk or split.

## Decision
`site/scripts/externalize-duckdb-wasm.mjs` runs as `postbuild` / `postbuild:strict`. It:
1. finds the two `duckdb-*.wasm` files Vite emitted into `build/_app/immutable/assets/`;
2. rewrites the one-line chunks that hold their URLs to
   `https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@<installed version>/dist/duckdb-<variant>.wasm`
   (byte-identical: the same npm dist files Vite copies, pinned to the installed version);
3. deletes the local copies, and fails the build if any file is still over 25 MiB.

The build drops from ~97 MB to ~27 MB. jsDelivr serves `Access-Control-Allow-Origin: *` and
`Content-Type: application/wasm`, which the DuckDB worker needs; the workers (<1 MB) stay on the
site. Verified 2026-11-29: filter-driven queries still run with the local files removed.

## Trade-offs
- **Third-party runtime dependency.** If jsDelivr is down or blocked (some corporate networks),
  filters, the map's data load and other re-queries fail. Pages still show their pre-built
  results.
- Visitors' browsers contact jsDelivr (a privacy note for the site's About page, if we add one).
- The script relies on Vite emitting each wasm URL as `const a="/_app/immutable/assets/duckdb-…wasm"`.
  If an Evidence/Vite upgrade changes that, the script throws instead of shipping a broken site.

## Revisit when
jsDelivr causes an outage or a complaint, or we want everything on our own domain. **Fallback:
host the two files in Cloudflare R2.** The nuance:
- R2 **custom domains need the domain's DNS on Cloudflare**. `brewedinsights.me` DNS is at
  Porkbun until the planned full move, so `assets.brewedinsights.me` on R2 isn't available yet.
- The `r2.dev` public URL is rate-limited and meant for development, not production.
- So, until the DNS move, serve R2 through a **Pages Function on the same origin**: bind the
  bucket to the Pages project and add `functions/duckdb/[[path]].js` that streams
  `env.BUCKET.get(path)` with `Content-Type: application/wasm` and
  `Cache-Control: public, max-age=31536000, immutable`. Same origin means no CORS. Each visitor
  fetches the engine once, and those requests count toward the Workers free tier
  (100k requests/day). R2 storage and egress are free at this size.
- After the DNS move, an R2 custom domain (plus a CORS rule for the site's origin) is simpler.
- Either way, the change in our repo is just the URL template in the script, plus uploading
  `node_modules/@duckdb/duckdb-wasm/dist/duckdb-{eh,mvp}.wasm` under a version folder on each
  DuckDB-WASM upgrade.
