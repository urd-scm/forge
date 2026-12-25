/**
 * What each page of a repository reads from Urd, through the public API only.
 *
 * A page resolves the revision of its URL once (`View.Resolve`), then asks about ids,
 * which never change, as many calls at once as it can.
 */

import { error, redirect } from '@sveltejs/kit';
import { decodeRange, encodeRange, type Range } from '../cursor';
import { isBinary, decodeText, splitLines } from '../content';
import { changeLabel, isPageOmission, nextDiffAfter, numberLines, omittedText } from '../diff';
import { formatBytes, formatCount, isFullId, plural, summary } from '../format';
import { fromHex, toHex } from '../hex';
import { imageType, languageOf } from '../language';
import { namespaceOf, regionMark, restrictedFile, unreadRegion, type RegionView } from '../regions';
import {
	baseName,
	href,
	joinPath,
	parent,
	mayBeBare,
	refRevision,
	tagRevision,
	type Location,
	type PathView
} from '../paths';
import type {
	At,
	ChangesetView,
	DiffView,
	EntryKind,
	EntryView,
	FileDiffView,
	FileView,
	NamedView,
	PersonView,
	ReadmeView,
	SideView
} from '../types';
import { EntryKind as ProtoEntryKind, type Entry } from '../gen/urd/repo/v1/repo_pb.js';
import {
	Change,
	FileKind,
	UnknownReason,
	type Changeset,
	type DiffLimits,
	type FileSide,
	type Person,
	type ResolveResponse
} from '../gen/urd/view/v1/view_pb.js';
import { highlightCached, escapeHtml, plainLines, MAX_HIGHLIGHT_LINES } from './highlight';
import { renderMarkdown } from './markdown';
import { callerOf, clients, deniedRegion, failure, regionsOf, type Clients } from './urd';

/** The most entries of a directory on one page. */
export const LISTING_PAGE = 1000;
/** The most changesets on a page of history. */
export const HISTORY_PAGE = 50;
/** The most files on a page of a diff. */
export const DIFF_PAGE = 100;
/** The most refs or tags on one page. */
export const NAMES_PAGE = 100;
/** The largest file the forge shows; a larger one is named, with a link to its bytes. */
export const SHOW_BYTES = 1024 * 1024;
/** The largest README the forge renders. */
export const README_BYTES = 512 * 1024;

/** Runs the calls of a page, and turns a failed call into the page that says why. */
async function reading<T>(repo: string, read: () => Promise<T>): Promise<T> {
	try {
		return await read();
	} catch (thrown) {
		// SvelteKit's own errors and redirects pass through.
		if (thrown && typeof thrown === 'object' && 'status' in thrown) throw thrown;
		const { status, message } = failure(thrown, repo);
		error(status, { message });
	}
}

function personView(person: Person | undefined): PersonView {
	return {
		name: person?.name ?? '',
		email: person?.email ?? '',
		seconds: Number(person?.time?.seconds ?? 0n),
		offsetMinutes: person?.time?.offsetMinutes ?? 0
	};
}

/** A changeset as the pages show it. */
export function changesetView(changeset: Changeset): ChangesetView {
	return {
		id: changeset.id?.hex ?? '',
		parents: changeset.parents.map((id) => id.hex),
		author: personView(changeset.author),
		committer: personView(changeset.committer),
		message: changeset.message,
		summary: summary(changeset.message),
		files: {
			modified: Number(changeset.files?.modified ?? 0n),
			added: Number(changeset.files?.added ?? 0n),
			removed: Number(changeset.files?.removed ?? 0n)
		}
	};
}

function entryKind(kind: ProtoEntryKind): EntryKind {
	switch (kind) {
		case ProtoEntryKind.DIR:
			return 'dir';
		case ProtoEntryKind.EXECUTABLE:
			return 'exec';
		case ProtoEntryKind.SYMLINK:
			return 'link';
		default:
			return 'file';
	}
}

function fileKind(kind: FileKind): EntryKind {
	switch (kind) {
		case FileKind.EXECUTABLE:
			return 'exec';
		case FileKind.SYMLINK:
			return 'link';
		default:
			return 'file';
	}
}

