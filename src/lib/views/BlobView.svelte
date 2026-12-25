<!-- A file at a revision: its code highlighted, an image shown, or what it is, named. -->
<script lang="ts">
	import AtBar from '#lib/components/AtBar.svelte';
	import CodeView from '#lib/components/CodeView.svelte';
	import PathTrail from '#lib/components/PathTrail.svelte';
	import RepoHeader from '#lib/components/RepoHeader.svelte';
	import { formatBytes, plural } from '#lib/format.ts';
	import { baseName, href, parent } from '#lib/paths.ts';
	import type { BlobPage } from '#lib/server/pages.ts';

	let { page, description, now }: { page: BlobPage; description: string; now: number } = $props();
	const location = $derived({
		repo: page.repo,
		view: 'blob' as const,
		rev: page.at.rev,
		path: page.path
	});
	const file = $derived(page.file);
	const display = $derived(file.display);
	const rawLink = $derived(href({ ...location, view: 'raw' }));
	const kindName = { file: 'File', exec: 'Executable', link: 'Symbolic link', dir: 'Folder' };
</script>

<svelte:head>
	<title>{page.path} · {page.repo} · Urd forge</title>
</svelte:head>

<RepoHeader
	repo={page.repo}
	{description}
	tab="files"
	rev={page.at.rev}
	view="blob"
	path={page.path}
/>
<AtBar
	repo={page.repo}
	at={page.at}
	{now}
	permalink={href({ ...location, rev: page.at.changeset.id })}
/>
<PathTrail repo={page.repo} rev={page.at.rev} path={page.path} />

<div class="file">
	<header>
		<p class="facts">
			<span>{kindName[file.kind]}</span>
			<span>{formatBytes(file.size)}</span>
			{#if display.kind === 'code'}
				<span>{plural(display.lines.length, 'line')}</span>
				{#if display.language}<span>{display.language}</span>{/if}
				{#if !display.utf8}<span>not UTF-8: shown with replacement characters</span>{/if}
			{/if}
		</p>
		<p class="links">
			{#if display.kind !== 'restricted'}<a href={rawLink}>Raw</a>{/if}
			<a href={href({ ...location, view: 'log' })}>History</a>
		</p>
	</header>

	{#if display.kind === 'code'}
		<CodeView lines={display.lines} />
		{#if !display.finalNewline}<p class="note">No newline at the end of the file.</p>{/if}
	{:else}
		<div class="shown">
			{#if display.kind === 'image'}
				<img src={rawLink} alt={baseName(page.path)} />
			{:else if display.kind === 'binary'}
				<p>
					A binary file, not shown. <a href={rawLink}>Download its {formatBytes(file.size)}</a>.
				</p>
			{:else if display.kind === 'large'}
				<p>
					This file is {formatBytes(file.size)}: the forge shows files up to {formatBytes(
						display.limit
					)}.
					<a href={rawLink}>Its raw bytes</a>.
				</p>
			{:else if display.kind === 'restricted'}
				<p>
					This file is in the restricted region <span class="mono">{display.region}</span>: the
					forge does not read its contents. Its contents' id is
					<span class="mono">{file.content}</span>.
					{#if display.folder !== null}<a
							href={href({ ...location, view: 'tree', path: display.folder })}
						>
							The folder of the region
						</a>.{/if}
				</p>
			{:else if display.kind === 'link'}
				<p>
					A symbolic link to <span class="mono">{display.target}</span>.
					{#if parent(page.path) !== null}<a
							href={href({ ...location, view: 'tree', path: parent(page.path) ?? '' })}
						>
							The folder that holds it
						</a>.{/if}
				</p>
			{:else}
				<p>An empty file.</p>
			{/if}
		</div>
	{/if}
</div>

<style>
	.file header {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
		padding: var(--space-2) var(--space-4);
		background: var(--sunk);
		border: 1px solid var(--line);
		border-radius: var(--radius) var(--radius) 0 0;
		font-size: var(--step--1);
	}
	.facts,
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin: 0;
	}
	.facts {
		color: var(--muted);
	}
	.links a {
		font-weight: 650;
	}
	.shown {
		background: var(--surface);
		border: 1px solid var(--line);
		border-top: 0;
		border-radius: 0 0 var(--radius) var(--radius);
		padding: var(--space-5);
	}
	.shown p {
		margin: 0;
	}
	img {
		display: block;
		max-width: 100%;
		height: auto;
		image-rendering: auto;
		background: repeating-conic-gradient(var(--sunk) 0 25%, var(--surface) 0 50%) 0 0 / 16px 16px;
	}
	.note {
		font-size: var(--step--1);
		color: var(--muted);
		margin: var(--space-2) 0 0;
	}
</style>
