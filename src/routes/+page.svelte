<script lang="ts">
	import { shortId } from '#lib/format.ts';
	import { href, splitPath } from '#lib/paths.ts';
	import Time from '#lib/components/Time.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const now = Date.now() / 1000;
</script>

<svelte:head>
	<title>Repositories · Urd forge</title>
	<meta name="description" content="Repositories served by Urd: files, history and changesets." />
</svelte:head>

<h1>Repositories</h1>

<!-- Each repository is an item that can, later, hold the products found inside it. -->
<ul class="repos">
	{#each data.repositories as repo (repo.name)}
		{const names = $derived(splitPath(repo.name))}
		<li>
			<div class="what">
				<h2>
					<a href={href({ repo: repo.name, view: 'home' })}>
						{#each names as name, i (i)}{#if i > 0}<span class="sep">/</span>{/if}{name}{/each}
					</a>
				</h2>
				{#if repo.description}<p class="description">{repo.description}</p>{/if}
			</div>
			<div class="latest">
				{#if repo.problem}
					<p class="problem">{repo.problem}</p>
				{:else if repo.changeset}
					<a
						class="summary"
						href={href({ repo: repo.name, view: 'changeset', rev: repo.changeset.id })}
					>
						{repo.changeset.summary || '(no message)'}
					</a>
					<p class="meta">
						<span class="rev mono">{repo.rev}</span>
						<span>{repo.changeset.author.name}</span>
						<Time person={repo.changeset.author} {now} />
						<span class="mono">{shortId(repo.changeset.id)}</span>
					</p>
				{:else}
					<p class="meta">No history yet.</p>
				{/if}
			</div>
		</li>
	{/each}
</ul>

<style>
	h1 {
		font-size: var(--step-3);
		font-weight: 750;
		margin-bottom: var(--space-5);
	}
	.repos {
		list-style: none;
		margin: 0;
		padding: 0;
		border-top: 1px solid var(--line);
	}
	li {
		display: grid;
		grid-template-columns: minmax(12rem, 1fr) minmax(0, 1.4fr);
		gap: var(--space-3) var(--space-6);
		padding: var(--space-5) 0;
		border-bottom: 1px solid var(--line);
	}
	h2 {
		font-size: var(--step-2);
		font-weight: 750;
		letter-spacing: -0.01em;
	}
	h2 a {
		color: var(--text);
	}
	h2 a:hover {
		color: var(--link);
	}
	.sep {
		color: var(--muted);
		font-weight: 400;
		padding: 0 0.12em;
	}
	.description {
		margin: var(--space-1) 0 0;
		color: var(--muted);
	}
	.latest {
		border-left: 2px solid var(--strand-teal);
		padding-left: var(--space-4);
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
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-3);
		margin: var(--space-1) 0 0;
		font-size: var(--step--1);
		color: var(--muted);
	}
	.rev {
		color: var(--text);
	}
	.problem {
		margin: 0;
		color: var(--removed-mark);
	}
	@media (max-width: 44rem) {
		li {
			grid-template-columns: 1fr;
		}
	}
</style>
