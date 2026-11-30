// Post-build: serve DuckDB-WASM's engine files from jsDelivr instead of the site.
//
// Why: build/_app/immutable/assets/duckdb-{eh,mvp}.*.wasm are 34 MB and 39 MB, and Cloudflare
// Pages (and Workers static assets) reject any file over 25 MiB. Vite emits each wasm URL into
// its own one-line chunk (`const a="/_app/immutable/assets/duckdb-eh.<hash>.wasm"`), so we
// rewrite those to jsDelivr's copy of the same @duckdb/duckdb-wasm version (byte-identical:
// it's the npm dist file Vite copied) and delete the local files.
//
// jsDelivr sends `Access-Control-Allow-Origin: *` and `Content-Type: application/wasm`, which
// the DuckDB worker needs. The workers themselves (<1 MB) stay on the site.
import { readFileSync, writeFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const BUILD = process.env.EVIDENCE_BUILD_DIR ?? 'build';
const ASSETS = join(BUILD, '_app/immutable/assets');
const CHUNKS = join(BUILD, '_app/immutable/chunks');
const LIMIT = 25 * 1024 * 1024; // Cloudflare per-file limit

// the package's "exports" hide package.json, so read it from disk
const { version } = JSON.parse(
	readFileSync('node_modules/@duckdb/duckdb-wasm/package.json', 'utf8')
);
const cdn = (name) => `https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@${version}/dist/${name}`;

const wasm = readdirSync(ASSETS).filter((f) => /^duckdb-(eh|mvp|coi)\.[\w-]+\.wasm$/.test(f));
if (!wasm.length) throw new Error(`No duckdb wasm files in ${ASSETS}; did the build change?`);

for (const file of wasm) {
	const variant = file.split('.')[0]; // duckdb-eh
	const local = `/_app/immutable/assets/${file}`;
	let rewritten = 0;
	for (const chunk of readdirSync(CHUNKS).filter((f) => f.endsWith('.js'))) {
		const path = join(CHUNKS, chunk);
		const src = readFileSync(path, 'utf8');
		if (!src.includes(local)) continue;
		writeFileSync(path, src.replaceAll(local, cdn(`${variant}.wasm`)));
		rewritten++;
	}
	if (!rewritten) throw new Error(`Nothing references ${local}; refusing to delete it.`);
	rmSync(join(ASSETS, file));
	console.log(`${file} -> ${cdn(`${variant}.wasm`)} (${rewritten} chunk${rewritten > 1 ? 's' : ''})`);
}

// Fail the build if anything else is over the limit.
const tooBig = [];
const walk = (dir) => {
	for (const f of readdirSync(dir)) {
		const p = join(dir, f);
		const s = statSync(p);
		if (s.isDirectory()) walk(p);
		else if (s.size > LIMIT) tooBig.push(`${p} (${(s.size / 2 ** 20).toFixed(1)} MiB)`);
	}
};
walk(BUILD);
if (tooBig.length) throw new Error(`Files over Cloudflare's 25 MiB limit:\n  ${tooBig.join('\n  ')}`);
console.log(`All files under 25 MiB (duckdb-wasm ${version} served from jsDelivr).`);
