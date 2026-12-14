// Loads the Brewed Insights design system's browser scripts (copied into static/design-system/
// by scripts/sync-design-system.mjs) once, on demand, and hands back their globals.
// The scripts are plain UMD files, so they are loaded with <script> tags rather than bundled.

const BASE = '/design-system';
const pending = {};

function load(file, global) {
	if (typeof window === 'undefined') return Promise.reject(new Error('browser only'));
	if (window[global]) return Promise.resolve(window[global]);
	if (!pending[file]) {
		pending[file] = new Promise((resolve, reject) => {
			const s = document.createElement('script');
			s.src = `${BASE}/assets/${file}`;
			s.onload = () => (window[global] ? resolve(window[global]) : reject(new Error(`${file} loaded without ${global}`)));
			s.onerror = () => reject(new Error(`Could not load ${s.src}`));
			document.head.appendChild(s);
		});
	}
	return pending[file];
}

// numbers.js must be in place before the others read it.
export const numbers = () => load('numbers.js', 'BrewedNumbers');
export const charts = () => numbers().then(() => load('charts.js', 'BrewedCharts'));
export const cards = () => numbers().then(() => load('cards.js', 'BrewedCards'));
export const tables = () => numbers().then(() => load('tables.js', 'BrewedTables'));

// Evidence hands query rows over as an array-like Query object that may still be loading.
export async function rowsOf(data) {
	if (!data) return [];
	if (typeof data.fetch === 'function') await data.fetch();
	return Array.from(data);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Dates arrive as Date objects (UTC midnight) or ISO strings.
export function asDate(v) {
	if (v instanceof Date) return v;
	const d = new Date(v);
	return Number.isNaN(d.getTime()) ? null : d;
}
export const monthLabel = (v) => {
	const d = asDate(v);
	return d ? `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` : String(v);
};
export const yearLabel = (v) => {
	const d = asDate(v);
	return d ? String(d.getUTCFullYear()) : String(v);
};