/** What the forge knows of the regions of a listing: their map, and who reads as the forge. */
interface Access {
	regions: RegionView[];
	user: string | null;
}

/**
 * The regions of a repository, and the user the server takes the forge for when there are
 * any: a repository without regions costs one call more than before them.
 */
async function accessOf(c: Clients): Promise<Access> {
	const regions = await regionsOf(c);
	return { regions, user: regions.length > 0 ? await callerOf(c) : null };
}

function entryView(entry: Entry, dir: string, access: Access): EntryView {
	const kind = entryKind(entry.kind);
	return {
		name: entry.name,
		kind,
		size: Number(entry.size),
		files: Number(entry.files),
		dirs: Number(entry.dirs),
		restricted:
			kind === 'dir' ? regionMark(access.regions, access.user, joinPath(dir, entry.name)) : null
	};
}

/** The contents of a file, read in the namespace of its region; a denied read throws. */
async function contentsOf(
	c: Clients,
	id: Uint8Array,
	region: string | null
): Promise<Uint8Array | undefined> {
	const answer = await c.repo.readContent({ id, region: region ?? undefined });
	return answer.content;
}

/**
 * Asks the server whether the forge reads the contents `id` in the namespace of `region`,
 * without reading them: a denied read throws. Nothing to ask for the public namespace.
 */
async function mayRead(c: Clients, id: Uint8Array, region: string | null): Promise<void> {
	if (region !== null) await c.repo.hasContents({ ids: [id], region });
}

/** What a revision that names no changeset means, for a person. */
function unresolved(
	rev: string,
	outcome: ResolveResponse['outcome'],
	relink: (rev: string) => string
): never {
	switch (outcome.case) {
		case 'invalid':
			error(404, {
				message: `“${rev}” is not a revision: ${outcome.value.expected} expected at character ${outcome.value.position + 1}.`,
				hint: 'A revision is a ref or a tag (main, v1.0), the start of an id (4 to 64 hex digits), ref#name, tag#name or git#id, then ~N to go N first parents back.'
			});
			break;
		case 'unknown': {
			const reasons: Record<number, string> = {
				[UnknownReason.NO_HISTORY]: 'The repository has no history yet.',
				[UnknownReason.NO_MATCH]: `No changeset's id starts with ${rev}.`,
				[UnknownReason.NO_NAME]: `No ref or tag is named ${rev}.`,
				[UnknownReason.NO_REF]: `No ref is named ${rev.replace(/^ref#/, '')}.`,
				[UnknownReason.NO_TAG]: `No tag is named ${rev.replace(/^tag#/, '')}.`,
				[UnknownReason.UNKNOWN_SOURCE]: `Nothing was imported from the source ${rev.split('#')[0]}.`,
				[UnknownReason.NOT_MAPPED]: `No imported commit's id starts with ${rev.split('#')[1] ?? rev}.`,
				[UnknownReason.PAST_ROOT]: `${rev} goes back past the first changeset of its line.`
			};
			error(404, { message: reasons[outcome.value.reason] ?? `${rev} names no changeset.` });
			break;
		}
		case 'ambiguous': {
			const choices = [
				...outcome.value.forms.map((form) => ({ label: form, href: relink(form) })),
				...outcome.value.matches.map((match) => {
					const id = match.changeset?.hex ?? '';
					return {
						label: match.sourceId ? `${match.sourceId} (${id.slice(0, 12)})` : id,
						href: relink(id)
					};
				})
			];
			error(404, {
				message: `${rev} names more than one changeset.`,
				hint: outcome.value.more ? 'More ids than these start with those digits.' : undefined,
				choices
			});
			break;
		}
		default:
			error(404, { message: `${rev} names no changeset.` });
	}
}

/** The id a revision names, or the page that says why it names none. */
async function resolve(c: Clients, rev: string, relink: (rev: string) => string): Promise<string> {
	const answer = await c.view.resolve({ revision: rev });
	if (answer.outcome.case === 'changeset') return answer.outcome.value.hex;
	unresolved(rev, answer.outcome, relink);
}

