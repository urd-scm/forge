<!-- A page of history from a revision, optionally of a path. -->
<script lang="ts">
	import PathTrail from '#lib/components/PathTrail.svelte';
	import Rail from '#lib/components/Rail.svelte';
	import RepoHeader from '#lib/components/RepoHeader.svelte';
	import { isFullId, shortId } from '#lib/format.ts';
	import { href } from '#lib/paths.ts';
	import type { LogPage } from '#lib/server/pages.ts';

	let { page, description, now }: { page: LogPage; description: string; now: number } = $props();
	const location = $derived({
		repo: page.repo,
		view: 'log' as const,
		rev: page.at.rev,
		path: page.path
	});
	const shownRev = $derived(isFullId(page.at.rev) ? shortId(page.at.rev) : page.at.rev);
</script>

<svelte:head>
	<title>History{page.path ? ` of ${page.path}` : ''} · {page.repo} · Urd forge</title>
</svelte:head>

<RepoHeader
	repo={page.repo}
	{description}
	tab="history"
	rev={page.at.rev}
	view="log"
	path={page.path}
/>

<div class="intro">
	<h2>
		History from <span class="mono">{shownRev}</span>{#if page.path !== ''}, of{/if}
	</h2>
	{#if page.path !== ''}
		<PathTrail repo={page.repo} rev={page.at.rev} path={page.path} view="log" />
	{/if}
</div>

{#if !page.first}
	<p class="paging"><a href={href(location)}>Back to the latest changes</a></p>
{/if}

{#if page.changesets.length > 0}
	<Rail repo={page.repo} changesets={page.changesets} {now} continues={page.next !== null} />
{:else if page.next !== null}
	<p class="scanned">
		No changeset in this stretch of history changes {page.path}. Each page looks at a bounded number
		of changesets; older ones may.
	</p>
{:else}
	<p class="scanned">No changeset {page.path === '' ? 'here' : `changes ${page.path}`}.</p>
{/if}

{#if page.next !== null}
	<p class="paging"><a href="{href(location)}?page={page.next}" rel="next">Older changes</a></p>
{:else if page.changesets.length > 0}
	<p class="end muted">The start of this history.</p>
{/if}

<style>
	.intro {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-2);
		margin-bottom: var(--space-3);
	}
	h2 {
		font-size: var(--step-1);
		font-weight: 700;
	}
	.intro :global(.trail ol) {
		margin: 0;
		font-size: var(--step-0);
	}
	.paging {
		font-size: var(--step--1);
		font-weight: 650;
		margin: var(--space-4) 0;
	}
	.scanned {
		color: var(--muted);
		max-width: 44rem;
	}
	.end {
		font-size: var(--step--1);
		margin: var(--space-4) 0 0;
	}
</style>
