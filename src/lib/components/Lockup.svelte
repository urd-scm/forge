<!--
	Urd's braid and its name, drawn as the logo draws them.
-->
<script lang="ts">
	let { height = 30 }: { height?: number } = $props();
</script>

<svg
	viewBox="22 16 452 226"
	{height}
	width={(height * 452) / 226}
	role="img"
	aria-label="Urd"
	focusable="false"
>
	<g transform="translate(-22.5 0)" fill="none" stroke-width="14">
		<path
			class="orange"
			d="M 106,229 L106,217.97 A12 12 0 0 1 109.51,209.49 L132.28,186.72 M 145.72,173.28 L146.49,172.51 A12 12 0 0 0 150,164.03 L150,151.97 A12 12 0 0 0 146.49,143.49 L123.72,120.72 M 110.28,107.28 L60,57"
		/>
		<path
			class="amber"
			d="M 128,235 L128,217.97 A12 12 0 0 0 124.49,209.49 L123.72,208.72 M 110.28,195.28 L109.51,194.51 A12 12 0 0 1 106,186.03 L106,173.97 A12 12 0 0 1 109.51,165.49 L132.28,142.72 M 145.72,129.28 L146.49,128.51 A12 12 0 0 0 150,120.03 L150,107.97 A12 12 0 0 1 153.51,99.49 L196,57"
		/>
		<path
			class="teal"
			d="M 150,229 L150,195.97 A12 12 0 0 0 146.49,187.49 L123.72,164.72 M 110.28,151.28 L109.51,150.51 A12 12 0 0 1 106,142.03 L106,129.97 A12 12 0 0 1 109.51,121.49 L124.49,106.51 A12 12 0 0 0 128,98.03 L128,31"
		/>
	</g>
	<g transform="translate(-22.5 0)">
		<circle class="orange-fill" cx="60" cy="57" r="15" />
		<circle class="amber-fill" cx="196" cy="57" r="15" />
		<circle class="teal-fill" cx="128" cy="31" r="15" />
	</g>
	<g class="word" fill="none" stroke-width="16" stroke-linecap="round">
		<path d="M 238,98 V130 A32 32 0 0 0 302,130 V98" />
		<path d="M 332,98 V162 M 332,124 A26 26 0 0 1 358,98" />
		<circle cx="404.83" cy="130" r="32" />
		<path d="M 436.83,59.6 V162" />
	</g>
	<circle class="orange-fill" cx="360" cy="98" r="11" />
</svg>

<style>
	svg {
		display: block;
	}
	.orange {
		stroke: var(--strand-orange);
	}
	.amber {
		stroke: var(--strand-amber);
	}
	.teal {
		stroke: var(--strand-teal);
	}
	.orange-fill {
		fill: var(--strand-orange);
	}
	.amber-fill {
		fill: var(--strand-amber);
	}
	.teal-fill {
		fill: var(--strand-teal);
	}
	.word {
		stroke: var(--wordmark);
	}
</style>
