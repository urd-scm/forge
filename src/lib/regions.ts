/**
 * The regions of a repository, as the forge reads them: folders whose files' contents only
 * their readers read. Their map is public, like the names of files: any reader of the
 * repository lists every region, with its folder and its readers.
 *
 * The contents of a file are kept in the namespace of the innermost region that holds its
 * path, and read only by a user who reads every region that holds it. Names, paths, sizes
 * and ids stay visible to every reader; the server refuses the bytes, and the forge shows
 * the file as restricted.
 */

import type { FileView } from './types';

/** A region, as the forge uses it. */
export interface RegionView {
	/** Its id. */
	id: string;
	/** The folder it keeps, a path of the repository. */
	folder: string;
	/** The users who read its files' contents. */
	readers: string[];
}

/** Whether `folder` is `path` or holds it. */
function holds(folder: string, path: string): boolean {
	return folder === '' || path === folder || path.startsWith(folder + '/');
}

/** The regions whose folder is `path` or holds it, the outermost first. */
export function holding(regions: readonly RegionView[], path: string): RegionView[] {
	return regions
		.filter((region) => holds(region.folder, path))
		.sort((a, b) => a.folder.length - b.folder.length);
}

/**
 * The region whose namespace keeps the contents of the file at `path`: the innermost that
 * holds it; null for the public namespace.
 */
export function namespaceOf(regions: readonly RegionView[], path: string): string | null {
	return holding(regions, path).at(-1)?.id ?? null;
}

/**
 * The outermost region that holds `path` and that `user` does not read; null if the user
 * reads every one, or none holds it. A caller the server knows no user for (a server that
 * asks for no token) is not checked against the regions: it reads them all.
 */
export function unreadRegion(
	regions: readonly RegionView[],
	user: string | null,
	path: string
): RegionView | null {
	if (user === null) return null;
	return holding(regions, path).find((region) => !region.readers.includes(user)) ?? null;
}

/**
 * The mark of the folder at `path` in a listing: the id of the region it is the folder of,
 * if `user` does not read it; null for any other folder.
 */
export function regionMark(
	regions: readonly RegionView[],
	user: string | null,
	path: string
): string | null {
	if (!regions.some((region) => region.folder === path)) return null;
	return unreadRegion(regions, user, path)?.id ?? null;
}

/**
 * The page of a file whose contents the server refused, as in the region `region`: its
 * path, kind, size and id, as the tree gives them, and the region with its folder.
 */
export function restrictedFile(
	file: Omit<FileView, 'display'>,
	region: string,
	regions: readonly RegionView[]
): FileView {
	const folder = regions.find((r) => r.id === region)?.folder ?? null;
	return { ...file, display: { kind: 'restricted', region, folder } };
}
