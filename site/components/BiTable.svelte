<!--
  BiTable: an Evidence query as a design system table (.bi-table), formatted by tables.js: one
  scale and one number of decimals per column, the unit said once in the header, inline bars,
  sorting.

    data      Evidence query
    columns   [{ id, title, format, unit, decimals, scale, signed, bars, better, wrap, sort }]
              format: undefined (text) | "number" | "percent" | "change" | "year"
              the first column is the row header
    total     { label, [column id]: value } for a totals row (values already computed), or
    totalData an Evidence query whose first row is the totals row, with totalLabel
    title, subtitle   the caption; source below
    sortable  click headers to sort
    scroll    cap the height and scroll inside the table (long lists)
    compact   denser rows

  The table is built as markup and handed to tables.js, which rewrites cells and headers in
  place; Svelte never touches it after that, so the two don't fight over the same nodes.
-->
<script>
	import { onMount } from 'svelte';
	import { tables, rowsOf, yearLabel } from './designSystem.js';

	export let data;
	export let columns = [];
	export let total = null;
	export let totalData = undefined;
	export let totalLabel = 'Total';
	export let title = '';
	export let subtitle = '';
	export let source = '';
	export let sortable = false;
	export let scroll = false;
	export let compact = false;

	let host;
	let mounted = false;
	let run = 0;

	const esc = (s) =>
		String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
	const numeric = (c) => c.format && c.format !== 'year';
	const attr = (name, v) => (v === undefined || v === null || v === false ? '' : ` ${name}="${esc(v === true ? '' : v)}"`);
	const text = (c, v) => {
		if (v === null || v === undefined) return '–';
		if (c.format === 'year') return typeof v === 'number' ? String(v) : yearLabel(v);
		return String(v);
	};
	const num = (v) => (v === null || v === undefined || Number.isNaN(Number(v)) ? '' : String(Number(v)));

	function cell(c, v, i) {
		if (i === 0) return `<th scope="row"${c.wrap ? ' class="lab-wrap"' : ''}>${esc(text(c, v))}</th>`;
		if (numeric(c)) return `<td data-value="${num(v)}"></td>`;
		return `<td${c.wrap ? ' class="lab-wrap"' : ''}>${esc(text(c, v))}</td>`;
	}

	function markup(rows) {
		const cls = ['bi-table', sortable && 'bi-table--sortable', compact && 'bi-table--compact'].filter(Boolean).join(' ');
		const cap =
			title || subtitle
				? `<caption>${title ? `<span class="bi-table__title">${esc(title)}</span>` : ''}${
						subtitle ? `<span class="bi-table__subtitle">${esc(subtitle)}</span>` : ''
					}</caption>`
				: '';
		const head = columns
			.map(
				(c) =>
					`<th scope="col"${numeric(c) ? attr('data-format', c.format === 'number' ? '' : c.format) : ''}${attr('data-unit', c.unit)}${attr(
						'data-decimals',
						c.decimals
					)}${attr('data-scale', c.scale)}${attr('data-signed', c.signed)}${attr('data-bars', c.bars)}${attr('data-better', c.better)}${attr(
						'data-sort',
						c.sort === false ? 'none' : undefined
					)}>${esc(c.title ?? c.id)}</th>`
			)
			.join('');
		const body = rows.map((r) => `<tr>${columns.map((c, i) => cell(c, r[c.id], i)).join('')}</tr>`).join('');
		const foot =
			total && rows.length
				? `<tfoot><tr>${columns
						.map((c, i) =>
							i === 0
								? `<th scope="row">${esc(total.label ?? 'Total')}</th>`
								: numeric(c) && total[c.id] !== undefined && total[c.id] !== null
									? `<td data-value="${num(total[c.id])}"></td>`
									: '<td></td>'
						)
						.join('')}</tr></tfoot>`
				: '';
		return `<div class="bi-table-wrap${scroll ? ' bi-table-wrap--scroll' : ''}"><table class="${cls}">${cap}<thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot}</table></div>`;
	}

	async function update() {
		const mine = ++run;
		const [T, rows, totals] = await Promise.all([tables(), rowsOf(data), rowsOf(totalData)]);
		if (mine !== run || !host) return;
		if (totals[0]) total = { label: totalLabel, ...totals[0] };
		host.innerHTML = rows.length ? markup(rows) : '<p class="lab-chart-empty">No data for this selection.</p>';
		T.render(host);
	}

	onMount(() => (mounted = true));
	$: if (mounted) update(data, columns, totalData);
</script>

<div class="lab-table">
	<div bind:this={host} class="lab-table__host" />
	{#if source}<p class="lab-table__source">Source: {source}</p>{/if}
</div>
