<!--
	The changeset a page shows: the revision of its URL, the id it names, its message and
	author, and a link to the page at that id, which never moves.
-->
<script lang="ts">
	import { isFullId, shortId } from '#lib/format.ts';
	import { href } from '#lib/paths.ts';
	import type { At } from '#lib/types.ts';
	import Time from './Time.svelte';

	let {
		repo,
		at,
		now,
		permalink = null
	}: { repo: string; at: At; now: number; permalink?: string | null } = $props();

	const c = $derived(at.changeset);
</script>

<div class="at">
	<span class="rev mono" title="The revision of this page">
		{isFullId(at.rev) ? shortId(at.rev) : at.rev}
	</span>
	<a class="summary" href={href({ repo, view: 'changeset', rev: c.id })}>
		{c.summary || '(no message)'}
	</a>
	<span class="meta">
		<span>{c.author.name}</span>
		<Time person={c.author} {now} />
		<a class="mono" href={href({ repo, view: 'changeset', rev: c.id })}>{shortId(c.id)}</a>
		{#if permalink && !isFullId(at.rev)}
			<a href={permalink} title="This page at {c.id}, which never moves">Permalink</a>
		{/if}
	</span>
</div>

<style>
	.at {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-2) var(--space-3);
		padding: var(--space-3) var(--space-4);
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		margin-bottom: var(--space-4);
	}
	.rev {
		color: var(--text);
		background: var(--sunk);
		border: 1px solid var(--line);
		border-left: 3px solid var(--strand-amber);
		border-radius: 4px;
		padding: 0 var(--space-2);
	}
	.summary {
		color: var(--text);
		font-weight: 650;
		flex: 1 1 16rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.summary:hover {
		color: var(--link);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		font-size: var(--step--1);
		color: var(--muted);
	}
	.meta a {
		color: var(--muted);
	}
	.meta a:hover {
		color: var(--link);
	}
</style>
