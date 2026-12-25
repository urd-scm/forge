/**
 * What the server hands the pages: plain values, made from Urd's answers, so that a page
 * renders without knowing the protocol.
 */

import type { NumberedLine } from './diff';

/** A person and when they acted. */
export interface PersonView {
	name: string;
	email: string;
	/** Seconds since the epoch. */
	seconds: number;
	/** The offset of the zone the time was recorded in, in minutes, east positive. */
	offsetMinutes: number;
}

/** A changeset, decoded. */
export interface ChangesetView {
	/** Its id, in hex. */
	id: string;
	/** Its parents' ids, the first parent first. */
	parents: string[];
	author: PersonView;
	committer: PersonView;
	message: string;
	/** The first line of the message. */
	summary: string;
	/** How many files it changes against its first parent. */
	files: { modified: number; added: number; removed: number };
}

/** What an entry of a directory is. */
export type EntryKind = 'dir' | 'file' | 'exec' | 'link';

/** An entry of a directory. */
export interface EntryView {
	name: string;
	kind: EntryKind;
	/** A file's size; for a directory, the size of every file inside it. */
	size: number;
	/** For a directory, the files inside it at any depth. */
	files: number;
	/** For a directory, the directories inside it at any depth. */
	dirs: number;
	/**
	 * For the folder of a region the forge does not read, the region's id; null for any
	 * other entry.
	 */
	restricted: string | null;
}

/** A README rendered. */
export interface ReadmeView {
	path: string;
	/** Safe HTML: rendered without raw HTML, and sanitised. */
	html: string;
	/** Whether it is Markdown; if not, `html` is its text, escaped, for a `<pre>`. */
	markdown: boolean;
}

/** A ref or a tag, and the changeset it names. */
export interface NamedView {
	name: string;
	/** The revision that names it in a URL. */
	rev: string;
	changeset: ChangesetView | null;
	/** The id it names, in hex, even if the changeset could not be read. */
	id: string;
}

/** What a revision in the URL names. */
export interface At {
	/** The revision, as the URL gives it. */
	rev: string;
	/** The changeset it names. */
	changeset: ChangesetView;
}

/** How a file is shown. */
export type FileDisplay =
	| { kind: 'code'; lines: string[]; language: string | null; utf8: boolean; finalNewline: boolean }
	| { kind: 'image'; type: string }
	| { kind: 'binary' }
	| { kind: 'large'; limit: number }
	| { kind: 'link'; target: string }
	| { kind: 'empty' }
	/**
	 * In a region the forge does not read: the region the server named, and its folder;
	 * null if the map no longer has it.
	 */
	| { kind: 'restricted'; region: string; folder: string | null };

/** A file at a revision. */
export interface FileView {
	path: string;
	kind: EntryKind;
	size: number;
	/** The id of its contents, in hex. */
	content: string;
	display: FileDisplay;
}

/** A side of a file in a diff. */
export interface SideView {
	content: string;
	size: number;
	kind: EntryKind;
}

/** A hunk of a diff, its lines numbered. */
export interface HunkView {
	/** The header, as a unified diff writes it: `@@ -1,3 +1,4 @@`. */
	header: string;
	lines: NumberedLine[];
}

/** A file of a diff. */
export interface FileDiffView {
	path: string;
	/** An id for the page's anchors, stable across pages. */
	anchor: string;
	/** What happened to it, in words. */
	label: string;
	change: 'added' | 'removed' | 'modified' | 'mode' | 'renamed' | 'copied';
	fromPath: string | null;
	before: SideView | null;
	after: SideView | null;
	/** Why its hunks are not shown, with the limit; null if they are. */
	omitted: string | null;
	/** Whether they were left out for the page's sake: they are on the next page. */
	onNextPage: boolean;
	hunks: HunkView[];
	added: number;
	removed: number;
}

/** A page of a diff. */
export interface DiffView {
	/** The changeset compared from, in hex; null for the tree of no file. */
	from: string | null;
	files: FileDiffView[];
	/** The path the next page starts after; null when this page ends the diff. */
	next: string | null;
	/** The path this page starts after; null for the first page. */
	after: string | null;
	/** The limits the API held the page to, in words. */
	limits: string;
}
