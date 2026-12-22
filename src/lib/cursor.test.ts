import { describe, expect, it } from 'vitest';
import { decodeRange, encodeRange, MAX_SIDE } from './cursor';

const a = 'a'.repeat(64);
const b = 'b'.repeat(63) + '0';
const c = '0123456789abcdef'.repeat(4);

describe('the cursor of a page of history', () => {
	it('round-trips a range', () => {
		for (const range of [
			{ include: [a], exclude: [] },
			{ include: [a, b], exclude: [c] },
			{ include: [c], exclude: [a, b] }
		]) {
			const text = encodeRange(range);
			expect(text).toMatch(/^[0-9a-f.~]+$/);
			expect(decodeRange(text)).toEqual(range);
		}
	});

	it('is short and plain', () => {
		expect(encodeRange({ include: [a], exclude: [] })).toBe(a);
		expect(encodeRange({ include: [a, b], exclude: [c] })).toBe(`${a}.${b}~${c}`);
	});

	it('refuses what is not a range', () => {
		for (const text of [
			'',
			'~',
			`~${a}`,
			'abc',
			a.toUpperCase(),
			`${a}.`,
			`${a}~`,
			`${a}~${b}~${c}`,
			`${a}..${b}`,
			`${a}g`,
			`${a} `
		]) {
			expect(decodeRange(text), text).toBeNull();
		}
	});

	it('refuses more ids on a side than a page may carry', () => {
		const many = Array.from({ length: MAX_SIDE + 1 }, (_, i) => i.toString(16).padStart(64, '0'));
		expect(decodeRange(many.join('.'))).toBeNull();
		expect(decodeRange(many.slice(1).join('.'))).not.toBeNull();
		expect(decodeRange(`${a}~${many.join('.')}`)).toBeNull();
	});
});
