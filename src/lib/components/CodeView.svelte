<!--
	A file's lines, numbered: each number is a link to its line (#L12), which the page
	marks when it is the target. The rows are styled from the wrapper, so that thousands of
	lines carry no more markup than they need.
-->
<script lang="ts">
	let { lines }: { lines: string[] } = $props();
</script>

<!-- The lines come from the server's highlighter: every character of the code is escaped
	there, and the only markup is a span with classes. -->
<!-- eslint-disable svelte/no-at-html-tags -->
<div class="code">
	<table>
		<tbody>
			{#each lines as line, i (i)}
				<!-- prettier-ignore -->
				<tr id="L{i + 1}"><td class="n"><a href="#L{i + 1}">{i + 1}</a></td><td class="l">{@html line}</td></tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.code {
		overflow-x: auto;
		background: var(--surface);
		border: 1px solid var(--line);
		border-top: 0;
		border-radius: 0 0 var(--radius) var(--radius);
		font-family: var(--font-code);
		font-size: 0.8125rem;
		line-height: 1.6;
		font-variant-ligatures: none;
		tab-size: 4;
	}
	.code :global(table) {
		border-collapse: collapse;
		min-width: 100%;
	}
	.code :global(td) {
		padding: 0;
		vertical-align: top;
	}
	.code :global(.n) {
		position: sticky;
		left: 0;
		background: var(--surface);
		text-align: right;
		user-select: none;
		width: 1%;
		border-right: 1px solid var(--line);
	}
	.code :global(.n a) {
		display: block;
		padding: 0 var(--space-3) 0 var(--space-4);
		color: var(--muted);
	}
	.code :global(.n a:hover) {
		color: var(--link);
	}
	.code :global(.l) {
		white-space: pre;
		padding: 0 var(--space-4);
	}
	.code :global(tr:first-child td) {
		padding-top: var(--space-2);
	}
	.code :global(tr:last-child td) {
		padding-bottom: var(--space-2);
	}
	.code :global(tr:target),
	.code :global(tr:target .n) {
		background: var(--target-bg);
	}
	.code :global(tr:target .n) {
		box-shadow: inset -3px 0 0 var(--strand-amber);
	}
</style>
