<!--
  ChartCard: the design system's chart card frame (title, subtitle, source) around any figure
  that charts.js doesn't draw, such as an Evidence heatmap or the crime map.
-->
<script>
	export let title = '';
	export let subtitle = '';
	export let source = '';
	export let note = '';
	export let flat = false;
</script>

<figure class="bi-chart-card lab-card" class:bi-card--flat={flat}>
	{#if title || subtitle || $$slots.actions}
		<div class="bi-chart-card__head">
			<div>
				{#if title}<h3 class="bi-chart-card__title">{title}</h3>{/if}
				{#if subtitle}<p class="bi-chart-card__subtitle">{subtitle}</p>{/if}
			</div>
			<slot name="actions" />
		</div>
	{/if}
	<div class="lab-card__body"><slot /></div>
	{#if source || note || $$slots.foot}
		<figcaption class="bi-chart-card__foot">
			<slot name="foot" />
			{#if note}<span>{note}</span>{/if}
			{#if source}<span>Source: {source}</span>{/if}
		</figcaption>
	{/if}
</figure>