async function readChangeset(c: Clients, id: string): Promise<ChangesetView> {
	const answer = await c.view.changesets({ ids: [bytes(id)] });
	const changeset = answer.changesets[0]?.changeset;
	if (!changeset) error(404, { message: `The repository does not know the changeset ${id}.` });
	return changesetView(changeset);
}

function bytes(hex: string): Uint8Array {
	const value = fromHex(hex);
	if (!value) error(400, { message: `${hex} is not an id.` });
	return value;
}

/**
 * The revision a repository's home shows: `main`, or else its first ref; null for a
 * repository without refs.
 */
export async function defaultRevision(c: Clients): Promise<{ rev: string; id: string } | null> {
	const [main, tagged] = await Promise.all([
		c.view.resolve({ revision: 'ref#main' }),
		taggedNames(c, ['main'])
	]);
	if (main.outcome.case === 'changeset') {
		return { rev: refRevision('main', tagged.has('main')), id: main.outcome.value.hex };
	}
	const refs = await c.repo.refs({ limit: 1n });
	const first = refs.refs[0];
	if (!first?.ref) return null;
	const firstTagged = await taggedNames(c, [first.name]);
	return { rev: refRevision(first.name, firstTagged.has(first.name)), id: toHex(first.ref.head) };
}

/**
 * Which of the names of refs a tag has too: a ref named in a URL by its bare name must not
 * be one of them, or the URL would name two changesets. Only the names a URL could hold
 * bare are asked about, each with one small call.
 */
async function taggedNames(c: Clients, names: string[]): Promise<Set<string>> {
	const asked = names.filter(mayBeBare);
	const answers = await Promise.all(asked.map((name) => c.repo.tag({ name })));
	return new Set(asked.filter((_, i) => answers[i].tag !== undefined));
}

/** The README of a listing, if it has one, rendered. */
async function readme(
	c: Clients,
	repo: string,
	rev: string,
	dir: string,
	entries: Entry[],
	regions: RegionView[]
): Promise<ReadmeView | null> {
	const files = entries.filter(
		(e) => e.kind !== ProtoEntryKind.DIR && /^readme(\.|$)/i.test(e.name)
	);
	const entry =
		files.find((e) => /\.(md|markdown)$/i.test(e.name)) ??
		files.find((e) => !e.name.includes('.')) ??
		files.find((e) => /\.txt$/i.test(e.name));
	if (!entry || entry.kind === ProtoEntryKind.SYMLINK || entry.size > BigInt(README_BYTES)) {
		return null;
	}
	const path = joinPath(dir, entry.name);
	let content: Uint8Array | undefined;
	try {
		content = await contentsOf(c, entry.id, namespaceOf(regions, path));
	} catch (thrown) {
		// The README of a folder the forge does not read is not shown.
		if (deniedRegion(thrown) !== null) return null;
		throw thrown;
	}
	if (content === undefined || isBinary(content)) return null;
	const { text } = decodeText(content);
	if (/\.(md|markdown)$/i.test(entry.name)) {
		return { path, html: renderMarkdown(text, { repo, rev, dir }), markdown: true };
	}
	return { path, html: escapeHtml(text), markdown: false };
}

/** A configured repository's description, for the page's header. */
export interface RepoHeader {
	repo: string;
}

// ------------------------------------------------------------------------------------------
// The pages.

