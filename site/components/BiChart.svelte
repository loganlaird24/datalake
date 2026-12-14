<!--
  BiChart: an Evidence query drawn by the design system's charts.js (line, column or bar), inside
  a chart card with a title, subtitle and source. Follows the chart anatomy rules at
  brewedinsights.me/design-system/charts.html: say the finding in the title, no axis titles, the
  unit once above the value axis, a table view behind the switch.

  Props:
    data         Evidence query (rows sorted the way the x axis should read)
    x            category column (dates are shown as "Jan 2024", or set xFormat)
    y            value column, or a list of columns (one series each)
    series       column whose values become series (long data); with seriesOrder to fix order
    names        { column: "Series name" } when y is a list
    colors       { "Series name": 1-8 | "muted" | "ac" | "py" } to pin a series to a palette slot
    scenarios    { "Series name": "ac" | "py" | "pl" | "fc" }
    type         "line" (default) | "column" | "bar"
    xFormat      "month" (default for dates) | "year" | "none" | a function
    area         wash under a single line
    title, subtitle, source, note    the card text; source and note sit below the plot
    flat         drop the card border (for a chart inside an article flow)
    everything else (unit, percent, signed, decimals, scale, zero, size, labels, legend,
    endLabels, highlight, reference, annotations, alt, xLabel) passes through to charts.js.
-->
<script>
	import { onMount, onDestroy } from 'svelte';
	import { charts, rowsOf, asDate, monthLabel, yearLabel } from './designSystem.js';

	export let data;
	export let x;
	export let y;
	export let series = undefined;
	export let seriesOrder = undefined;
	export let names = {};
	export let colors = {};
	export let scenarios = {};
	export let type = 'line';
	export let xFormat = undefined;
	export let area = false;
	export let title = '';
	export let subtitle = '';
	export let source = '';
	export let note = '';
	export let flat = false;
	// passed through to charts.js
	export let unit = undefined;
	export let percent = undefined;
	export let signed = undefined;
	export let decimals = undefined;
	export let scale = undefined;
	export let zero = undefined;
	export let size = undefined;
	export let labels = undefined;
	export let legend = undefined;
	export let endLabels = undefined;
	export let highlight = undefined;
	export let reference = undefined;
	export let annotations = undefined;
	export let alt = undefined;
	export let xLabel = undefined;

	let host;
	let chart;
	let mounted = false;
	let empty = false;
	let failed = '';
	let run = 0;

	function labeller(sample) {
		if (typeof xFormat === 'function') return xFormat;
		if (xFormat === 'none') return (v) => String(v);
		if (xFormat === 'year') return yearLabel;
		if (xFormat === 'month' || sample instanceof Date) return monthLabel;
		return (v) => String(v);
	}

	function toSpec(rows) {
		const label = labeller(rows[0]?.[x]);
		const keys = [];
		const seen = new Map();
		for (const r of rows) {
			const k = r[x] instanceof Date ? r[x].getTime() : String(r[x]);
			if (!seen.has(k)) {
				seen.set(k, keys.length);
				keys.push(r[x]);
			}
		}
		const at = (r) => seen.get(r[x] instanceof Date ? r[x].getTime() : String(r[x]));
		let list;
		if (series) {
			const by = new Map();
			for (const r of rows) {
				const name = String(r[series]);
				if (!by.has(name)) by.set(name, new Array(keys.length).fill(null));
				by.get(name)[at(r)] = r[y];
			}
			const order = seriesOrder ? seriesOrder.filter((s) => by.has(s)) : [...by.keys()];
			list = order.map((name) => ({ name, values: by.get(name) }));
		} else {
			const cols = Array.isArray(y) ? y : [y];
			list = cols.map((c) => {
				const values = new Array(keys.length).fill(null);
				for (const r of rows) values[at(r)] = r[c];
				return { name: names[c] ?? c, values };
			});
		}
		const many = list.length > 1;
		return {
			type,
			x: keys.map((k) => label(k)),
			series: list.map((s, i) => ({
				name: s.name,
				values: s.values.map((v) => (v === null || v === undefined ? null : Number(v))),
				color: colors[s.name] ?? (many ? i + 1 : undefined),
				scenario: scenarios[s.name],
				area: area && !many
			})),
			unit,
			percent,
			signed,
			decimals,
			scale,
			zero,
			size,
			labels,
			legend,
			endLabels,
			highlight,
			reference,
			annotations,
			alt,
			xLabel
		};
	}

	async function draw() {
		const mine = ++run;
		try {
			const [C, rows] = await Promise.all([charts(), rowsOf(data)]);
			if (mine !== run || !host) return;
			empty = rows.length === 0;
			if (empty) {
				chart?.destroy();
				chart = null;
				host.textContent = '';
				return;
			}
			const spec = toSpec(rows);
			// strip undefined so charts.js defaults apply
			for (const k of Object.keys(spec)) if (spec[k] === undefined) delete spec[k];
			chart = C.render(host, spec);
			failed = '';
		} catch (e) {
			console.error('[BiChart]', e);
			failed = e?.message ?? String(e);
		}
	}

	onMount(() => {
		mounted = true;
	});
	onDestroy(() => chart?.destroy());

	// redraw whenever the query (a filter changed) or any option changes
	$: if (mounted)
		draw(data, x, y, series, seriesOrder, colors, type, unit, percent, reference, annotations, highlight, size);
</script>

<figure class="bi-chart-card" class:bi-card--flat={flat} class:lab-chart-flat={flat}>
	{#if title || subtitle}
		<div class="bi-chart-card__head">
			<div>
				{#if title}<h3 class="bi-chart-card__title">{title}</h3>{/if}
				{#if subtitle}<p class="bi-chart-card__subtitle">{subtitle}</p>{/if}
			</div>
		</div>
	{/if}
	<div bind:this={host} class="lab-chart-host" class:lab-chart-sm={size === 'sm'} class:lab-chart-lg={size === 'lg'} />
	{#if empty}
		<p class="lab-chart-empty">No data for this selection.</p>
	{:else if failed}
		<p class="lab-chart-empty">Chart failed to load: {failed}</p>
	{/if}
	{#if source || note}
		<figcaption class="bi-chart-card__foot">
			{#if note}<span>{note}</span>{/if}
			{#if source}<span>Source: {source}</span>{/if}
		</figcaption>
	{/if}
</figure>
