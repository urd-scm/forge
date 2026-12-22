/**
 * How the forge writes numbers, sizes, ids and times: one way everywhere.
 */

const counts = new Intl.NumberFormat('en');

/** A count, with separators: `1,234`. */
export function formatCount(n: number | bigint): string {
	return counts.format(n);
}

/** A count and its noun: `1 file`, `2 files`. */
export function plural(n: number | bigint, one: string, many = `${one}s`): string {
	return `${formatCount(n)} ${n === 1 || n === 1n ? one : many}`;
}

const UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];

/** A size in binary units, with one decimal under ten: `9.8 KiB`, `120 KiB`. */
export function formatBytes(bytes: number | bigint): string {
	let value = Number(bytes);
	let unit = 0;
	while (value >= 1024 && unit < UNITS.length - 1) {
		value /= 1024;
		unit++;
	}
	if (unit === 0) return `${formatCount(value)} B`;
	const text = value < 10 ? value.toFixed(1) : formatCount(Math.round(value));
	return `${text} ${UNITS[unit]}`;
}

/** The digits of an id shown where the whole id would be too long. */
export const SHORT_ID = 12;

/** An id shortened for display. */
export function shortId(hex: string): string {
	return hex.slice(0, SHORT_ID);
}

/** Whether a text is the whole id of a changeset: 64 lowercase hex digits. */
export function isFullId(text: string): boolean {
	return /^[0-9a-f]{64}$/.test(text);
}

/** The first line of a message that holds text. */
export function summary(message: string): string {
	for (const line of message.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (trimmed !== '') return trimmed;
	}
	return '';
}

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
	['year', 365 * 86400],
	['month', 30 * 86400],
	['week', 7 * 86400],
	['day', 86400],
	['hour', 3600],
	['minute', 60]
];

/** How long before or after `now` a time is, in seconds since the epoch: `3 days ago`. */
export function relativeTime(seconds: number, now: number): string {
	const delta = seconds - now;
	if (Math.abs(delta) < 60) return 'just now';
	for (const [unit, length] of STEPS) {
		if (Math.abs(delta) >= length) {
			return relative.format(Math.trunc(delta / length), unit);
		}
	}
	return 'just now';
}

/** A time as Urd records it: seconds since the epoch, and the offset of its zone. */
export interface RecordedTime {
	seconds: bigint;
	offsetMinutes: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** A time in the zone it was recorded in: `2026-12-22 13:00 +01:00`. */
export function formatTime(time: RecordedTime): string {
	const local = new Date((Number(time.seconds) + time.offsetMinutes * 60) * 1000);
	const offset = Math.abs(time.offsetMinutes);
	const sign = time.offsetMinutes < 0 ? '-' : '+';
	return (
		`${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())} ` +
		`${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())} ` +
		`${sign}${pad(Math.floor(offset / 60))}:${pad(offset % 60)}`
	);
}

/** A time as an ISO 8601 text with its offset, for `<time datetime>`. */
export function isoTime(time: RecordedTime): string {
	return formatTime(time).replace(' ', 'T').replace(' ', '');
}
