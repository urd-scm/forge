<!--
	The top of a repository's pages: its name, what it is, its views, and the revision
	picker, which takes a ref, a tag, the start of an id or git#id.
-->
<script lang="ts">
	import { href, splitPath } from '#lib/paths.ts';

	type Tab = 'files' | 'history' | 'refs' | 'tags' | null;

	let {
		repo,
		description = '',
		tab,
		rev = null,
		view = 'tree',
		path = ''
	}: {
		repo: string;
		description?: string;
		tab: Tab;
		/** The revision of the page, as its URL gives it; null where none applies. */
		rev?: string | null;
		/** The view the picker sends to. */
		view?: 'tree' | 'blob' | 'log' | 'changeset';
		path?: string;
	} = $props();

	const names = $derived(splitPath(repo));
	const tabs = $derived([
		{
			id: 'files',
			label: 'Files',
			to: rev === null ? href({ repo, view: 'home' }) : href({ repo, view: 'tree', rev, path: '' })
		},
		{
			id: 'history',
			label: 'History',
			to: href({ repo, view: 'log', rev: rev ?? 'main', path: '' })
		},
		{ id: 'refs', label: 'Refs', to: href({ repo, view: 'refs' }) },
		{ id: 'tags', label: 'Tags', to: href({ repo, view: 'tags' }) }
	]);
</script>

<div class="head">
	<div class="title">
		<h1>
			<a href={href({ repo, view: 'home' })}>
				{#each names as name, i (i)}{#if i > 0}<span class="sep">/</span>{/if}{name}{/each}
			</a>
		</h1>
		{#if description}<p class="description">{description}</p>{/if}
	</div>
	<form class="picker" method="GET" action={href({ repo, view: 'go' })} role="search">
		<label for="rev">Revision</label>
		<input
			id="rev"
			name="rev"
			value={rev ?? ''}
			placeholder="main, v1.0, 3f2a91, git#1a2b"
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
			required
		/>
		<input type="hidden" name="view" value={view} />
		{#if path !== ''}<input type="hidden" name="path" value={path} />{/if}
		<button type="submit">Go</button>
	</form>
</div>

<nav class="tabs" aria-label="Views of {repo}">
	{#each tabs as t (t.id)}
		<a href={t.to} aria-current={tab === t.id ? 'page' : undefined}>{t.label}</a>
	{/each}
</nav>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-4);
	}
	h1 {
		font-size: var(--step-3);
		font-weight: 750;
		letter-spacing: -0.01em;
	}
	h1 a {
		color: var(--text);
	}
	.sep {
		color: var(--muted);
		font-weight: 400;
		padding: 0 0.15em;
	}
	.description {
		margin: var(--space-1) 0 0;
		color: var(--muted);
	}
	.picker {
		display: flex;
		align-items: stretch;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius);
		background: var(--surface);
		overflow: hidden;
		min-width: min(100%, 22rem);
	}
	.picker:focus-within {
		outline: 2px solid var(--focus);
		outline-offset: 1px;
	}
	.picker label {
		display: flex;
		align-items: center;
		padding: 0 var(--space-3);
		font-size: var(--step--1);
		color: var(--muted);
		border-right: 1px solid var(--line);
		background: var(--sunk);
	}
	.picker input {
		flex: 1;
		min-width: 0;
		font: inherit;
		font-family: var(--font-code);
		font-size: var(--step--1);
		color: var(--text);
		background: none;
		border: 0;
		padding: var(--space-2) var(--space-3);
	}
	.picker input:focus {
		outline: none;
	}
	.picker button {
		font: inherit;
		font-weight: 700;
		color: var(--text);
		background: var(--sunk);
		border: 0;
		border-left: 1px solid var(--line);
		padding: 0 var(--space-4);
		cursor: pointer;
	}
	.picker button:hover {
		color: var(--link);
	}
	.tabs {
		display: flex;
		gap: var(--space-5);
		margin: var(--space-4) 0 var(--space-5);
		border-bottom: 1px solid var(--line);
		overflow-x: auto;
	}
	.tabs a {
		color: var(--muted);
		padding: var(--space-2) 0;
		border-bottom: 3px solid transparent;
		margin-bottom: -1px;
		font-weight: 650;
		white-space: nowrap;
	}
	.tabs a:hover {
		color: var(--text);
		text-decoration: none;
	}
	.tabs a[aria-current='page'] {
		color: var(--text);
		border-bottom-color: var(--strand-teal);
	}
</style>