/** A repository's home: its README, its root, its latest changesets and its refs. */
export async function home(repo: string) {
	const c = clients(repo);
	return reading(repo, async () => {
		const start = await defaultRevision(c);
		if (!start) {
			return { kind: 'home' as const, repo, empty: true as const };
		}
		const at = bytes(start.id);
		const [listing, history, refs, tags, changeset, access] = await Promise.all([
			c.repo.listDir({ at, limit: BigInt(LISTING_PAGE) }),
			c.view.history({ include: [at], limit: 8n }),
			c.repo.refs({ limit: 12n }),
			c.repo.tagChangesets({ limit: 12n }),
			readChangeset(c, start.id),
			accessOf(c)
		]);
		const tagged = await taggedNames(
			c,
			refs.refs.map((r) => r.name)
		);
		const entries = listing.listing?.entries ?? [];
		return {
			kind: 'home' as const,
			repo,
			empty: false as const,
			at: { rev: start.rev, changeset } satisfies At,
			entries: sortEntries(entries.map((e) => entryView(e, '', access))),
			more: listing.listing?.more ?? false,
			readme: await readme(c, repo, start.rev, '', entries, access.regions),
			history: history.changesets.map(changesetView),
			historyMore: history.rest !== undefined,
			refs: refs.refs.map((r) => ({
				name: r.name,
				rev: refRevision(r.name, tagged.has(r.name)),
				id: toHex(r.ref?.head ?? new Uint8Array())
			})),
			refsMore: refs.more,
			tags: tags.tags.map((t) => ({
				name: t.name,
				rev: tagRevision(t.name),
				id: toHex(t.changeset)
			})),
			tagsMore: tags.more
		};
	});
}

/** Directories first, then files, each in the order of names. */
function sortEntries(entries: EntryView[]): EntryView[] {
	return [...entries.filter((e) => e.kind === 'dir'), ...entries.filter((e) => e.kind !== 'dir')];
}

type PathLocation = { repo: string; view: PathView; rev: string; path: string };

const relinkOf =
	(location: PathLocation | { repo: string; view: 'changeset'; rev: string }) => (rev: string) =>
		href({ ...location, rev });

/** A directory at a revision. */
export async function tree(location: PathLocation, after: string | null) {
	const { repo, rev, path } = location;
	const c = clients(repo);
	return reading(repo, async () => {
		const id = await resolve(c, rev, relinkOf(location));
		const at = bytes(id);
		const [entry, listing, changeset, access] = await Promise.all([
			path === '' ? Promise.resolve(null) : c.repo.entry({ at, path }),
			c.repo.listDir({
				at,
				dir: path === '' ? undefined : path,
				after: after ?? undefined,
				limit: BigInt(LISTING_PAGE)
			}),
			readChangeset(c, id),
			accessOf(c)
		]);
		if (entry && !entry.entry) {
			error(404, { message: `There is no ${path} at ${rev}.` });
		}
		if (entry?.entry && entry.entry.kind !== ProtoEntryKind.DIR) {
			redirect(307, href({ ...location, view: 'blob' }));
		}
		const entries = listing.listing?.entries ?? [];
		const unread = unreadRegion(access.regions, access.user, path);
		return {
			kind: 'tree' as const,
			repo,
			at: { rev, changeset } satisfies At,
			path,
			// The region the folder is in that the forge does not read; null if it reads it.
			restricted: unread ? { region: unread.id, folder: unread.folder } : null,
			entries: sortEntries(entries.map((e) => entryView(e, path, access))),
			more: listing.listing?.more ?? false,
			next: listing.listing?.more ? (entries[entries.length - 1]?.name ?? null) : null,
			after,
			totals: entry?.entry
				? {
						size: Number(entry.entry.size),
						files: Number(entry.entry.files),
						dirs: Number(entry.entry.dirs)
					}
				: null,
			readme: after === null ? await readme(c, repo, rev, path, entries, access.regions) : null
		};
	});
}

/** A file at a revision. */
export async function blob(location: PathLocation) {
	const { repo, rev, path } = location;
	const c = clients(repo);
	return reading(repo, async () => {
		const id = await resolve(c, rev, relinkOf(location));
		const at = bytes(id);
		const [entry, changeset, regions] = await Promise.all([
			c.repo.entry({ at, path }),
			readChangeset(c, id),
			regionsOf(c)
		]);
		if (!entry.entry) error(404, { message: `There is no ${path} at ${rev}.` });
		if (entry.entry.kind === ProtoEntryKind.DIR) redirect(307, href({ ...location, view: 'tree' }));
		const file = await fileView(c, path, entry.entry, regions);
		return { kind: 'blob' as const, repo, at: { rev, changeset } satisfies At, path, file };
	});
}

/**
 * A file as its page shows it. A file in a region the forge does not read is shown as
 * restricted, from the server's denial: its path, size and id, and no bytes.
 */
