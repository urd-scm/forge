<!-- What an entry is, at a glance: a folder, a file, an executable, a link. -->
<script lang="ts">
	import type { EntryKind } from '#lib/types.ts';

	let { kind }: { kind: EntryKind } = $props();
</script>

<svg class={kind} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
	{#if kind === 'dir'}
		<path d="M 1.5 3.5h4.2l1.5 1.6h7.3v7.9h-13z" />
	{:else if kind === 'link'}
		<path d="M 3 2.5h6.5l3.5 3.5v7.5H3z" />
		<path d="M 6 11.5l4-4M 7 7.5h3v3" />
	{:else if kind === 'exec'}
		<path d="M 3 2.5h6.5l3.5 3.5v7.5H3z" />
		<path d="M 6 7.5l2.2 1.8L6 11" />
	{:else}
		<path d="M 3 2.5h6.5l3.5 3.5v7.5H3z" />
		<path d="M 5.5 9h5M 5.5 11h3.5" />
	{/if}
</svg>

<style>
	svg {
		flex: none;
		fill: none;
		stroke: var(--muted);
		stroke-width: 1.2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.dir {
		fill: var(--strand-amber);
		stroke: var(--strand-amber);
	}
</style>
