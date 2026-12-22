import { describe, expect, it } from 'vitest';
import { fromHex, toHex } from './hex';

describe('hex', () => {
	it('round-trips bytes', () => {
		const bytes = new Uint8Array([0, 1, 0x7f, 0x80, 0xff]);
		expect(toHex(bytes)).toBe('00017f80ff');
		expect(fromHex('00017f80ff')).toEqual(bytes);
		expect(fromHex('00017F80FF')).toEqual(bytes);
		expect(toHex(new Uint8Array())).toBe('');
	});

	it('refuses what is not hex', () => {
		expect(fromHex('abc')).toBeNull();
		expect(fromHex('zz')).toBeNull();
		expect(fromHex('0x00')).toBeNull();
	});
});
