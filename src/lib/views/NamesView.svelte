<!-- The refs or the tags of a repository, each with the changeset it names. -->
<script lang="ts">
	import RepoHeader from '#lib/components/RepoHeader.svelte';
	import Time from '#lib/components/Time.svelte';
	import { shortId } from '#lib/format.ts';
	import { href } from '#lib/paths.ts';
	import type { NamesPage } from '#lib/server/pages.ts';

	let { page, description, now }: { page: NamesPage; description: string; now: number } = $props();
	const tags = $derived(page.kind === 'tags');
	const title = $derived(tags ? 'Tags' : 'Refs');
	const self = $derived(href({ repo: page.repo, view: page.kind }));
	const revOf = (name: string) => (tags ? `tag#${name}` : `ref#${name}`);
</script>

<svelte:head>
	<title>{title} · {page.repo} · Urd forge</title>
</svelte:head>

<RepoHeader repo={page.repo} {description} tab={page.kind} />

<h2 class="visually-hidden">{title}</h2>
{#if page.after !== null}
	<p class="paging">
		{title} after <span class="mono">{page.after}</span>. <a href={self}>Back to the first ones</a>.
	</p>
{/if}
{#if page.rows.length === 0}
	<p class="muted">{tags ? 'No tag yet.' : 'No ref yet.'}</p>
{:else}
	<table class="names">
		<thead>
			<tr>
				<th scope="col">Name</th>
				<th scope="col">Changeset</th>
				<th scope="col" class="when">When</th>
				<th scope="col" class="id">Id</th>
			</tr>
		</thead>
		<tbody>
			{#each page.rows as row (row.name)}
				<tr>
					<td class="name">
						<a
							class="mono"
							href={href({ repo: page.repo, view: 'tree', rev: revOf(row.name), path: '' })}
						>
							{row.name}
						</a>
						<a
							class="history"
							href={href({ repo: page.repo, view: 'log', rev: revOf(row.name), path: '' })}
						>
							history
						</a>
					</td>
					<td class="summary">
						{#if row.changeset}
							<a href={href({ repo: page.repo, view: 'changeset', rev: row.id })}>
								{row.changeset.summary || '(no message)'}
							</a>
							<span class="muted">{row.changeset.author.name}</span>
						{:else}
							<span class="muted">Not known to the repository.</span>
						{/if}
					</td>
					<td class="when muted">
						{#if row.changeset}<Time person={row.changeset.author} {now} />{/if}
					</td>
					<td class="id">
						<a class="mono" href={href({ repo: page.repo, view: 'changeset', rev: row.id })}>
							{shortId(row.id)}
						</a>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/if}
{#if page.next !== null}
	<p class="paging">
		<a href="{self}?after={encodeURIComponent(page.next)}" rel="next">More {title.toLowerCase()}</a>
	</p>
{/if}

<style>
	.names {
		width: 100%;
		border-collapse: collapse;
		background: var(--surface);
		border: 1px solid var(--line);
	}
	th {
		text-align: left;
		font-size: var(--step--1);
		color: var(--muted);
		font-weight: 600;
		padding: var(--space-2) var(--space-3);
		border-bottom: 1px solid var(--line);
	}
	td {
		padding: var(--space-2) var(--space-3);
		border-top: 1px solid var(--line);
		vertical-align: baseline;
	}
	.name {
		white-space: nowrap;
	}
	.name a.mono {
		font-weight: 600;
		border-left: 3px solid var(--strand-amber);
		padding-left: var(--space-2);
	}
	.history {
		font-size: var(--step--1);
		margin-left: var(--space-2);
		color: var(--muted);
	}
	.summary a {
		color: var(--text);
	}
	.summary a:hover {
		color: var(--link);
	}
	.summary .muted {
		font-size: var(--step--1);
		margin-left: var(--space-2);
	}
	.when,
	.id {
		white-space: nowrap;
		font-size: var(--step--1);
	}
	.id a {
		color: var(--muted);
	}
	.paging {
		font-size: var(--step--1);
		font-weight: 650;
	}
	@media (max-width: 44rem) {
		.when,
		th.id,
		td.id {
			display: none;
		}
		.name {
			white-space: normal;
		}
	}
</style>
