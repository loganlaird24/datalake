<!--
  CrimeMap: incidents as category-colored dots (or a density heat map) over a Denton basemap,
  filtered to one time window at a time. Windows are back-to-back calendar periods (ISO weeks,
  pairs of weeks, months, quarters, halves, years); the slider picks one and Play steps through
  them all.

  Every point is loaded once. Dots are filtered on the GPU (deck.gl DataFilterExtension), so
  moving the slider only changes a filter range and playback stays smooth at any window size.

  Props:
    data    Evidence query with day_num (days since 1970-01-01), crime_category, offense,
            block_address, lat, lon. Pass mapped rows only.
    height  map height in px
-->
<script>
	import { onMount, onDestroy } from 'svelte';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import { CATEGORIES, COLORS } from './crimeCategories.js';

	export let data;
	export let height = 560;

	const DAY_MS = 86400000;
	const FRAME_MS = 800; // one window per frame at 1x
	const STYLES = {
		light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
		dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'
	};
	// sequential blue ramp (dataviz reference palette); low end recedes into the basemap
	const HEAT = {
		light: ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#0f4a96'],
		dark: ['#0f4a96', '#1b64be', '#2370cd', '#338ced', '#6aabf1', '#b6d5f8']
	};
	const WINDOWS = [
		{ id: '1W', label: '1 week' },
		{ id: '2W', label: '2 weeks' },
		{ id: '1M', label: '1 month' },
		{ id: '3M', label: '3 months' },
		{ id: '6M', label: '6 months' },
		{ id: '1Y', label: '1 year' }
	];
	const SPEEDS = [0.5, 1, 2, 4];

	let container;
	let map, overlay, layersMod, heatMod, filterExt;
	let loading = true;
	let error = null;

	let points = []; // sorted by day
	let dayIndex = new Int32Array(0); // points[i].day, for binary search
	let drawOrder = []; // rare categories last, so they draw on top
	let catDays = []; // per category: sorted Int32Array of day numbers
	let minDay = 0;
	let maxDay = 0;

	let windowId = '1M';
	let periods = [];
	let idx = 0;
	let playing = false;
	let speed = 1;
	let mode = 'dots';
	let enabled = CATEGORIES.map(() => true);
	let theme = 'light';
	let timer;
	let themeObserver;

	// ---------------------------------------------------------------- dates & periods
	const utc = (day) => new Date(day * DAY_MS);
	const dayOf = (y, m) => Date.UTC(y, m, 1) / DAY_MS;
	const fmt = (opts) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...opts });
	const fmtDay = fmt({ month: 'short', day: 'numeric', year: 'numeric' });
	const fmtMonthYear = fmt({ month: 'long', year: 'numeric' });
	const fmtMon = fmt({ month: 'short' });

	function label(win, s, e) {
		const a = utc(s);
		const b = utc(e - 1);
		const y = a.getUTCFullYear();
		switch (win) {
			case '1W':
			case '2W':
				return fmtDay.formatRange(a, b);
			case '1M':
				return fmtMonthYear.format(a);
			case '3M':
				return `Q${Math.floor(a.getUTCMonth() / 3) + 1} ${y} (${fmtMon.format(a)}–${fmtMon.format(b)})`;
			case '6M':
				return `${fmtMon.format(a)}–${fmtMon.format(b)} ${y}`;
			default:
				return String(y);
		}
	}

	function buildPeriods(win) {
		const out = [];
		if (win === '1W' || win === '2W') {
			const step = win === '1W' ? 7 : 14;
			const monday = minDay - ((utc(minDay).getUTCDay() + 6) % 7);
			for (let s = monday; s <= maxDay; s += step) out.push([s, s + step]);
		} else {
			const months = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12 }[win];
			const d0 = utc(minDay);
			let y = d0.getUTCFullYear();
			let m = Math.floor(d0.getUTCMonth() / months) * months;
			for (;;) {
				const s = dayOf(y, m);
				if (s > maxDay) break;
				out.push([s, dayOf(y, m + months)]);
				m += months;
				if (m >= 12) {
					y += Math.floor(m / 12);
					m %= 12;
				}
			}
		}
		return out.map(([start, end]) => ({
			start,
			end,
			label: label(win, start, end),
			startsBefore: start < minDay,
			endsAfter: end > maxDay + 1
		}));
	}

	// ---------------------------------------------------------------- counting
	function lowerBound(arr, v) {
		let lo = 0;
		let hi = arr.length;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (arr[mid] < v) lo = mid + 1;
			else hi = mid;
		}
		return lo;
	}
	const countCat = (c, s, e) => lowerBound(catDays[c], e) - lowerBound(catDays[c], s);

	// ---------------------------------------------------------------- colors
	const rgb = (hex, a = 255) => [
		parseInt(hex.slice(1, 3), 16),
		parseInt(hex.slice(3, 5), 16),
		parseInt(hex.slice(5, 7), 16),
		a
	];
	$: modeIdx = theme === 'dark' ? 1 : 0;
	$: palette = CATEGORIES.map((c) => rgb(COLORS[c][modeIdx]));
	$: swatches = CATEGORIES.map((c) => COLORS[c][modeIdx]);

	function currentTheme() {
		const t = document.documentElement.getAttribute('data-theme');
		if (t === 'dark' || t === 'light') return t;
		return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
	}

	const esc = (s) =>
		String(s ?? '').replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

	// ---------------------------------------------------------------- state changes
	function setWindow(win) {
		const anchor = periods[idx]?.start ?? maxDay;
		windowId = win;
		periods = buildPeriods(win);
		const i = periods.findIndex((p) => anchor >= p.start && anchor < p.end);
		idx = i >= 0 ? i : periods.length - 1;
	}

	function latestCompleteIdx() {
		for (let i = periods.length - 1; i >= 0; i--) if (!periods[i].endsAfter) return i;
		return periods.length - 1;
	}

	function play() {
		if (idx >= periods.length - 1) idx = 0;
		playing = true;
		tick();
	}
	function tick() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (!playing) return;
			if (idx < periods.length - 1) {
				idx += 1;
				tick();
			} else {
				playing = false;
			}
		}, FRAME_MS / speed);
	}
	function pause() {
		playing = false;
		clearTimeout(timer);
	}
	function toggleCat(i) {
		enabled[i] = !enabled[i];
		enabled = enabled;
	}
	function onlyCat(i) {
		enabled = CATEGORIES.map((_, j) => j === i);
	}
	function showAll() {
		enabled = CATEGORIES.map(() => true);
	}

	// ---------------------------------------------------------------- derived view state
	$: period = periods[idx];
	$: catCounts =
		period && catDays.length
			? CATEGORIES.map((_, c) => countCat(c, period.start, period.end))
			: CATEGORIES.map(() => 0);
	$: shown = catCounts.reduce((sum, n, c) => sum + (enabled[c] ? n : 0), 0);
	$: bars =
		catDays.length && periods.length
			? periods.map((p) =>
					CATEGORIES.reduce((sum, _, c) => sum + (enabled[c] ? countCat(c, p.start, p.end) : 0), 0)
				)
			: [];
	$: barMax = Math.max(1, ...bars);
	$: periodNote = !period
		? ''
		: period.startsBefore
			? `records start ${fmtDay.format(utc(minDay))}`
			: period.endsAfter
				? `records through ${fmtDay.format(utc(maxDay))}`
				: '';

	// ---------------------------------------------------------------- layers
	function heatSlice(p) {
		const out = [];
		const end = lowerBound(dayIndex, p.end);
		for (let i = lowerBound(dayIndex, p.start); i < end; i++) {
			const d = points[i];
			if (enabled[d.cat]) out.push(d);
		}
		return out;
	}

	function updateLayers() {
		if (!overlay || !period) return;
		const ring = theme === 'dark' ? [25, 25, 25, 220] : [255, 255, 255, 220];
		if (mode === 'dots') {
			overlay.setProps({
				layers: [
					new layersMod.ScatterplotLayer({
						id: 'incidents',
						data: drawOrder,
						getPosition: (d) => d.pos,
						getFillColor: (d) => palette[d.cat],
						getLineColor: ring,
						getRadius: 20,
						radiusUnits: 'meters',
						radiusMinPixels: 2.5,
						radiusMaxPixels: 8,
						stroked: true,
						lineWidthUnits: 'pixels',
						getLineWidth: 0.75,
						opacity: 0.85,
						pickable: true,
						autoHighlight: true,
						highlightColor: theme === 'dark' ? [255, 255, 255, 200] : [25, 25, 25, 200],
						getFilterValue: (d) => d.day,
						filterRange: [period.start - 0.5, period.end - 0.5],
						getFilterCategory: (d) => d.cat,
						filterCategories: enabled.flatMap((on, c) => (on ? [c] : [])),
						extensions: [filterExt],
						updateTriggers: { getFillColor: theme, getLineColor: theme }
					})
				]
			});
		} else {
			overlay.setProps({
				layers: [
					new heatMod.HeatmapLayer({
						id: 'heat',
						data: heatSlice(period),
						getPosition: (d) => d.pos,
						getWeight: 1,
						radiusPixels: 30,
						intensity: 1,
						threshold: 0.04,
						colorRange: HEAT[theme].map((h) => rgb(h).slice(0, 3))
					})
				]
			});
		}
	}

	// arguments are listed so Svelte re-runs this after period/palette are recomputed
	$: if (!loading) updateLayers(period, enabled, mode, theme, palette);

	function getTooltip({ object }) {
		if (!object || mode !== 'dots') return null;
		const cat = CATEGORIES[object.cat];
		return {
			html: `<div class="cm-tip-title">${esc(object.offense)}</div>
				<div class="cm-tip-row"><span class="cm-tip-swatch" style="background:${COLORS[cat][modeIdx]}"></span>${esc(cat)}</div>
				<div class="cm-tip-row">${esc(fmtDay.format(utc(object.day)))}</div>
				<div class="cm-tip-row cm-tip-muted">${esc(object.block ?? '')} block</div>`,
			className: 'cm-tooltip',
			style: {
				background: theme === 'dark' ? '#191919' : '#ffffff',
				color: theme === 'dark' ? '#efefef' : '#191919',
				border: `1px solid ${theme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(11,11,11,0.12)'}`,
				borderRadius: '6px',
				padding: '8px 10px',
				fontSize: '12px',
				lineHeight: '1.45',
				boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
			}
		};
	}

	// ---------------------------------------------------------------- setup
	function prepare(rows) {
		const catIndex = Object.fromEntries(CATEGORIES.map((c, i) => [c, i]));
		const pts = [];
		for (const r of rows) {
			const lat = Number(r.lat);
			const lon = Number(r.lon);
			const cat = catIndex[r.crime_category];
			if (!Number.isFinite(lat) || !Number.isFinite(lon) || cat === undefined) continue;
			pts.push({
				pos: [lon, lat],
				day: Number(r.day_num),
				cat,
				offense: r.offense,
				block: r.block_address
			});
		}
		pts.sort((a, b) => a.day - b.day);
		points = pts;
		dayIndex = Int32Array.from(pts, (p) => p.day);
		minDay = dayIndex[0];
		maxDay = dayIndex[dayIndex.length - 1];

		const days = CATEGORIES.map(() => []);
		for (const p of pts) days[p.cat].push(p.day);
		catDays = days.map((d) => Int32Array.from(d)); // already day-sorted

		const rank = CATEGORIES.map((_, c) => c).sort((a, b) => catDays[b].length - catDays[a].length);
		const rankOf = [];
		rank.forEach((c, r) => (rankOf[c] = r));
		drawOrder = [...pts].sort((a, b) => rankOf[a.cat] - rankOf[b.cat]);

		const q = (arr, f) => arr[Math.min(arr.length - 1, Math.floor(f * arr.length))];
		const lats = pts.map((p) => p.pos[1]).sort((a, b) => a - b);
		const lons = pts.map((p) => p.pos[0]).sort((a, b) => a - b);
		return [
			[q(lons, 0.005), q(lats, 0.005)],
			[q(lons, 0.995), q(lats, 0.995)]
		];
	}

	onMount(async () => {
		try {
			theme = currentTheme();
			themeObserver = new MutationObserver(() => {
				const t = currentTheme();
				if (t !== theme) {
					theme = t;
					map?.setStyle(STYLES[t]);
				}
			});
			themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

			const [maplibre, deckMapbox, layers, heat, ext] = await Promise.all([
				import('maplibre-gl'),
				import('@deck.gl/mapbox'),
				import('@deck.gl/layers'),
				import('@deck.gl/aggregation-layers'),
				import('@deck.gl/extensions'),
				data?.fetch?.()
			]);
			layersMod = layers;
			heatMod = heat;
			filterExt = new ext.DataFilterExtension({ filterSize: 1, categorySize: 1 });

			const bounds = prepare(Array.from(data ?? []));
			if (!points.length) throw new Error('No mapped incidents in the data.');
			periods = buildPeriods(windowId);
			idx = latestCompleteIdx();

			const maplibregl = maplibre.default ?? maplibre;
			map = new maplibregl.Map({
				container,
				style: STYLES[theme],
				bounds,
				fitBoundsOptions: { padding: 24 },
				cooperativeGestures: true,
				attributionControl: { compact: true }
			});
			map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
			overlay = new deckMapbox.MapboxOverlay({ interleaved: false, layers: [], getTooltip });
			map.addControl(overlay);
			loading = false;
		} catch (e) {
			console.error('[CrimeMap]', e);
			error = e?.message ?? String(e);
		}
	});

	onDestroy(() => {
		clearTimeout(timer);
		themeObserver?.disconnect();
		map?.remove();
	});
