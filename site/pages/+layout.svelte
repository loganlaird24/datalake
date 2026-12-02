<!--
  Site-wide layout: Evidence's default layout with the Brewed Insights wordmark and a back link
  to the main site (brewedinsights.me). Evidence's header has no slot for extra links, so the
  back link sits at the top of every page instead.
-->
<script>
	import '@evidence-dev/tailwind/fonts.css';
	import '../app.css';
	import { EvidenceDefaultLayout } from '@evidence-dev/core-components';
	export let data;
</script>

<EvidenceDefaultLayout
	{data}
	lightLogo="/brand/wordmark-light.svg"
	darkLogo="/brand/wordmark-dark.svg"
	homePageName="Lab home"
	githubRepo="https://github.com/loganlaird24/datalake"
>
	<div slot="content">
		<a
			class="inline-block mb-1 text-[13px] text-base-content-muted no-underline hover:text-primary hover:underline"
			href="https://brewedinsights.me">← brewedinsights.me</a>
		<slot />
	</div>
</EvidenceDefaultLayout>

<svelte:head>
	<!-- the wordmark is wide; Evidence sizes the logo at 20px tall, which makes the text tiny -->
	{@html '<style>header img[alt="Home"]{height:2.25rem}</style>'}
</svelte:head>
