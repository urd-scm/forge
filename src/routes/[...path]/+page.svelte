<script lang="ts">
	import BlobView from '#lib/views/BlobView.svelte';
	import ChangesetPageView from '#lib/views/ChangesetPageView.svelte';
	import HomeView from '#lib/views/HomeView.svelte';
	import LogView from '#lib/views/LogView.svelte';
	import NamesView from '#lib/views/NamesView.svelte';
	import TreeView from '#lib/views/TreeView.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

{#if data.page.kind === 'home'}
	<HomeView page={data.page} description={data.description} now={data.now} />
{:else if data.page.kind === 'tree'}
	<TreeView page={data.page} description={data.description} now={data.now} />
{:else if data.page.kind === 'blob'}
	<BlobView page={data.page} description={data.description} now={data.now} />
{:else if data.page.kind === 'log'}
	<LogView page={data.page} description={data.description} now={data.now} />
{:else if data.page.kind === 'changeset'}
	<ChangesetPageView page={data.page} description={data.description} now={data.now} />
{:else}
	<NamesView page={data.page} description={data.description} now={data.now} />
{/if}
