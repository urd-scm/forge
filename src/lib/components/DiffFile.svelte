<!--
	One file of a diff: what became of it, its hunks with both sides' line numbers, or why
	they are left out.
-->
<script lang="ts">
	import { formatBytes } from '#lib/format.ts';
	import { href } from '#lib/paths.ts';
	import type { FileDiffView } from '#lib/types.ts';

	let {
		repo,
		changeset,
		parent,
		file,
		nextPage
	}: {
		repo: string;
		/** The changeset compared to, in hex. */
		changeset: string;
		/** The changeset compared from, in hex; null for none. */
		parent: string | null;
		file: FileDiffView;
		/** The URL of the page that shows this file's hunks, if this one leaves them out. */
		nextPage: string | null;
	} = $props();

	const kindName = { file: 'file', exec: 'executable', link: 'symbolic link', dir: 'folder' };

	/** The kind and size of each side of a file, as an omission names them. */
	function sides(file: FileDiffView): string {
		const named: string[] = [];
		if (file.before) {
			named.push(`${kindName[file.before.kind]}, ${formatBytes(file.before.size)} before`);
		}
		if (file.after) {
			named.push(`${kindName[file.after.kind]}, ${formatBytes(file.after.size)} after`);
		}
		return named.join('; ');
	}
</script>

<section class="file {file.change}" id={file.anchor} aria-labelledby="{file.anchor}-path">
	<header>
		<h3 id="{file.anchor}-path" class="path">
			{#if file.fromPath && file.fromPath !== file.path}
				<span class="from">{file.fromPath}</span><span class="arrow" aria-label="to"> → </span>
			{/if}
			{#if file.after}
				<a href={href({ repo, view: 'blob', rev: changeset, path: file.path })}>{file.path}</a>
			{:else if parent}
				<a href={href({ repo, view: 'blob', rev: parent, path: file.path })}>{file.path}</a>
			{:else}
				{file.path}
			{/if}
		</h3>
		<span class="label">{file.label}</span>
		{#if file.added || file.removed}
			<span class="counts">
				<span class="plus">+{file.added}</span>
				<span class="minus">−{file.removed}</span>
			</span>
		{/if}
	</header>

	{#if file.omitted}
		<p class="omitted">
			{file.omitted}
			{sides(file)}.
			{#if file.onNextPage && nextPage}<a href={nextPage}>
					Show its changes on the next page
				</a>.{/if}
		</p>
	{:else if file.hunks.length === 0}
		<p class="omitted">
			{#if file.change === 'mode'}The contents are the same; only the kind changed.{:else if file.after && file.after.size === 0}An
				empty file.{:else}No line differs.{/if}
		</p>
	{:else}
		<div class="hunks">
			<table>
				<colgroup><col class="cn" /><col class="cn" /><col class="cs" /><col /></colgroup>
				<thead class="visually-hidden">
					<tr>
						<th scope="col">Line before</th>
						<th scope="col">Line after</th>
						<th scope="col">Change</th>
						<th scope="col">Text</th>
					</tr>
				</thead>
				{#each file.hunks as hunk, h (h)}
					<tbody>
						<tr class="h"><td colspan="4">{hunk.header}</td></tr>
						{#each hunk.lines as line, i (i)}
							<!-- prettier-ignore -->
							<tr class={line.kind === 'added' ? 'a' : line.kind === 'removed' ? 'r' : 'u'}><td class="n">{line.before ?? ''}</td><td class="n">{line.after ?? ''}</td><td class="s">{line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ''}</td><td class="t">{line.text}{#if line.notUtf8}<i> (not UTF-8)</i>{/if}{#if line.noNewline}<i> (no newline at the end)</i>{/if}</td></tr>
						{/each}
					</tbody>
				{/each}
			</table>
		</div>
	{/if}
</section>

<style>
	.file {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		margin-bottom: var(--space-4);
		overflow: hidden;
		scroll-margin-top: var(--space-4);
		/* Laid out and painted only near the screen: a changeset of many files opens fast. */
		content-visibility: auto;
		contain-intrinsic-size: auto 16rem;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-2) var(--space-3);
		padding: var(--space-2) var(--space-4);
		background: var(--sunk);
		border-bottom: 1px solid var(--line);
	}
	.path {
		font-family: var(--font-code);
		font-size: var(--step--1);
		font-weight: 600;
		overflow-wrap: anywhere;
		flex: 1 1 auto;
		min-width: 0;
	}
	.path a {
		color: var(--text);
	}
	.from {
		color: var(--muted);
	}
	.arrow {
		color: var(--muted);
	}
	.label {
		font-size: var(--step--1);
		color: var(--muted);
	}
	.added .label {
		color: var(--added-mark);
	}
	.removed .label {
		color: var(--removed-mark);
	}
	.counts {
		font-family: var(--font-code);
		font-size: var(--step--1);
		display: flex;
		gap: var(--space-2);
	}
	.plus {
		color: var(--added-mark);
	}
	.minus {
		color: var(--removed-mark);
	}
	.omitted {
		margin: 0;
		padding: var(--space-3) var(--space-4);
		color: var(--muted);
		font-size: var(--step--1);
	}
	.hunks {
		overflow-x: auto;
		font-family: var(--font-code);
		font-size: 0.8125rem;
		line-height: 1.6;
		font-variant-ligatures: none;
		tab-size: 4;
	}
	.hunks :global(table) {
		border-collapse: collapse;
		min-width: 100%;
	}
	.hunks :global(col.cn) {
		width: 3.5rem;
	}
	.hunks :global(col.cs) {
		width: 1.25rem;
	}
	.hunks :global(td) {
		padding: 0;
		vertical-align: top;
	}
	.hunks :global(.h td) {
		background: var(--hunk-bg);
		color: var(--muted);
		padding: 0.1rem var(--space-4);
	}
	.hunks :global(.n) {
		text-align: right;
		padding: 0 var(--space-2);
		color: var(--muted);
		user-select: none;
		min-width: 3.5rem;
	}
	.hunks :global(.s) {
		text-align: center;
		user-select: none;
		font-weight: 700;
	}
	.hunks :global(.t) {
		white-space: pre;
		padding-right: var(--space-4);
	}
	.hunks :global(.t i) {
		color: var(--muted);
	}
	.hunks :global(tr.a) {
		background: var(--added-bg);
	}
	.hunks :global(tr.a .s),
	.hunks :global(tr.a .n) {
		color: var(--added-mark);
	}
	.hunks :global(tr.r) {
		background: var(--removed-bg);
	}
	.hunks :global(tr.r .s),
	.hunks :global(tr.r .n) {
		color: var(--removed-mark);
	}
</style>
