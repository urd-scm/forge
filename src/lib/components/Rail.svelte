<!--
	A list of changesets on the line of history: each a node on a strand. A merge, where
	lines meet, is an amber node; the first changeset of a history, where it starts, an
	orange one.
-->
<script lang="ts">
	import { href } from '#lib/paths.ts';
	import { plural, shortId } from '#lib/format.ts';
	import type { ChangesetView } from '#lib/types.ts';
	import Time from './Time.svelte';

	let {
		repo,
		changesets,
		now,
		compact = false,
		continues = false
	}: {
		repo: string;
		changesets: ChangesetView[];
		now: number;
		compact?: boolean;
		/** Whether history goes on below the last one shown. */
		continues?: boolean;
	} = $props();

	function counts(c: ChangesetView): string {
		const parts: string[] = [];
		if (c.files.added) parts.push(`${c.files.added} added`);
		if (c.files.modified) parts.push(`${c.files.modified} changed`);
		if (c.files.removed) parts.push(`${c.files.removed} removed`);
		return parts.length === 0 ? 'no file changed' : parts.join(', ');
	}
</script>

<ol class={['rail', { compact, continues }]}>
	{#each changesets as c (c.id)}
		{const kind = $derived(
			c.parents.length > 1 ? 'merge' : c.parents.length === 0 ? 'root' : 'step'
		)}
		<li class={kind}>
			<span class="node" aria-hidden="true"></span>
			<div class="body">
				<a class="summary" href={href({ repo, view: 'changeset', rev: c.id })}>
					{c.summary || '(no message)'}
				</a>
				<p class="meta">
					<span class="who">{c.author.name}</span>
					<Time person={c.author} {now} />
					{#if !compact}
						<span
							class="files"
							title={plural(c.files.added + c.files.modified + c.files.removed, 'file')}
						>
							{counts(c)}
						</span>
					{/if}
					{#if kind === 'merge'}<span class="tag">merge</span>{/if}
					{#if kind === 'root'}<span class="tag">first changeset</span>{/if}
				</p>
			</div>
			<a
				class="id mono"
				href={href({ repo, view: 'changeset', rev: c.id })}
				aria-label="Changeset {c.id}"
			>
				{shortId(c.id)}
			</a>
		</li>
	{/each}
</ol>

<style>
	.rail {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		position: relative;
		display: grid;
		grid-template-columns: 1.5rem 1fr auto;
		gap: 0 var(--space-3);
		align-items: start;
		padding: var(--space-3) 0;
	}
	.compact li {
		padding: var(--space-2) 0;
	}
	/* The strand: from each node down to the next. */
	li::before {
		content: '';
		position: absolute;
		left: calc(0.75rem - 1px);
		top: 0;
		bottom: 0;
		width: 2px;
		background: var(--strand-teal);
	}
	li:first-child::before {
		top: calc(var(--space-3) + 0.55rem);
	}
	.rail:not(.continues) li:last-child::before {
		bottom: calc(100% - var(--space-3) - 0.55rem);
	}
	.compact li:first-child::before {
		top: calc(var(--space-2) + 0.55rem);
	}
	.compact:not(.continues) li:last-child::before {
		bottom: calc(100% - var(--space-2) - 0.55rem);
	}
	.node {
		position: relative;
		grid-column: 1;
		justify-self: center;
		margin-top: 0.3rem;
		width: 0.7rem;
		height: 0.7rem;
		border-radius: 50%;
		background: var(--strand-teal);
		box-shadow: 0 0 0 3px var(--ground);
	}
	.merge .node {
		background: var(--ground);
		border: 3px solid var(--strand-amber);
		width: 0.85rem;
		height: 0.85rem;
		margin-top: 0.22rem;
	}
	.root .node {
		background: var(--strand-orange);
	}
	.body {
		min-width: 0;
	}
	.summary {
		color: var(--text);
		font-weight: 650;
		overflow-wrap: anywhere;
	}
	.summary:hover {
		color: var(--link);
	}
	.meta {
		margin: 0.1rem 0 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-3);
		font-size: var(--step--1);
		color: var(--muted);
	}
	.who {
		color: var(--text);
	}
	.tag {
		color: var(--text);
		border: 1px solid var(--line-strong);
		border-radius: 999px;
		padding: 0 var(--space-2);
		line-height: 1.4;
	}
	.merge .tag {
		border-color: var(--strand-amber);
	}
	.root .tag {
		border-color: var(--strand-orange);
	}
	.id {
		color: var(--muted);
		font-size: var(--step--1);
		padding-top: 0.15rem;
	}
	.id:hover {
		color: var(--link);
	}
</style>
