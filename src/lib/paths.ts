/**
 * The forge's URLs: one grammar, read by the server and written by every link.
 *
 * - `/<repo>`: a repository's home.
 * - `/<repo>/tree/<rev>[/<path>]`: a directory at a revision.
 * - `/<repo>/blob/<rev>/<path>`: a file at a revision; `/<repo>/raw/<rev>/<path>`, its bytes.
 * - `/<repo>/log/<rev>[/<path>]`: history from a revision, optionally of a path.
 * - `/<repo>/changeset/<rev>`: a changeset and its diff.
 * - `/<repo>/refs`, `/<repo>/tags`; `/<repo>/go`, where the revision picker sends.
 *
 * A repository's name may hold slashes (`team/app`), so it is found among the configured
 * names, the longest first. A revision is one segment, percent-encoded: a ref may hold a
 * slash (`feature/x`), `git#…` a hash. A path is encoded component by component, so a
 * file named `tree` or `%2F` is never read as anything but itself.
 */

/** The views of a repository that take a revision and a path. */
export type PathView = 'tree' | 'blob' | 'raw' | 'log';

/** A page of the forge, as its URL names it. */
export type Location =
	| { repo: string; view: 'home' | 'refs' | 'tags' | 'go' }
	| { repo: string; view: PathView; rev: string; path: string }
	| { repo: string; view: 'changeset'; rev: string };

/**
 * Encodes one segment of a URL: everything but letters, digits and `-._~` is
 * percent-encoded, so that HTML and URLs read it the same.
 */
export function encodeSegment(text: string): string {
	return encodeURIComponent(text).replace(
		/[!'()*]/g,
		(c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()
	);
}

/** Decodes one segment of a URL, or gives null for one that is not percent-encoded right. */
function decodeSegment(segment: string): string | null {
	try {
		return decodeURIComponent(segment);
	} catch {
		return null;
	}
}

/** The components of a path; none for the root. */
export function splitPath(path: string): string[] {
	return path === '' ? [] : path.split('/');
}

/** A path inside a directory. */
export function joinPath(dir: string, name: string): string {
	return dir === '' ? name : `${dir}/${name}`;
}

/** The directory a path is in; null for the root. */
export function parent(path: string): string | null {
	if (path === '') return null;
	const slash = path.lastIndexOf('/');
	return slash < 0 ? '' : path.slice(0, slash);
}

/** The last component of a path. */
export function baseName(path: string): string {
	return path.slice(path.lastIndexOf('/') + 1);
}

/**
 * Whether a text is a path as Urd takes one: components separated by `/`, none empty,
 * none `.` or `..`, no NUL. The empty text is the root.
 */
export function validPath(path: string): boolean {
	if (path === '') return true;
	return path
		.split('/')
		.every((name) => name !== '' && name !== '.' && name !== '..' && !name.includes('\u0000'));
}

/** Each directory leading to a path, and the path itself, for a trail of links. */
export function crumbs(path: string): { name: string; path: string }[] {
	const names = splitPath(path);
	return names.map((name, i) => ({ name, path: names.slice(0, i + 1).join('/') }));
}

/**
 * The revision that names a ref in a URL: its bare name (`main`), unless Urd would read the
 * name as something else first (the start of an id, `~N`, a kind before `#`, `@`) or a tag
 * has the name too (`tagged`), in which case `ref#name`.
 */
export function refRevision(name: string, tagged = false): string {
	return mayBeBare(name) && !tagged ? name : `ref#${name}`;
}

/** Whether Urd reads a name alone as a ref's or a tag's name, and as nothing else. */
export function mayBeBare(name: string): boolean {
	return !/^[0-9a-fA-F]{4,64}$/.test(name) && !/[#~]/.test(name) && name !== '@';
}

/** The revision that names a tag in a URL: always `tag#name`, as a ref's name comes first. */
export function tagRevision(name: string): string {
	return `tag#${name}`;
}

/** The URL of a location. */
export function href(location: Location): string {
	const repo = location.repo.split('/').map(encodeSegment).join('/');
	switch (location.view) {
		case 'home':
			return `/${repo}`;
		case 'refs':
		case 'tags':
		case 'go':
			return `/${repo}/${location.view}`;
		case 'changeset':
			return `/${repo}/changeset/${encodeSegment(location.rev)}`;
		default: {
			const path = splitPath(location.path).map(encodeSegment).join('/');
			const base = `/${repo}/${location.view}/${encodeSegment(location.rev)}`;
			return path === '' ? base : `${base}/${path}`;
		}
	}
}

/**
 * Reads the path of a URL, still percent-encoded, as a location of one of `repos`; null if
 * it names none.
 */
export function parseLocation(pathname: string, repos: readonly string[]): Location | null {
	let segments = pathname.split('/').slice(1);
	if (segments.length > 1 && segments[segments.length - 1] === '') segments = segments.slice(0, -1);
	const names = new Set(repos);
	for (let end = segments.length; end >= 1; end--) {
		const repo = segments.slice(0, end).join('/');
		if (!names.has(repo)) continue;
		const location = parseRest(repo, segments.slice(end));
		if (location) return location;
	}
	return null;
}

/** Reads what follows a repository's name in a URL. */
function parseRest(repo: string, rest: string[]): Location | null {
	if (rest.length === 0) return { repo, view: 'home' };
	const [view, rawRev, ...rawPath] = rest;
	if (view === 'refs' || view === 'tags' || view === 'go') {
		return rest.length === 1 ? { repo, view } : null;
	}
	if (rawRev === undefined) return null;
	const rev = decodeSegment(rawRev);
	if (rev === null || rev === '') return null;
	if (view === 'changeset') {
		return rawPath.length === 0 ? { repo, view, rev } : null;
	}
	if (view !== 'tree' && view !== 'blob' && view !== 'raw' && view !== 'log') return null;
	const names: string[] = [];
	for (const raw of rawPath) {
		const name = decodeSegment(raw);
		if (name === null || name === '' || name.includes('/')) return null;
		names.push(name);
	}
	const path = names.join('/');
	if (!validPath(path)) return null;
	if ((view === 'blob' || view === 'raw') && path === '') return null;
	return { repo, view, rev, path };
}