async function fileView(
	c: Clients,
	path: string,
	entry: Entry,
	regions: RegionView[]
): Promise<FileView> {
	const base = {
		path,
		kind: entryKind(entry.kind),
		size: Number(entry.size),
		content: toHex(entry.id)
	};
	try {
		return await shownFile(c, base, entry, namespaceOf(regions, path));
	} catch (thrown) {
		const denied = deniedRegion(thrown);
		if (denied === null) throw thrown;
		return restrictedFile(base, denied, regions);
	}
}

/** A file as its page shows it, its contents read in the namespace of `region`. */
async function shownFile(
	c: Clients,
	base: Omit<FileView, 'display'>,
	entry: Entry,
	region: string | null
): Promise<FileView> {
	const { path } = base;
	const image = imageType(path);
	if (entry.kind !== ProtoEntryKind.SYMLINK && image && entry.size <= BigInt(SHOW_BYTES)) {
		// The page shows the image from the raw view: whether the forge reads it is asked here.
		await mayRead(c, entry.id, region);
		return { ...base, display: { kind: 'image', type: image } };
	}
	if (entry.size > BigInt(SHOW_BYTES)) {
		await mayRead(c, entry.id, region);
		return { ...base, display: { kind: 'large', limit: SHOW_BYTES } };
	}
	if (entry.size === 0n) {
		await mayRead(c, entry.id, region);
		return { ...base, display: { kind: 'empty' } };
	}
	const content = await contentsOf(c, entry.id, region);
	if (content === undefined) {
		error(500, { message: `The repository lacks the contents of ${path}.` });
	}
	if (entry.kind === ProtoEntryKind.SYMLINK) {
		return { ...base, display: { kind: 'link', target: decodeText(content).text } };
	}
	if (isBinary(content)) return { ...base, display: { kind: 'binary' } };
	const { text, utf8 } = decodeText(content);
	const { lines, finalNewline } = splitLines(text);
	const language = lines.length <= MAX_HIGHLIGHT_LINES ? languageOf(path) : null;
	return {
		...base,
		display: {
			kind: 'code',
			lines: language ? await highlightCached(base.content, text, language) : plainLines(text),
			language,
			utf8,
			finalNewline
		}
	};
}

/** The bytes of a file at a revision, for the raw view. */
export async function raw(location: PathLocation) {
	const { repo, rev, path } = location;
	const c = clients(repo);
	return reading(repo, async () => {
		const id = await resolve(c, rev, relinkOf(location));
		const [entry, regions] = await Promise.all([
			c.repo.entry({ at: bytes(id), path }),
			regionsOf(c)
		]);
		if (!entry.entry || entry.entry.kind === ProtoEntryKind.DIR) {
			error(404, { message: `There is no file ${path} at ${rev}.` });
		}
		// A file of a region the forge does not read is refused (403) before anything else.
		const region = namespaceOf(regions, path);
		await mayRead(c, entry.entry.id, region);
		if (entry.entry.size > BigInt(RAW_BYTES)) {
			error(413, {
				message: `${path} is ${formatBytes(entry.entry.size)}: the forge serves files up to ${formatBytes(RAW_BYTES)}.`
			});
		}
		const content = await contentsOf(c, entry.entry.id, region);
		if (content === undefined) {
			error(500, { message: `The repository lacks the contents of ${path}.` });
		}
		return {
			content,
			id: toHex(entry.entry.id),
			kind: entryKind(entry.entry.kind),
			immutable: isFullId(rev)
		};
	});
}

/**
 * The largest file the raw view serves: Urd answers a content in one message, which the
 * forge holds in memory whole.
 */
export const RAW_BYTES = 64 * 1024 * 1024;

