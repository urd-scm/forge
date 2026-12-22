import { describe, expect, it } from 'vitest';
import {
	formatBytes,
	formatCount,
	formatTime,
	isFullId,
	plural,
	relativeTime,
	shortId,
	summary
} from './format';

describe('sizes', () => {
	it('writes bytes in binary units, with one decimal under ten', () => {
		expect(formatBytes(0)).toBe('0 B');
		expect(formatBytes(1)).toBe('1 B');
		expect(formatBytes(1023)).toBe('1,023 B');
		expect(formatBytes(1024)).toBe('1.0 KiB');
		expect(formatBytes(1536)).toBe('1.5 KiB');
		expect(formatBytes(10 * 1024)).toBe('10 KiB');
		expect(formatBytes(1024 * 1024 - 1)).toBe('1,024 KiB');
		expect(formatBytes(1024 * 1024)).toBe('1.0 MiB');
		expect(formatBytes(16n * 1024n * 1024n)).toBe('16 MiB');
		expect(formatBytes(5n * 1024n ** 3n)).toBe('5.0 GiB');
		expect(formatBytes(3n * 1024n ** 4n)).toBe('3.0 TiB');
	});

	it('writes counts with separators', () => {
		expect(formatCount(0)).toBe('0');
		expect(formatCount(1234567n)).toBe('1,234,567');
		expect(plural(1, 'file')).toBe('1 file');
		expect(plural(2n, 'file')).toBe('2 files');
		expect(plural(0, 'directory', 'directories')).toBe('0 directories');
		expect(plural(1000, 'line')).toBe('1,000 lines');
	});
});

describe('ids', () => {
	const hex = 'c63ca11457855e659f14500dba5e978d6d9e4adb93a41ce6cdf2f3366f9f640a';
	it('shortens an id to twelve digits', () => {
		expect(shortId(hex)).toBe('c63ca1145785');
	});
	it('knows a whole id', () => {
		expect(isFullId(hex)).toBe(true);
		expect(isFullId(hex.slice(1))).toBe(false);
		expect(isFullId(hex.toUpperCase())).toBe(false);
		expect(isFullId('main')).toBe(false);
	});
});

describe('times', () => {
	const now = Date.UTC(2026, 11, 22, 12, 0, 0) / 1000;
	it('says how long ago', () => {
		expect(relativeTime(now, now)).toBe('just now');
		expect(relativeTime(now - 30, now)).toBe('just now');
		expect(relativeTime(now - 90, now)).toBe('1 minute ago');
		expect(relativeTime(now - 3600 * 5, now)).toBe('5 hours ago');
		expect(relativeTime(now - 86400, now)).toBe('yesterday');
		expect(relativeTime(now - 86400 * 3, now)).toBe('3 days ago');
		expect(relativeTime(now - 86400 * 40, now)).toBe('last month');
		expect(relativeTime(now - 86400 * 400, now)).toBe('last year');
		expect(relativeTime(now + 3600, now)).toBe('in 1 hour');
	});

	it('writes a time in the zone it was recorded in', () => {
		// 2026-12-22 12:00 UTC, recorded at +01:00 and at -05:30.
		expect(formatTime({ seconds: BigInt(now), offsetMinutes: 60 })).toBe('2026-12-22 13:00 +01:00');
		expect(formatTime({ seconds: BigInt(now), offsetMinutes: -330 })).toBe(
			'2026-12-22 06:30 -05:30'
		);
		expect(formatTime({ seconds: 0n, offsetMinutes: 0 })).toBe('1970-01-01 00:00 +00:00');
	});
});

describe('messages', () => {
	it('gives the first line of a message as its summary', () => {
		expect(summary('Fix the thing\n\nBecause.')).toBe('Fix the thing');
		expect(summary('\n\n  Leading blank lines\nmore')).toBe('Leading blank lines');
		expect(summary('')).toBe('');
		expect(summary('one\r\ntwo')).toBe('one');
	});
});
