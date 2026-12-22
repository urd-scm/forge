<!-- Where a page is in the tree: each folder above it a link. -->
<script lang="ts">
	import { crumbs, href } from '#lib/paths.ts';

	let {
		repo,
		rev,
		path,
		view = 'tree'
	}: { repo: string; rev: string; path: string; view?: 'tree' | 'log' } = $props();

	const trail = $derived(crumbs(path));
	const rootName = $derived(repo.slice(repo.lastIndexOf('/') + 1));
</script>

<nav class="trail" aria-label="Path">
	<ol>
		<li><a href={href({ repo, view, rev, path: '' })}>{rootName}</a></li>
		{#each trail as crumb, i (crumb.path)}
			<li>
				{#if i === trail.length - 1}
					<span aria-current="page">{crumb.name}</span>
				{:else}
					<a href={href({ repo, view, rev, path: crumb.path })}>{crumb.name}</a>
				{/if}
			</li>
		{/each}
	</ol>
</nav>

<style>
	ol {
		display: flex;
		flex-wrap: wrap;
		list-style: none;
		margin: 0 0 var(--space-3);
		padding: 0;
		font-family: var(--font-code);
		font-size: var(--step--1);
	}
	li {
		overflow-wrap: anywhere;
	}
	li + li::before {
		content: '/';
		color: var(--muted);
		padding: 0 0.4em;
	}
	[aria-current='page'] {
		font-weight: 700;
	}
</style>
