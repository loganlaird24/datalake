<!--
  Site-wide layout: Evidence's default layout with the Brewed Insights wordmark and a back link
  to the main site (brewedinsights.me). Evidence's header has no slot for extra links, so the
  back link sits at the top of every page instead.

  The Brewed Insights design system (fonts, tokens, components) is linked from
  static/design-system/, a copy made by scripts/sync-design-system.mjs; components/lab.css maps
  Evidence's shell onto its tokens.
-->
<script>
	import '@evidence-dev/tailwind/fonts.css';
	import '../app.css';
	import '$lib/lab.css';
	import { EvidenceDefaultLayout } from '@evidence-dev/core-components';
	export let data;

	const DS = '/design-system';
	const sheets = ['fonts/fonts.css', 'dist/tokens.css', 'dist/type.css', 'dist/icons.css', 'dist/components.css'];
</script>

<EvidenceDefaultLayout
	{data}
	lightLogo="/brand/wordmark-light.svg"
	darkLogo="/brand/wordmark-dark.svg"
	homePageName="Lab home"
	githubRepo="https://github.com/loganlaird24/datalake"
>
	<div slot="content">
		<a class="bi-link bi-link--quiet lab-backlink" href="https://brewedinsights.me">← brewedinsights.me</a>
		<slot />
	</div>
</EvidenceDefaultLayout>

<svelte:head>
	<link rel="preload" href="{DS}/fonts/figtree/figtree-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin="anonymous" />
	{#each sheets as href}
		<link rel="stylesheet" href="{DS}/{href}" />
	{/each}
	<!-- the wordmark is wide; Evidence sizes the logo at 20px tall, which makes the text tiny -->
	{@html '<style>header img[alt="Home"]{height:2.25rem}.lab-backlink{display:inline-block;margin-bottom:.25rem;font-size:.8125rem}</style>'}
</svelte:head>