/** A page of history from a revision, optionally of a path. */
export async function log(location: PathLocation, cursor: string | null) {
	const { repo, rev, path } = location;
	const c = clients(repo);
	return reading(repo, async () => {
		const id = await resolve(c, rev, relinkOf(location));
		let range: Range = { include: [id], exclude: [] };
		if (cursor !== null) {
			const decoded = decodeRange(cursor);
			if (!decoded) error(400, { message: 'This page of history is not one the forge made.' });
			range = decoded;
		}
		const [page, changeset] = await Promise.all([
			c.view.history({
				include: range.include.map(bytes),
				exclude: range.exclude.map(bytes),
				limit: BigInt(HISTORY_PAGE),
				path: path === '' ? undefined : path
			}),
			readChangeset(c, id)
		]);
		const rest = page.rest
			? encodeRange({
					include: page.rest.include.map((i) => i.hex),
					exclude: page.rest.exclude.map((i) => i.hex)
				})
			: null;
		return {
			kind: 'log' as const,
			repo,
			at: { rev, changeset } satisfies At,
			path,
			changesets: page.changesets.map(changesetView),
			next: rest,
			first: cursor === null
		};
	});
}

function sideView(side: FileSide | undefined): SideView | null {
	if (!side) return null;
	return { content: side.content?.hex ?? '', size: Number(side.size), kind: fileKind(side.kind) };
}

/** A short, stable id for a path, for the anchors of a page. */
function anchorOf(path: string): string {
	// FNV-1a over the path's UTF-16 code units: the same path, the same anchor, on any page.
	let hash = 0x811c9dc5;
	for (let i = 0; i < path.length; i++) {
		hash ^= path.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193) >>> 0;
	}
	return `f-${hash.toString(16).padStart(8, '0')}`;
}

function limitsText(limits: DiffLimits | undefined): string {
	if (!limits) return '';
	return (
		`A page compares up to ${plural(limits.files, 'file')} and reads up to ${formatBytes(limits.bytes)}, ` +
		`and shows up to ${formatCount(limits.lines)} lines of changes; ` +
		`one file up to ${formatBytes(limits.fileBytes)} and ${formatCount(limits.fileLines)} lines.`
	);
}

const CHANGES: Record<number, FileDiffView['change']> = {
	[Change.ADDED]: 'added',
	[Change.REMOVED]: 'removed',
	[Change.MODIFIED]: 'modified',
	[Change.MODE_CHANGED]: 'mode',
	[Change.RENAMED]: 'renamed',
	[Change.COPIED]: 'copied'
};

/** A changeset, and a page of its diff against its first parent. */
export async function changeset(
	location: { repo: string; view: 'changeset'; rev: string },
	after: string | null
) {
	const { repo, rev } = location;
	const c = clients(repo);
	return reading(repo, async () => {
		const id = await resolve(c, rev, relinkOf(location));
		if (rev !== id) {
			// A changeset's page is named by its whole id, which never moves.
			const query = after === null ? '' : `?after=${encodeURIComponent(after)}`;
			redirect(308, href({ repo, view: 'changeset', rev: id }) + query);
		}
		const [view, page] = await Promise.all([
			readChangeset(c, id),
			c.view.diff({ to: bytes(id), after: after ?? undefined, limit: BigInt(DIFF_PAGE) })
		]);
		const diff: DiffView = {
			from: page.from?.hex ?? null,
			after,
			next: nextDiffAfter(page.files, page.more),
			limits: limitsText(page.limits),
			files: page.files.map((file): FileDiffView => ({
				path: file.path,
				anchor: anchorOf(file.path),
				label: changeLabel(file),
				change: CHANGES[file.change] ?? 'modified',
				fromPath: file.fromPath ?? null,
				before: sideView(file.before),
				after: sideView(file.after),
				omitted: omittedText(file.omitted, page.limits),
				onNextPage: isPageOmission(file.omitted),
				hunks: file.hunks.map((hunk) => ({
					header: `@@ -${hunk.beforeStart},${hunk.beforeLines} +${hunk.afterStart},${hunk.afterLines} @@`,
					lines: numberLines(hunk)
				})),
				added: file.addedLines,
				removed: file.removedLines
			}))
		};
		return { kind: 'changeset' as const, repo, changeset: view, diff };
	});
}

