/**
 * A diff as the forge shows it: the numbers of each line, what is left out and why, and
 * where the next page starts.
 *
 * Urd's `View.Diff` gives a page of the files that differ, each with its hunks or the
 * reason they are left out, and the limits it held the page to. The forge states those
 * limits as the API gives them, and pages the way the API says to.
 */

import {
	Change,
	FileKind,
	LineKind,
	Omitted,
	type DiffLimits,
	type FileDiff,
	type Hunk
} from './gen/urd/view/v1/view_pb.js';
import { formatBytes, formatCount } from './format';

/** A line of a hunk, with its number on each side that holds it. */
export interface NumberedLine {
	kind: 'unchanged' | 'added' | 'removed';
	text: string;
	/** Its number in the old side; null for a line added. */
	before: number | null;
	/** Its number in the new side; null for a line removed. */
	after: number | null;
	/** Whether no newline ends it. */
	noNewline: boolean;
	/** Whether its bytes are not UTF-8, its text showing U+FFFD for them. */
	notUtf8: boolean;
}

/** The lines of a hunk, numbered from its starts. */
export function numberLines(hunk: Hunk): NumberedLine[] {
	let before = hunk.beforeStart;
	let after = hunk.afterStart;
	return hunk.lines.map((line) => {
		const common = { text: line.text, noNewline: line.noNewline, notUtf8: line.raw !== undefined };
		switch (line.kind) {
			case LineKind.ADDED:
				return { kind: 'added', before: null, after: after++, ...common };
			case LineKind.REMOVED:
				return { kind: 'removed', before: before++, after: null, ...common };
			default:
				return { kind: 'unchanged', before: before++, after: after++, ...common };
		}
	});
}

/** Whether a file's hunks were left out for the page's sake, not for its own. */
export function isPageOmission(omitted: Omitted): boolean {
	return (
		omitted === Omitted.PAGE_FILES ||
		omitted === Omitted.PAGE_LINES ||
		omitted === Omitted.PAGE_BYTES
	);
}

/** The place of the first file left out for the page's sake; null if none was. */
export function firstPageOmission(files: readonly FileDiff[]): number | null {
	const index = files.findIndex((file) => isPageOmission(file.omitted));
	return index < 0 ? null : index;
}

/**
 * The path the next page starts after; null when the diff ends with this page.
 *
 * A page that left files out for its own sake is followed by one that starts at the first
 * of them, so that their hunks are shown: it starts after the file before it. Otherwise the
 * next page starts after the last file, if more follow.
 */
export function nextDiffAfter(files: readonly FileDiff[], more: boolean): string | null {
	const first = firstPageOmission(files);
	if (first !== null && first > 0) return files[first - 1].path;
	if (more || first === 0) return files.length > 0 ? files[files.length - 1].path : null;
	return null;
}

/** Why a file's hunks are not shown, with the limit the API states; null if they are. */
export function omittedText(omitted: Omitted, limits: DiffLimits | undefined): string | null {
	const n = (value: bigint | undefined) => formatCount(value ?? 0n);
	switch (omitted) {
		case Omitted.NONE:
			return null;
		case Omitted.BINARY:
			return 'Binary file, not shown.';
		case Omitted.TOO_LARGE:
			return `Not compared: a side is larger than ${formatBytes(limits?.fileBytes ?? 0n)}, the most read for one file.`;
		case Omitted.TOO_MANY_LINES:
			return `Not shown: its changes hold more than ${n(limits?.fileLines)} lines, the most shown for one file.`;
		case Omitted.PAGE_FILES:
			return `Not compared on this page, which compared ${n(limits?.files)} files, the most for a page.`;
		case Omitted.PAGE_LINES:
			return `Not shown on this page, which holds ${n(limits?.lines)} lines of changes, the most for a page.`;
		case Omitted.PAGE_BYTES:
			return `Not compared on this page, which read ${formatBytes(limits?.bytes ?? 0n)} of contents, the most for a page.`;
		case Omitted.RESTRICTED:
			return 'In a restricted region: not shown.';
		default:
			return 'Not shown.';
	}
}

/** What became of a file, in a word or two. */
export function changeLabel(file: FileDiff): string {
	switch (file.change) {
		case Change.ADDED:
			return 'added';
		case Change.REMOVED:
			return 'removed';
		case Change.RENAMED:
			return 'renamed';
		case Change.COPIED:
			return 'copied';
		case Change.MODE_CHANGED:
			return modeLabel(file.before?.kind, file.after?.kind);
		default:
			return 'modified';
	}
}

function modeLabel(before: FileKind | undefined, after: FileKind | undefined): string {
	if (after === FileKind.SYMLINK) return 'now a symbolic link';
	if (before === FileKind.SYMLINK) return 'no longer a symbolic link';
	if (after === FileKind.EXECUTABLE) return 'now executable';
	if (before === FileKind.EXECUTABLE) return 'no longer executable';
	return 'mode changed';
}
