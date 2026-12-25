<!-- The entries of a directory: folders first, each with what it holds. -->
<script lang="ts">
	import { formatBytes, plural } from '#lib/format.ts';
	import { href, joinPath, parent } from '#lib/paths.ts';
	import type { EntryView } from '#lib/types.ts';
	import Icon from './Icon.svelte';

	let {
		repo,
		rev,
		path,
		entries
	}: { repo: string; rev: string; path: string; entries: EntryView[] } = $props();

	const up = $derived(parent(path));

	function contents(entry: EntryView): string {
		if (entry.kind !== 'dir')
			return entry.kind === 'link' ? 'symbolic link' : entry.kind === 'exec' ? 'executable' : '';
		const parts = [plural(entry.files, 'file')];
		if (entry.dirs > 0) parts.push(plural(entry.dirs, 'folder'));
		return parts.join(', ');
	}
</script>

<table class="listing">
	<caption class="visually-hidden">The entries of {path === '' ? 'the root' : path}</caption>
	<thead class="visually-hidden">
		<tr><th scope="col">Name</th><th scope="col">Contents</th><th scope="col">Size</th></tr>
	</thead>
	<tbody>
		{#if up !== null}
			<tr>
				<td class="name" colspan="3">
					<a href={href({ repo, view: 'tree', rev, path: up })}>
						<Icon kind="dir" /><span>..</span><span class="visually-hidden">(parent folder)</span>
					</a>
				</td>
			</tr>
		{/if}
		{#each entries as entry (entry.name)}
			{const target = $derived(joinPath(path, entry.name))}
			<tr>
				<td class="name">
					<a href={href({ repo, view: entry.kind === 'dir' ? 'tree' : 'blob', rev, path: target })}>
						<Icon kind={entry.kind} /><span>{entry.name}</span>
					</a>
					{#if entry.restricted !== null}
						<span class="muted">restricted region {entry.restricted}</span>
					{/if}
				</td>
				<td class="contents">{contents(entry)}</td>
				<td class="size">{formatBytes(entry.size)}</td>
			</tr>
		{:else}
			<tr><td colspan="3" class="contents">This folder is empty.</td></tr>
		{/each}
	</tbody>
</table>

<style>
	.listing {
		width: 100%;
		border-collapse: collapse;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
	}
	td {
		padding: 0.42rem var(--space-3);
		border-top: 1px solid var(--line);
		vertical-align: middle;
	}
	tr:first-child td {
		border-top: 0;
	}
	.name a {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.name a:hover span {
		color: var(--link);
		text-decoration: underline;
	}
	.contents,
	.size {
		color: var(--muted);
		font-size: var(--step--1);
		white-space: nowrap;
	}
	.size {
		text-align: right;
		width: 1%;
	}
	@media (max-width: 40rem) {
		.contents {
			display: none;
		}
	}
</style>