</script>

<div class="cm" style="--cm-height: {height}px">
	<div class="cm-controls" role="toolbar" aria-label="Map controls">
		<div class="cm-group" role="radiogroup" aria-label="Time window">
			<span class="cm-label">Window</span>
			{#each WINDOWS as w}
				<button
					class="cm-seg"
					role="radio"
					aria-checked={windowId === w.id}
					title={w.label}
					on:click={() => setWindow(w.id)}
					disabled={loading}>{w.id}</button
				>
			{/each}
		</div>
		<div class="cm-group" role="radiogroup" aria-label="Display">
			<button class="cm-seg" role="radio" aria-checked={mode === 'dots'} on:click={() => (mode = 'dots')}
				>Dots</button
			>
			<button class="cm-seg" role="radio" aria-checked={mode === 'heat'} on:click={() => (mode = 'heat')}
				>Heat</button
			>
		</div>
	</div>

	<div class="cm-map-wrap">
		<div class="cm-map" bind:this={container} />
		{#if period}
			<div class="cm-badge" aria-live={playing ? 'off' : 'polite'}>
				<div class="cm-badge-period">{period.label}</div>
				<div class="cm-badge-count">
					{shown.toLocaleString()} incident{shown === 1 ? '' : 's'}{periodNote ? ` · ${periodNote}` : ''}
				</div>
				{#if mode === 'heat'}
					<div class="cm-badge-note">Heat shows where incidents cluster within this window</div>
				{/if}
			</div>
		{/if}
		{#if loading}
			<div class="cm-overlay-msg">{error ? `Map failed to load: ${error}` : 'Loading map…'}</div>
		{/if}
	</div>

	<div class="cm-timeline">
		<button
			class="cm-play"
			on:click={() => (playing ? pause() : play())}
			disabled={loading}
			aria-label={playing ? 'Pause' : 'Play through every window'}
			title={playing ? 'Pause' : 'Play'}
		>
			{#if playing}
				<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="2" width="3.5" height="12" rx="1" /><rect x="9.5" y="2" width="3.5" height="12" rx="1" /></svg>
			{:else}
				<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11a.5.5 0 0 0 .77.42l8.5-5.5a.5.5 0 0 0 0-.84l-8.5-5.5A.5.5 0 0 0 4 2.5z" /></svg>
			{/if}
		</button>

		<div class="cm-scrub">
			<svg class="cm-bars" viewBox="0 0 {Math.max(1, bars.length)} 100" preserveAspectRatio="none" aria-hidden="true">
				{#each bars as n, i}
					<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
					<rect
						x={i + (bars.length > 60 ? 0.1 : 0.15)}
						width={bars.length > 60 ? 0.8 : 0.7}
						y={100 - (n / barMax) * 100}
						height={(n / barMax) * 100}
						class:cm-bar-current={i === idx}
						class:cm-bar-partial={periods[i]?.startsBefore || periods[i]?.endsAfter}
						on:click={() => {
							pause();
							idx = i;
						}}
					/>
				{/each}
			</svg>
			<input
				type="range"
				min="0"
				max={Math.max(0, periods.length - 1)}
				step="1"
				bind:value={idx}
				on:input={pause}
				disabled={loading}
				aria-label="Time window position"
				aria-valuetext={period?.label}
			/>
			{#if periods.length}
				<div class="cm-scrub-ends">
					<span>{periods[0].label}</span>
					<span>{periods[periods.length - 1].label}</span>
				</div>
			{/if}
		</div>

		<label class="cm-speed">
			<span class="cm-label">Speed</span>
			<select bind:value={speed} on:change={() => playing && tick()}>
				{#each SPEEDS as s}<option value={s}>{s}×</option>{/each}
			</select>
		</label>
	</div>

	<div class="cm-legend" aria-label="Categories: click to show or hide">
		{#each CATEGORIES as cat, i}
			<div class="cm-chip" class:cm-chip-off={!enabled[i]}>
				<button class="cm-chip-main" aria-pressed={enabled[i]} on:click={() => toggleCat(i)}>
					<span class="cm-swatch" style="background:{swatches[i]}" />
					<span class="cm-chip-name">{cat}</span>
					<span class="cm-chip-count">{catCounts[i].toLocaleString()}</span>
				</button>
				<button class="cm-chip-only" on:click={() => onlyCat(i)} title="Show only {cat}">only</button>
			</div>
		{/each}
		{#if enabled.some((on) => !on)}
			<button class="cm-showall" on:click={showAll}>Show all</button>
		{/if}
	</div>
</div>

<style>
	.cm {
		--cm-surface: var(--base-100, #fff);
		--cm-raised: var(--base-200, #f4f4f5);
		--cm-border: var(--base-300, #e4e4e7);
		--cm-ink: var(--base-content, #191919);
		--cm-muted: var(--base-content-muted, #666);
		margin: 1rem 0 1.5rem;
		font-size: 0.875rem;
		color: var(--cm-ink);
	}
	.cm-controls {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.5rem;
		margin-bottom: 0.5rem;
	}
	.cm-group {
		display: flex;
		align-items: center;
		gap: 2px;
		flex-wrap: wrap;
	}
	.cm-label {
		color: var(--cm-muted);
		margin-right: 0.4rem;
		font-size: 0.8rem;
	}
	.cm-seg {
		border: 1px solid var(--cm-border);
		background: var(--cm-surface);
		color: var(--cm-ink);
		padding: 0.2rem 0.6rem;
		border-radius: 4px;
		font-variant-numeric: tabular-nums;
		cursor: pointer;
	}
	.cm-seg[aria-checked='true'] {
		background: var(--cm-ink);
		color: var(--cm-surface);
		border-color: var(--cm-ink);
	}
	.cm-seg:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.cm-map-wrap {
		position: relative;
		height: var(--cm-height);
		border: 1px solid var(--cm-border);
		border-radius: 6px;
		overflow: hidden;
	}
	.cm-map {
		position: absolute;
		inset: 0;
	}
	.cm-badge {
		position: absolute;
		top: 10px;
		left: 10px;
		z-index: 2;
		pointer-events: none;
		background: color-mix(in srgb, var(--cm-surface) 88%, transparent);
		border: 1px solid var(--cm-border);
		border-radius: 6px;
		padding: 6px 10px;
		max-width: calc(100% - 70px);
	}
	.cm-badge-period {
		font-weight: 600;
		font-size: 1rem;
		font-variant-numeric: tabular-nums;
	}
	.cm-badge-count,
	.cm-badge-note {
		color: var(--cm-muted);
		font-size: 0.8rem;
		font-variant-numeric: tabular-nums;
	}
	.cm-overlay-msg {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		color: var(--cm-muted);
		z-index: 3;
	}
	.cm-timeline {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-top: 0.6rem;
	}
	.cm-play {
		flex: none;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		border: none;
		background: var(--cm-ink);
		color: var(--cm-surface);
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	.cm-play svg {
		width: 14px;
		height: 14px;
		fill: currentColor;
	}
	.cm-play:disabled {
		opacity: 0.5;
	}
	.cm-scrub {
		flex: 1;
		min-width: 0;
		position: relative;
	}
	.cm-bars {
		display: block;
		width: 100%;
		height: 34px;
	}
	.cm-bars rect {
		fill: var(--cm-muted);
		opacity: 0.35;
		cursor: pointer;
	}
	.cm-bars rect.cm-bar-partial {
		opacity: 0.18;
	}
	.cm-bars rect.cm-bar-current {
		fill: var(--cm-ink);
		opacity: 1;
	}
	.cm-scrub input[type='range'] {
		width: 100%;
		margin: 2px 0 0;
		accent-color: var(--cm-ink);
	}
	.cm-scrub-ends {
		display: flex;
		justify-content: space-between;
		color: var(--cm-muted);
		font-size: 0.75rem;
	}
	.cm-speed {
		flex: none;
		display: flex;
		align-items: center;
	}
	.cm-speed select {
		border: 1px solid var(--cm-border);
		background: var(--cm-surface);
		color: var(--cm-ink);
		border-radius: 4px;
		padding: 0.15rem 0.3rem;
	}
	.cm-legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin-top: 0.75rem;
	}
	.cm-chip {
		display: flex;
		align-items: stretch;
		border: 1px solid var(--cm-border);
		border-radius: 999px;
		overflow: hidden;
		background: var(--cm-surface);
	}
	.cm-chip-main {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.2rem 0.5rem 0.2rem 0.6rem;
		background: none;
		border: none;
		color: var(--cm-ink);
		cursor: pointer;
	}
	.cm-swatch {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		flex: none;
	}
	.cm-chip-count {
		color: var(--cm-muted);
		font-variant-numeric: tabular-nums;
	}
	.cm-chip-off .cm-swatch {
		background: transparent !important;
		box-shadow: inset 0 0 0 1.5px var(--cm-muted);
	}
	.cm-chip-off .cm-chip-name {
		color: var(--cm-muted);
		text-decoration: line-through;
	}
	.cm-chip-only {
		border: none;
		border-left: 1px solid var(--cm-border);
		background: none;
		color: var(--cm-muted);
		font-size: 0.72rem;
		padding: 0 0.5rem;
		cursor: pointer;
	}
	.cm-chip-only:hover,
	.cm-chip-main:hover {
		background: var(--cm-raised);
	}
	.cm-showall {
		border: none;
		background: none;
		color: var(--primary, #2563eb);
		cursor: pointer;
		padding: 0.2rem 0.4rem;
	}
	:global(.cm-tooltip .cm-tip-title) {
		font-weight: 600;
		margin-bottom: 2px;
	}
	:global(.cm-tooltip .cm-tip-row) {
		display: flex;
		align-items: center;
		gap: 6px;
	}
	:global(.cm-tooltip .cm-tip-swatch) {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		display: inline-block;
	}
	:global(.cm-tooltip .cm-tip-muted) {
		opacity: 0.7;
	}
</style>
