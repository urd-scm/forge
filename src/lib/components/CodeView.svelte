<!--
	A file's lines, numbered: each number is a link to its line (#L12), which the page
	marks when it is the target.

	Lines are blocks, not table rows, in chunks of a hundred that the browser lays out and
	paints only when they come near the screen (`content-visibility: auto`): a file of
	thousands of lines costs little more to open than one of a hundred. Finding text in the
	page and following a line's link still reach every line.
-->
<script lang="ts">
	let { lines }: { lines: string[] } = $props();

	const CHUNK = 100;
	const chunks = $derived(
		Array.from({ length: Math.ceil(lines.length / CHUNK) }, (_, c) => c * CHUNK)
	);
	// The width of the numbers' column, in digits.
	const digits = $derived(Math.min(Math.max(String(lines.length).length, 4), 7));
</script>

<!-- The lines come from the server's highlighter: every character of the code is escaped
	there, and the only markup is a span with classes. -->
<!-- eslint-disable svelte/no-at-html-tags -->
<div class="code digits-{digits}">
	<div class="lines">
		{#each chunks as start (start)}
			<div class="chunk">
				{#each lines.slice(start, start + CHUNK) as line, i (i)}
					{const n = $derived(start + i + 1)}
					<!-- prettier-ignore -->
					<div class="row" id="L{n}"><a class="n" href="#L{n}">{n}</a><span class="l">{@html line}</span></div>
				{/each}
			</div>
		{/each}
	</div>
</div>

<style>
	.code {
		--row: 1.5rem;
		--digits: 4ch;
		overflow-x: auto;
		background: var(--surface);
		border: 1px solid var(--line);
		border-top: 0;
		border-radius: 0 0 var(--radius) var(--radius);
		font-family: var(--font-code);
		font-size: 0.8125rem;
		line-height: var(--row);
		font-variant-ligatures: none;
		tab-size: 4;
	}
	.digits-5 {
		--digits: 5ch;
	}
	.digits-6 {
		--digits: 6ch;
	}
	.digits-7 {
		--digits: 7ch;
	}
	.lines {
		width: max-content;
		min-width: 100%;
		padding: var(--space-2) 0;
	}
	.chunk {
		content-visibility: auto;
		contain-intrinsic-size: auto calc(100 * var(--row));
	}
	/* The last chunk, shorter than the others, is laid out as it is. */
	.chunk:last-child {
		content-visibility: visible;
	}
	.row {
		display: flex;
		min-height: var(--row);
	}
	.n {
		flex: none;
		box-sizing: content-box;
		width: var(--digits);
		padding: 0 var(--space-3) 0 var(--space-4);
		text-align: right;
		color: var(--muted);
		user-select: none;
		border-right: 1px solid var(--line);
		text-decoration: none;
	}
	.n:hover {
		color: var(--link);
	}
	.l {
		white-space: pre;
		padding: 0 var(--space-4);
	}
	.row:target {
		background: var(--target-bg);
	}
	.row:target .n {
		box-shadow: inset -3px 0 0 var(--strand-amber);
	}
</style>
