<script lang="ts">
	import { page } from '$app/state';
</script>

<svelte:head>
	<title>{page.status} · Urd forge</title>
</svelte:head>

<section class="error">
	<p class="status">{page.status}</p>
	<h1>{page.error?.message ?? 'Something went wrong.'}</h1>
	{#if page.error?.hint}<p class="hint">{page.error.hint}</p>{/if}
	{#if page.error?.choices?.length}
		<p>Choose one:</p>
		<ul class="choices">
			{#each page.error.choices as choice (choice.href)}
				<li><a class="mono" href={choice.href}>{choice.label}</a></li>
			{/each}
		</ul>
	{/if}
	<p><a href="/">All repositories</a></p>
</section>

<style>
	.error {
		max-width: 44rem;
		padding: var(--space-6) 0;
	}
	.status {
		font-family: var(--font-code);
		color: var(--strand-orange);
		font-size: var(--step-1);
		margin: 0 0 var(--space-2);
	}
	h1 {
		font-size: var(--step-2);
		overflow-wrap: anywhere;
	}
	.hint {
		color: var(--muted);
	}
	.choices {
		padding-left: var(--space-5);
	}
</style>
