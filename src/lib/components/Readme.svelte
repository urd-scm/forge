<!-- A README: Markdown rendered safely by the server, or plain text. -->
<script lang="ts">
	import { baseName } from '#lib/paths.ts';
	import type { ReadmeView } from '#lib/types.ts';

	let { readme, link }: { readme: ReadmeView; link: string } = $props();
</script>

<section class="readme" aria-labelledby="readme-title">
	<header>
		<h2 id="readme-title"><a href={link}>{baseName(readme.path)}</a></h2>
	</header>
	{#if readme.markdown}
		<!-- Rendered without raw HTML and sanitised on the server (see markdown.ts). -->
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		<div class="prose">{@html readme.html}</div>
	{:else}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		<pre class="plain">{@html readme.html}</pre>
	{/if}
</section>

<style>
	.readme {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		margin-top: var(--space-5);
	}
	header {
		padding: var(--space-2) var(--space-4);
		border-bottom: 1px solid var(--line);
	}
	h2 {
		font-size: var(--step--1);
		font-family: var(--font-code);
		font-weight: 600;
	}
	h2 a {
		color: var(--text);
	}
	.prose {
		padding: var(--space-4) var(--space-5) var(--space-5);
		max-width: 52rem;
		line-height: 1.65;
		overflow-wrap: anywhere;
	}
	.plain {
		margin: 0;
		padding: var(--space-4);
		white-space: pre-wrap;
		font-size: 0.8125rem;
	}
	.prose :global(h1),
	.prose :global(h2),
	.prose :global(h3) {
		margin: 1.4em 0 0.5em;
		line-height: 1.25;
	}
	.prose :global(h1) {
		font-size: var(--step-2);
	}
	.prose :global(h2) {
		font-size: var(--step-1);
		padding-bottom: 0.25em;
		border-bottom: 1px solid var(--line);
	}
	.prose > :global(:first-child) {
		margin-top: 0;
	}
	.prose :global(p),
	.prose :global(ul),
	.prose :global(ol),
	.prose :global(table),
	.prose :global(blockquote),
	.prose :global(pre) {
		margin: 0 0 1em;
	}
	.prose :global(code) {
		background: var(--sunk);
		border-radius: 4px;
		padding: 0.1em 0.3em;
	}
	.prose :global(pre) {
		background: var(--sunk);
		border-radius: var(--radius);
		padding: var(--space-3) var(--space-4);
		overflow-x: auto;
		font-size: 0.8125rem;
	}
	.prose :global(pre code) {
		background: none;
		padding: 0;
		font-size: 1em;
	}
	.prose :global(img) {
		max-width: 100%;
		height: auto;
	}
	.prose :global(blockquote) {
		border-left: 3px solid var(--line-strong);
		padding-left: var(--space-4);
		color: var(--muted);
	}
	.prose :global(table) {
		border-collapse: collapse;
	}
	.prose :global(th),
	.prose :global(td) {
		border: 1px solid var(--line);
		padding: var(--space-1) var(--space-3);
	}
	.prose :global(.align-right) {
		text-align: right;
	}
	.prose :global(.align-center) {
		text-align: center;
	}
</style>
