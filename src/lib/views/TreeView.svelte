<!-- A directory at a revision. -->
<script lang="ts">
	import AtBar from '#lib/components/AtBar.svelte';
	import Listing from '#lib/components/Listing.svelte';
	import PathTrail from '#lib/components/PathTrail.svelte';
	import Readme from '#lib/components/Readme.svelte';
	import RepoHeader from '#lib/components/RepoHeader.svelte';
	import { formatBytes, plural } from '#lib/format.ts';
	import { href } from '#lib/paths.ts';
	import type { TreePage } from '#lib/server/pages.ts';

	let { page, description, now }: { page: TreePage; description: string; now: number } = $props();
	const location = $derived({
		repo: page.repo,
		view: 'tree' as const,
		rev: page.at.rev,
		path: page.path
	});
</script>

<svelte:head>
	<title>{page.path === '' ? page.repo : `${page.path} · ${page.repo}`} · Urd forge</title>
</svelte:head>

<RepoHeader
	repo={page.repo}
	{description}
	tab="files"
	rev={page.at.rev}
	view="tree"
	path={page.path}
/>
<AtBar
	repo={page.repo}
	at={page.at}
	{now}
	permalink={href({ ...location, rev: page.at.changeset.id })}
/>
<div class="where">
	<PathTrail repo={page.repo} rev={page.at.rev} path={page.path} />
	<p class="links">
		{#if page.totals}
			<span class="muted">
				{plural(page.totals.files, 'file')}{#if page.totals.dirs > 0}, {plural(
						page.totals.dirs,
						'folder'
					)}{/if},
				{formatBytes(page.totals.size)}
			</span>
		{/if}
		<a href={href({ ...location, view: 'log' })}>History of this folder</a>
	</p>
</div>
{#if page.restricted}
	<p>
		This folder is in the restricted region <span class="mono">{page.restricted.region}</span>: the
		names and sizes of its files are shown, not their contents.
		{#if page.restricted.folder !== page.path}<a
				href={href({ ...location, path: page.restricted.folder })}
			>
				The folder of the region
			</a>.{/if}
	</p>
{/if}
{#if page.after !== null}
	<p class="paging">
		Entries after <span class="mono">{page.after}</span>.
		<a href={href(location)}>Back to the first ones</a>.
	</p>
{/if}
<Listing repo={page.repo} rev={page.at.rev} path={page.path} entries={page.entries} />
{#if page.next !== null}
	<p class="paging">
		<a href="{href(location)}?after={encodeURIComponent(page.next)}">More entries</a>
	</p>
{/if}
{#if page.readme}
	<Readme
		readme={page.readme}
		link={href({ repo: page.repo, view: 'blob', rev: page.at.rev, path: page.readme.path })}
	/>
{/if}

<style>
	.where {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: baseline;
		gap: var(--space-2) var(--space-4);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin: 0 0 var(--space-3);
		font-size: var(--step--1);
	}
	.paging {
		font-size: var(--step--1);
		margin: var(--space-3) 0;
	}
</style>
