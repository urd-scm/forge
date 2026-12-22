<!-- A changeset: who made it, when and why, its parents, and its diff, page by page. -->
<script lang="ts">
	import DiffFile from '#lib/components/DiffFile.svelte';
	import RepoHeader from '#lib/components/RepoHeader.svelte';
	import Time from '#lib/components/Time.svelte';
	import { formatTime, plural, shortId } from '#lib/format.ts';
	import { href } from '#lib/paths.ts';
	import type { ChangesetPage } from '#lib/server/pages.ts';

	let { page, description, now }: { page: ChangesetPage; description: string; now: number } =
		$props();
	const c = $derived(page.changeset);
	const diff = $derived(page.diff);
	const self = $derived(href({ repo: page.repo, view: 'changeset', rev: c.id }));
	const body = $derived(
		c.message
			.trim()
			.slice(c.message.trim().indexOf(c.summary) + c.summary.length)
			.trim()
	);
	const nextPage = $derived(
		diff.next === null ? null : `${self}?after=${encodeURIComponent(diff.next)}`
	);
	const sameCommitter = $derived(
		c.committer.name === c.author.name &&
			c.committer.email === c.author.email &&
			c.committer.seconds === c.author.seconds
	);
	const totals = $derived(
		diff.files.reduce(
			(sum, f) => ({ added: sum.added + f.added, removed: sum.removed + f.removed }),
			{ added: 0, removed: 0 }
		)
	);
</script>

<svelte:head>
	<title>{c.summary || shortId(c.id)} · {page.repo} · Urd forge</title>
</svelte:head>

<RepoHeader repo={page.repo} {description} tab="history" rev={c.id} view="changeset" />

<article class="changeset">
	<header>
		<h2>{c.summary || '(no message)'}</h2>
		{#if body}<pre class="body">{body}</pre>{/if}
		<dl class="facts">
			<div>
				<dt>Author</dt>
				<dd>
					<span>{c.author.name}</span>
					<span class="muted">&lt;{c.author.email}&gt;</span>
					<Time person={c.author} {now} />
					<span class="muted">
						{formatTime({
							seconds: BigInt(c.author.seconds),
							offsetMinutes: c.author.offsetMinutes
						})}
					</span>
				</dd>
			</div>
			{#if !sameCommitter}
				<div>
					<dt>Committer</dt>
					<dd>
						<span>{c.committer.name}</span>
						<span class="muted">&lt;{c.committer.email}&gt;</span>
						<Time person={c.committer} {now} />
					</dd>
				</div>
			{/if}
			<div>
				<dt>Id</dt>
				<dd><span class="mono id">{c.id}</span></dd>
			</div>
			<div>
				<dt>{c.parents.length === 1 ? 'Parent' : 'Parents'}</dt>
				<dd>
					{#each c.parents as p, i (p)}
						<a class="mono" href={href({ repo: page.repo, view: 'changeset', rev: p })}>
							{shortId(p)}
						</a>{#if i === 0 && c.parents.length > 1}<span class="muted"> (first)</span>{/if}
					{:else}
						<span class="muted">None: the first changeset of its history.</span>
					{/each}
				</dd>
			</div>
			<div>
				<dt>Files</dt>
				<dd>
					{plural(c.files.added + c.files.modified + c.files.removed, 'file')} changed:
					{c.files.added} added, {c.files.modified} modified, {c.files.removed} removed.
					<a href={href({ repo: page.repo, view: 'tree', rev: c.id, path: '' })}>
						Browse the files at this changeset
					</a>
				</dd>
			</div>
		</dl>
	</header>

	<section class="diff" aria-labelledby="diff-title">
		<div class="diff-head">
			<h2 id="diff-title">
				{#if diff.from}
					Changes against {c.parents.length > 1 ? 'its first parent' : 'its parent'}
					<a class="mono" href={href({ repo: page.repo, view: 'changeset', rev: diff.from })}>
						{shortId(diff.from)}
					</a>
				{:else}
					Every file, added
				{/if}
			</h2>
			<p class="muted totals">
				{#if diff.after !== null}Files after <span class="mono">{diff.after}</span>:{/if}
				{plural(diff.files.length, 'file')} on this page,
				<span class="plus">+{totals.added}</span> <span class="minus">−{totals.removed}</span>
			</p>
		</div>
		{#if diff.after !== null}
			<p class="paging"><a href={self}>Back to the first files</a></p>
		{/if}
		{#if diff.files.length > 1}
			<nav aria-label="Files on this page">
				<ol class="toc">
					{#each diff.files as f (f.anchor)}
						<li>
							<a href="#{f.anchor}">{f.path}</a>
							<span class="muted">{f.label}</span>
							{#if f.added || f.removed}<span class="plus">+{f.added}</span><span class="minus">
									−{f.removed}
								</span>{/if}
						</li>
					{/each}
				</ol>
			</nav>
		{/if}
		{#each diff.files as file (file.anchor)}
			<DiffFile repo={page.repo} changeset={c.id} parent={diff.from} {file} {nextPage} />
		{:else}
			<p class="muted">No file differs.</p>
		{/each}
		{#if nextPage}
			<p class="paging"><a href={nextPage} rel="next">Next files</a></p>
		{/if}
		<p class="limits muted">{diff.limits}</p>
	</section>
</article>

<style>
	.changeset > header {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		padding: var(--space-4) var(--space-5);
		margin-bottom: var(--space-5);
	}
	h2 {
		font-size: var(--step-2);
		font-weight: 700;
		overflow-wrap: anywhere;
	}
	.body {
		font-family: var(--font-ui);
		font-size: var(--step-0);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		margin: var(--space-3) 0 0;
		max-width: 46rem;
	}
	.facts {
		margin: var(--space-4) 0 0;
		display: grid;
		gap: var(--space-2);
	}
	.facts div {
		display: grid;
		grid-template-columns: 6.5rem 1fr;
		gap: var(--space-3);
	}
	dt {
		color: var(--muted);
		font-size: var(--step--1);
		padding-top: 0.1rem;
	}
	dd {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-3);
		min-width: 0;
	}
	.id {
		overflow-wrap: anywhere;
		user-select: all;
	}
	.diff-head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: baseline;
		gap: var(--space-2) var(--space-4);
		margin-bottom: var(--space-3);
	}
	.diff-head h2 {
		font-size: var(--step-1);
	}
	.totals {
		margin: 0;
		font-size: var(--step--1);
	}
	.plus {
		color: var(--added-mark);
		font-family: var(--font-code);
	}
	.minus {
		color: var(--removed-mark);
		font-family: var(--font-code);
	}
	.toc {
		list-style: none;
		margin: 0 0 var(--space-4);
		padding: var(--space-2) var(--space-4);
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		font-size: var(--step--1);
		columns: 2 24rem;
		column-gap: var(--space-6);
	}
	.toc li {
		display: flex;
		gap: var(--space-2);
		padding: 0.1rem 0;
		break-inside: avoid;
	}
	.toc a {
		font-family: var(--font-code);
		line-height: 1.5rem;
		overflow-wrap: anywhere;
		flex: 1 1 auto;
		min-width: 0;
	}
	.paging {
		font-weight: 650;
		font-size: var(--step--1);
	}
	.limits {
		font-size: var(--step--1);
		margin-top: var(--space-5);
	}
	@media (max-width: 40rem) {
		.facts div {
			grid-template-columns: 1fr;
			gap: 0;
		}
	}
</style>
