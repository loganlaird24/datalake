<!--
  BiMultiples: one small BiChart per value of a column (small multiples), in a grid. Each panel
  keeps its entity's color and has its own value axis, so read shapes, not heights across panels.

    data         Evidence query in long form
    facet        column to split on; facetOrder fixes the order (and which facets show)
    colors       { facet value: palette slot 1-8 }
    x, y, and any BiChart option (unit, size, area, annotations, ...) via chart={{ ... }}
-->
<script>
	import { onMount } from 'svelte';
	import BiChart from './BiChart.svelte';
	import { rowsOf } from './designSystem.js';

	export let data;
	export let facet;
	export let facetOrder = undefined;
	export let colors = {};
	export let x;
	export let y;
	export let chart = {};

	let panels = [];
	let mounted = false;
	let run = 0;

	async function update() {
		const mine = ++run;
		const rows = await rowsOf(data);
		if (mine !== run) return;
		const by = new Map();
		for (const r of rows) {
			const k = String(r[facet]);
			if (!by.has(k)) by.set(k, []);
			by.get(k).push(r);
		}
		const order = facetOrder ? facetOrder.filter((k) => by.has(k)) : [...by.keys()];
		panels = order.map((k) => ({ name: k, rows: by.get(k) }));
	}

	onMount(() => (mounted = true));
	$: if (mounted) update(data, facet, facetOrder);
</script>

<div class="lab-multiples">
	{#each panels as p (p.name)}
		<BiChart
			data={p.rows}
			{x}
			{y}
			names={{ [y]: p.name }}
			colors={{ [p.name]: colors[p.name] }}
			size="sm"
			title={p.name}
			{...chart}
		/>
	{/each}
</div>
