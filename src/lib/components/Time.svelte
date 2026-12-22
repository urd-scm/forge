<!-- When someone acted: how long ago, with the time in their zone on hover. -->
<script lang="ts">
	import { formatTime, isoTime, relativeTime } from '#lib/format.ts';
	import type { PersonView } from '#lib/types.ts';

	let { person, now }: { person: PersonView; now: number } = $props();
	const recorded = $derived({
		seconds: BigInt(person.seconds),
		offsetMinutes: person.offsetMinutes
	});
</script>

<time datetime={isoTime(recorded)} title={formatTime(recorded)}>
	{relativeTime(person.seconds, now)}
</time>
