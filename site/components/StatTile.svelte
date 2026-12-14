<!--
  StatTile: the design system's stat tile (label, context, value, one change label) for the
  first row of an Evidence query.

    data       Evidence query; the first row is used
    value      column with the actual value
    reference  column with the value it is compared with (optional)
    vs         what the reference is: "PY" (previous year), "PP", "PL"
    better     "up" | "down" | "none": which direction is good for the reader
    as         "percent" (default) | "points" | "absolute": how the change is shown
    label, context   the tile's title and the line under it (the unit)
    period     optional date column; its month is added to the context ("USD/lb · Oct 2026")
    decimals, percent, scale   number options for the value (BrewedNumbers.format)
-->
<script>
	import { onMount } from 'svelte';
	import { cards, rowsOf, monthLabel } from './designSystem.js';

	export let data;
	export let value;
	export let reference = undefined;
	export let vs = 'PY';
	export let better = 'up';
	export let as = 'percent';
	export let label = '';
	export let context = '';
	export let period = undefined;
	export let decimals = undefined;
	export let percent = false;
	export let scale = undefined;

	let shown = '–';
	let when = '';
	let deltaHtml = '';
	let mounted = false;

	async function update() {
		const [C, rows] = await Promise.all([cards(), rowsOf(data)]);
		const row = rows[0];
		if (!row) return;
		const N = window.BrewedNumbers;
		when = period ? monthLabel(row[period]) : '';
		const v = Number(row[value]);
		shown = N.format(v, { decimals, percent, scale });
		const r = reference ? Number(row[reference]) : NaN;
		// markup from cards.js: built from numbers and escaped text only
		deltaHtml = Number.isFinite(v) && Number.isFinite(r) ? C.delta(v, r, { vs, better, as }) : '';
	}

	onMount(() => (mounted = true));
	$: if (mounted) update(data, value, reference);
</script>

<div class="bi-stat">
	<p class="bi-stat__label">{label}</p>
	{#if context || when}<p class="bi-stat__context">{[context, when].filter(Boolean).join(' · ')}</p>{/if}
	<p class="bi-stat__value">{shown}</p>
	{#if deltaHtml}{@html deltaHtml}{/if}
</div>
