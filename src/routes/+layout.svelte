<script lang="ts">
	import '@fontsource-variable/atkinson-hyperlegible-next';
	import '@fontsource-variable/jetbrains-mono';
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	// The Latin files of the two fonts, asked for with the page rather than after its styles.
	import uiFont from '@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2?url';
	import codeFont from '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2?url';
	import Lockup from '#lib/components/Lockup.svelte';
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();

	const themes = [
		{ value: 'system', label: 'System' },
		{ value: 'light', label: 'Light' },
		{ value: 'dark', label: 'Dark' }
	] as const;
	const current = $derived(data.theme ?? 'system');
</script>

<svelte:head>
	<link rel="icon" href={favicon} type="image/svg+xml" />
	<link rel="preload" href={uiFont} as="font" type="font/woff2" crossorigin="anonymous" />
	<link rel="preload" href={codeFont} as="font" type="font/woff2" crossorigin="anonymous" />
</svelte:head>

<a class="skip" href="#main">Skip to content</a>

<header class="site">
	<div class="bar">
		<a class="home" href="/" aria-label="Urd forge: all repositories">
			<Lockup height={26} />
		</a>
	</div>
</header>

<main id="main">
	{@render children()}
</main>

<footer class="site">
	<div class="bar">
		<p class="about">
			A read-only forge for Urd repositories. <a href="https://github.com/urd-scm/forge">
				Its source
			</a>.
		</p>
		<form method="POST" action="/?/theme" class="themes">
			<input type="hidden" name="back" value={page.url.pathname + page.url.search} />
			<span id="theme-label" class="muted">Colours</span>
			<span role="group" aria-labelledby="theme-label">
				{#each themes as theme (theme.value)}
					<button
						type="submit"
						name="theme"
						value={theme.value}
						aria-pressed={current === theme.value}
					>
						{theme.label}
					</button>
				{/each}
			</span>
		</form>
	</div>
</footer>

<style>
	.skip {
		position: absolute;
		left: var(--space-4);
		top: -3rem;
		background: var(--surface);
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius);
		z-index: 10;
	}
	.skip:focus {
		top: var(--space-2);
	}
	.bar {
		max-width: var(--page);
		margin: 0 auto;
		padding: 0 var(--space-5);
		display: flex;
		align-items: center;
		gap: var(--space-4);
	}
	header.site {
		border-bottom: 1px solid var(--line);
		background: var(--surface);
	}
	header.site .bar {
		height: 3.25rem;
	}
	.home {
		display: block;
		padding: var(--space-1) 0;
	}
	main {
		max-width: var(--page);
		margin: 0 auto;
		padding: var(--space-5) var(--space-5) var(--space-7);
		min-height: 70vh;
	}
	footer.site {
		border-top: 1px solid var(--line);
		font-size: var(--step--1);
	}
	footer.site .bar {
		justify-content: space-between;
		flex-wrap: wrap;
		padding-top: var(--space-4);
		padding-bottom: var(--space-5);
	}
	.about {
		margin: 0;
		color: var(--muted);
	}
	.themes {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.themes [role='group'] {
		display: inline-flex;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius);
		overflow: hidden;
	}
	.themes button {
		font: inherit;
		color: var(--text);
		background: none;
		border: 0;
		padding: var(--space-1) var(--space-3);
		cursor: pointer;
	}
	.themes button + button {
		border-left: 1px solid var(--line-strong);
	}
	.themes button[aria-pressed='true'] {
		background: var(--sunk);
		font-weight: 700;
	}
	@media (max-width: 40rem) {
		.bar,
		main {
			padding-left: var(--space-4);
			padding-right: var(--space-4);
		}
	}
</style>
