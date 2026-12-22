import { describe, expect, it } from 'vitest';
import { BINARY_SNIFF, decodeText, isBinary, splitLines } from './content';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('binary contents', () => {
	it('takes a NUL byte in the first bytes as binary, as Urd does', () => {
		expect(isBinary(bytes('plain text\n'))).toBe(false);
		expect(isBinary(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 1]))).toBe(true);
		const late = new Uint8Array(BINARY_SNIFF + 10).fill(0x61);
		late[BINARY_SNIFF] = 0;
		expect(isBinary(late)).toBe(false);
		late[BINARY_SNIFF - 1] = 0;
		expect(isBinary(late)).toBe(true);
		expect(isBinary(new Uint8Array())).toBe(false);
	});
});

describe('text', () => {
	it('decodes UTF-8 and says when it is not', () => {
		expect(decodeText(bytes('héllo'))).toEqual({ text: 'héllo', utf8: true });
		expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toEqual({
			text: 'caf\ufffd',
			utf8: false
		});
	});

	it('drops a byte order mark', () => {
		expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]))).toEqual({ text: 'a', utf8: true });
	});

	it('splits lines, with no empty line after the last newline', () => {
		expect(splitLines('')).toEqual({ lines: [], finalNewline: true });
		expect(splitLines('a')).toEqual({ lines: ['a'], finalNewline: false });
		expect(splitLines('a\n')).toEqual({ lines: ['a'], finalNewline: true });
		expect(splitLines('a\r\nb\n\nc')).toEqual({ lines: ['a', 'b', '', 'c'], finalNewline: false });
	});
});