/** The changesets of many ids, read in one call; null for one not known. */
async function changesetsOf(c: Clients, ids: string[]): Promise<Map<string, ChangesetView>> {
	const unique = [...new Set(ids)];
	const found = new Map<string, ChangesetView>();
	if (unique.length === 0) return found;
	const answer = await c.view.changesets({ ids: unique.map(bytes) });
	answer.changesets.forEach((maybe) => {
		if (maybe.changeset) found.set(maybe.changeset.id?.hex ?? '', changesetView(maybe.changeset));
	});
	return found;
}

/** A page of the refs, each with the changeset it is at. */
export async function refs(repo: string, after: string | null) {
	const c = clients(repo);
	return reading(repo, async () => {
		const page = await c.repo.refs({ after: after ?? undefined, limit: BigInt(NAMES_PAGE) });
		const ids = page.refs.map((r) => toHex(r.ref?.head ?? new Uint8Array()));
		const [found, tagged] = await Promise.all([
			changesetsOf(c, ids),
			taggedNames(
				c,
				page.refs.map((r) => r.name)
			)
		]);
		const rows: NamedView[] = page.refs.map((r, i) => ({
			name: r.name,
			rev: refRevision(r.name, tagged.has(r.name)),
			id: ids[i],
			changeset: found.get(ids[i]) ?? null
		}));
		return {
			kind: 'refs' as const,
			repo,
			rows,
			after,
			next: page.more ? (page.refs[page.refs.length - 1]?.name ?? null) : null
		};
	});
}

/** A page of the tags, each with the changeset it names. */
export async function tags(repo: string, after: string | null) {
	const c = clients(repo);
	return reading(repo, async () => {
		const page = await c.repo.tagChangesets({
			after: after ?? undefined,
			limit: BigInt(NAMES_PAGE)
		});
		const ids = page.tags.map((t) => toHex(t.changeset));
		const found = await changesetsOf(c, ids);
		const rows: NamedView[] = page.tags.map((t, i) => ({
			name: t.name,
			rev: tagRevision(t.name),
			id: ids[i],
			changeset: found.get(ids[i]) ?? null
		}));
		return {
			kind: 'tags' as const,
			repo,
			rows,
			after,
			next: page.more ? (page.tags[page.tags.length - 1]?.name ?? null) : null
		};
	});
}

/**
 * Where the revision picker sends: the same view at the revision given. A name stays a
 * name, so the link follows it as it moves; anything else becomes the whole id it names,
 * so the link keeps naming the same changeset when more ids share its first digits.
 */
export async function go(repo: string, query: URLSearchParams): Promise<never> {
	const rev = (query.get('rev') ?? '').trim();
	const view = query.get('view');
	const path = query.get('path') ?? '';
	const target = (r: string): string => {
		if (view === 'log' || view === 'tree' || view === 'blob') {
			return href({ repo, view, rev: r, path });
		}
		if (view === 'changeset') return href({ repo, view: 'changeset', rev: r });
		return href({ repo, view: 'tree', rev: r, path: '' });
	};
	if (rev === '') redirect(303, href({ repo, view: 'home' }));
	const c = clients(repo);
	return reading(repo, async () => {
		const id = await resolve(c, rev, target);
		const named = !/^[0-9a-f]+$/i.test(rev) && !/^[a-z0-9_.-]+#[0-9a-f]+$/i.test(rev) ? rev : id;
		redirect(303, target(view === 'changeset' ? id : named));
	});
}

/** The location of a page's parent directory, for a link up. */
export function up(location: PathLocation): string | null {
	const dir = parent(location.path);
	return dir === null ? null : href({ ...location, view: 'tree', path: dir });
}

/** The name a page's title shows for a path. */
export function titleOf(path: string, repo: string): string {
	return path === '' ? repo : `${baseName(path)} · ${repo}`;
}

export type { Location };

export type HomePage = Awaited<ReturnType<typeof home>>;
export type TreePage = Awaited<ReturnType<typeof tree>>;
export type BlobPage = Awaited<ReturnType<typeof blob>>;
export type LogPage = Awaited<ReturnType<typeof log>>;
export type ChangesetPage = Awaited<ReturnType<typeof changeset>>;
export type NamesPage = Awaited<ReturnType<typeof refs>> | Awaited<ReturnType<typeof tags>>;
