<!-- A repository's home: its root and README, beside its latest changes, refs and tags. -->
<script lang="ts">
	import AtBar from '#lib/components/AtBar.svelte';
	import Listing from '#lib/components/Listing.svelte';
	import Rail from '#lib/components/Rail.svelte';
	import Readme from '#lib/components/Readme.svelte';
	import RepoHeader from '#lib/components/RepoHeader.svelte';
	import { shortId } from '#lib/format.ts';
	import { href } from '#lib/paths.ts';
	import type { HomePage } from '#lib/server/pages.ts';

	let { page, description, now }: { page: HomePage; description: string; now: number } = $props();
</script>

<svelte:head>
	<title>{page.repo} · Urd forge</title>
</svelte:head>

{#if page.empty}
	<RepoHeader repo={page.repo} {description} tab="files" />
	<div class="empty">
		<h2>No history yet</h2>
		<p>
			This repository holds no changeset and no ref. Its files will show here once one is published
			to it.
		</p>
	</div>
{:else}
	<RepoHeader repo={page.repo} {description} tab="files" rev={page.at.rev} view="tree" />
	<AtBar
		repo={page.repo}
		at={page.at}
		{now}
		permalink={href({ repo: page.repo, view: 'tree', rev: page.at.changeset.id, path: '' })}
	/>
	<div class="columns">
		<div class="files">
			<Listing repo={page.repo} rev={page.at.rev} path="" entries={page.entries} />
			{#if page.more}
				<p class="more">
					<a
						href="{href({
							repo: page.repo,
							view: 'tree',
							rev: page.at.rev,
							path: ''
						})}?after={encodeURIComponent(page.entries[page.entries.length - 1]?.name ?? '')}"
					>
						More entries
					</a>
				</p>
			{/if}
			{#if page.readme}
				<Readme
					readme={page.readme}
					link={href({ repo: page.repo, view: 'blob', rev: page.at.rev, path: page.readme.path })}
				/>
			{/if}
		</div>
		<aside>
			<section aria-labelledby="latest">
				<h2 id="latest">Latest changes on <span class="mono">{page.at.rev}</span></h2>
				<Rail
					repo={page.repo}
					changesets={page.history}
					{now}
					compact
					continues={page.historyMore}
				/>
				<p class="all">
					<a href={href({ repo: page.repo, view: 'log', rev: page.at.rev, path: '' })}>
						All history
					</a>
				</p>
			</section>
			<section aria-labelledby="refs">
				<h2 id="refs">Refs</h2>
				<ul class="names">
					{#each page.refs as ref (ref.name)}
						<li>
							<a
								class="mono"
								href={href({ repo: page.repo, view: 'tree', rev: ref.rev, path: '' })}
							>
								{ref.name}
							</a>
							<a class="id mono" href={href({ repo: page.repo, view: 'changeset', rev: ref.id })}>
								{shortId(ref.id)}
							</a>
						</li>
					{/each}
				</ul>
				{#if page.refsMore}<p class="all">
						<a href={href({ repo: page.repo, view: 'refs' })}>All refs</a>
					</p>{/if}
			</section>
			{#if page.tags.length > 0}
				<section aria-labelledby="tags">
					<h2 id="tags">Tags</h2>
					<ul class="names">
						{#each page.tags as tag (tag.name)}
							<li>
								<a
									class="mono"
									href={href({
										repo: page.repo,
										view: 'tree',
										rev: tag.rev,
										path: ''
									})}
								>
									{tag.name}
								</a>
								<a class="id mono" href={href({ repo: page.repo, view: 'changeset', rev: tag.id })}>
									{shortId(tag.id)}
								</a>
							</li>
						{/each}
					</ul>
					{#if page.tagsMore}<p class="all">
							<a href={href({ repo: page.repo, view: 'tags' })}>All tags</a>
						</p>{/if}
				</section>
			{/if}
		</aside>
	</div>
{/if}

<style>
	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 21rem;
		gap: var(--space-6);
		align-items: start;
	}
	aside section + section {
		margin-top: var(--space-5);
	}
	h2 {
		font-size: var(--step-0);
		font-weight: 700;
		margin-bottom: var(--space-2);
	}
	h2 .mono {
		font-weight: 500;
	}
	.names {
		list-style: none;
		margin: 0;
		padding: 0;
		font-size: var(--step--1);
	}
	.names li {
		display: flex;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-1) 0;
		border-bottom: 1px solid var(--line);
	}
	.names li > a:first-child {
		overflow-wrap: anywhere;
	}
	.id {
		color: var(--muted);
	}
	.all,
	.more {
		margin: var(--space-2) 0 0;
		font-size: var(--step--1);
	}
	.empty {
		padding: var(--space-6) 0;
		max-width: 40rem;
	}
	.empty h2 {
		font-size: var(--step-2);
	}
	.empty p {
		color: var(--muted);
	}
	@media (max-width: 60rem) {
		.columns {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
