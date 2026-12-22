/**
 * Contents as bytes: whether they are text, and the text they hold.
 */

/**
 * How many bytes are looked at to tell binary from text: Urd's diff takes a side with a
 * NUL byte in its first 8,000 bytes as binary, and the forge says the same of a file.
 */
export const BINARY_SNIFF = 8000;

/** Whether contents are binary: a NUL byte in their first bytes. */
export function isBinary(bytes: Uint8Array): boolean {
	const end = Math.min(bytes.length, BINARY_SNIFF);
	for (let i = 0; i < end; i++) {
		if (bytes[i] === 0) return true;
	}
	return false;
}

const strict = new TextDecoder('utf-8', { fatal: true });
const lenient = new TextDecoder('utf-8');

/**
 * The text of contents, and whether they are UTF-8: a byte that is not part of UTF-8
 * becomes U+FFFD, as in Urd's diff. A byte order mark is dropped.
 */
export function decodeText(bytes: Uint8Array): { text: string; utf8: boolean } {
	try {
		return { text: strict.decode(bytes), utf8: true };
	} catch {
		return { text: lenient.decode(bytes), utf8: false };
	}
}

/** The lines of a text, without their ends, and whether a newline ends the last one. */
export function splitLines(text: string): { lines: string[]; finalNewline: boolean } {
	if (text === '') return { lines: [], finalNewline: true };
	const lines = text.split(/\r?\n/);
	const finalNewline = lines[lines.length - 1] === '';
	if (finalNewline) lines.pop();
	return { lines, finalNewline };
}
