/**
 * The cursor of a page of history, carried in a URL.
 *
 * Urd answers a page of history with the range of what follows it: the changesets it
 * starts from and those it stops at. The next page's URL carries that range as hex ids,
 * `.` between ids, `~` before the excluded side: short, and nothing in it needs encoding.
 */

/** A range of history: hex ids of the changesets it starts from and stops at. */
export interface Range {
	include: string[];
	exclude: string[];
}

/** The most ids a side of a cursor may carry: bounds the URL and the call it makes. */
export const MAX_SIDE = 256;

const ID = /^[0-9a-f]{64}$/;

/** The text of a range in a URL. */
export function encodeRange(range: Range): string {
	const include = range.include.join('.');
	return range.exclude.length === 0 ? include : `${include}~${range.exclude.join('.')}`;
}

/** Reads a range from a URL; null for text that is not one. */
export function decodeRange(text: string): Range | null {
	const sides = text.split('~');
	if (sides.length > 2) return null;
	const include = readSide(sides[0]);
	if (include === null || include.length === 0) return null;
	if (sides.length === 1) return { include, exclude: [] };
	const exclude = readSide(sides[1]);
	if (exclude === null || exclude.length === 0) return null;
	return { include, exclude };
}

function readSide(text: string): string[] | null {
	if (text === '') return null;
	const ids = text.split('.');
	if (ids.length > MAX_SIDE || !ids.every((id) => ID.test(id))) return null;
	return ids;
}
