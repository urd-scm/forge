import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';
import {
	Change,
	DiffLimitsSchema,
	FileDiffSchema,
	FileKind,
	HunkSchema,
	LineKind,
	Omitted,
	type FileDiff
} from './gen/urd/view/v1/view_pb.js';
import {
	changeLabel,
	firstPageOmission,
	isPageOmission,
	nextDiffAfter,
	numberLines,
	omittedText
} from './diff';

const line = (
	kind: LineKind,
	text: string,
	extra: { noNewline?: boolean; raw?: Uint8Array } = {}
) => ({ kind, text, noNewline: extra.noNewline ?? false, raw: extra.raw }) as const;

describe('the numbers of the lines of a hunk', () => {
	it('counts each side from its start', () => {
		const hunk = create(HunkSchema, {
			beforeStart: 10,
			beforeLines: 4,
			afterStart: 12,
			afterLines: 5,
			lines: [
				line(LineKind.UNCHANGED, 'a'),
				line(LineKind.REMOVED, 'b'),
				line(LineKind.ADDED, 'B'),
				line(LineKind.ADDED, 'B2'),
				line(LineKind.UNCHANGED, 'c'),
				line(LineKind.REMOVED, 'd'),
				line(LineKind.UNCHANGED, 'e')
			]
		});
		expect(numberLines(hunk).map((l) => [l.kind, l.before, l.after, l.text])).toEqual([
			['unchanged', 10, 12, 'a'],
			['removed', 11, null, 'b'],
			['added', null, 13, 'B'],
			['added', null, 14, 'B2'],
			['unchanged', 12, 15, 'c'],
			['removed', 13, null, 'd'],
			['unchanged', 14, 16, 'e']
		]);
	});

	it('numbers a file added from line 1, with no old side', () => {
		const hunk = create(HunkSchema, {
			beforeStart: 0,
			beforeLines: 0,
			afterStart: 1,
			afterLines: 2,
			lines: [line(LineKind.ADDED, 'x'), line(LineKind.ADDED, 'y', { noNewline: true })]
		});
		const lines = numberLines(hunk);
		expect(lines.map((l) => [l.before, l.after])).toEqual([
			[null, 1],
			[null, 2]
		]);
		expect(lines[1].noNewline).toBe(true);
	});

	it('marks a line whose bytes are not UTF-8', () => {
		const hunk = create(HunkSchema, {
			beforeStart: 1,
			beforeLines: 1,
			afterStart: 1,
			afterLines: 1,
			lines: [
				line(LineKind.REMOVED, 'caf\ufffd', { raw: new Uint8Array([0x63, 0x61, 0x66, 0xe9]) }),
				line(LineKind.ADDED, 'café')
			]
		});
		expect(numberLines(hunk).map((l) => l.notUtf8)).toEqual([true, false]);
	});
});

const file = (path: string, omitted = Omitted.NONE): FileDiff =>
	create(FileDiffSchema, { path, change: Change.MODIFIED, omitted });

describe('the next page of a diff', () => {
	it('starts after the last file when nothing was left out for the page', () => {
		expect(nextDiffAfter([file('a'), file('b')], true)).toBe('b');
		expect(nextDiffAfter([file('a'), file('b', Omitted.BINARY)], true)).toBe('b');
		expect(nextDiffAfter([file('a'), file('b', Omitted.TOO_LARGE)], true)).toBe('b');
	});

	it('ends when no file follows and none was left out for the page', () => {
		expect(nextDiffAfter([file('a'), file('b', Omitted.TOO_MANY_LINES)], false)).toBeNull();
		expect(nextDiffAfter([], false)).toBeNull();
	});

	it('starts at the first file left out for the page, so its hunks come next', () => {
		for (const omitted of [Omitted.PAGE_FILES, Omitted.PAGE_LINES, Omitted.PAGE_BYTES]) {
			const files = [file('a'), file('b'), file('c', omitted), file('d', omitted)];
			expect(nextDiffAfter(files, true)).toBe('b');
			expect(nextDiffAfter(files, false)).toBe('b');
			expect(firstPageOmission(files)).toBe(2);
		}
		expect(firstPageOmission([file('a'), file('b', Omitted.BINARY)])).toBeNull();
	});

	it('never gives the start of the page again, even if the first file were left out', () => {
		// The API says the first file of a page is never left out for the page's sake; if
		// it were, starting after the file before it would ask for the same page forever.
		expect(nextDiffAfter([file('a', Omitted.PAGE_LINES), file('b')], true)).toBe('b');
	});
});

describe('what a diff says of a file', () => {
	const limits = create(DiffLimitsSchema, {
		files: 300n,
		lines: 20000n,
		fileLines: 10000n,
		fileBytes: 1048576n,
		bytes: 16777216n
	});

	it('says why hunks are left out, with the limit the API states', () => {
		expect(omittedText(Omitted.NONE, limits)).toBeNull();
		expect(omittedText(Omitted.BINARY, limits)).toBe('Binary file, not shown.');
		expect(omittedText(Omitted.TOO_LARGE, limits)).toBe(
			'Not compared: a side is larger than 1.0 MiB, the most read for one file.'
		);
		expect(omittedText(Omitted.TOO_MANY_LINES, limits)).toBe(
			'Not shown: its changes hold more than 10,000 lines, the most shown for one file.'
		);
		expect(omittedText(Omitted.PAGE_FILES, limits)).toBe(
			'Not compared on this page, which compared 300 files, the most for a page.'
		);
		expect(omittedText(Omitted.PAGE_LINES, limits)).toBe(
			'Not shown on this page, which holds 20,000 lines of changes, the most for a page.'
		);
		expect(omittedText(Omitted.PAGE_BYTES, limits)).toBe(
			'Not compared on this page, which read 16 MiB of contents, the most for a page.'
		);
	});

	it('says a file in a region the forge does not read is not shown, and is not on another page', () => {
		expect(omittedText(Omitted.RESTRICTED, limits)).toBe('In a restricted region: not shown.');
		expect(isPageOmission(Omitted.RESTRICTED)).toBe(false);
	});

	it('names the change', () => {
		const side = { size: 1n, kind: FileKind.REGULAR };
		expect(changeLabel(create(FileDiffSchema, { path: 'a', change: Change.ADDED }))).toBe('added');
		expect(changeLabel(create(FileDiffSchema, { path: 'a', change: Change.REMOVED }))).toBe(
			'removed'
		);
		expect(changeLabel(create(FileDiffSchema, { path: 'a', change: Change.MODIFIED }))).toBe(
			'modified'
		);
		expect(
			changeLabel(
				create(FileDiffSchema, {
					path: 'a',
					change: Change.MODE_CHANGED,
					before: side,
					after: { ...side, kind: FileKind.EXECUTABLE }
				})
			)
		).toBe('now executable');
		expect(
			changeLabel(
				create(FileDiffSchema, {
					path: 'a',
					change: Change.MODE_CHANGED,
					before: { ...side, kind: FileKind.EXECUTABLE },
					after: side
				})
			)
		).toBe('no longer executable');
		expect(
			changeLabel(
				create(FileDiffSchema, {
					path: 'a',
					change: Change.MODE_CHANGED,
					before: side,
					after: { ...side, kind: FileKind.SYMLINK }
				})
			)
		).toBe('now a symbolic link');
		expect(
			changeLabel(create(FileDiffSchema, { path: 'b', change: Change.RENAMED, fromPath: 'a' }))
		).toBe('renamed');
		expect(
			changeLabel(create(FileDiffSchema, { path: 'b', change: Change.COPIED, fromPath: 'a' }))
		).toBe('copied');
	});
});
