import { describe, expect, it } from 'vitest';
import {
	crumbs,
	href,
	joinPath,
	parent,
	parseLocation,
	splitPath,
	validPath,
	refRevision,
	tagRevision
} from './paths';

const repos = ['urd', 'team/app', 'team', 'tree'];

describe('parseLocation', () => {
	it('reads a repository home', () => {
		expect(parseLocation('/urd', repos)).toEqual({ repo: 'urd', view: 'home' });
	});

	it('reads a directory at a revision, the root and below it', () => {
		expect(parseLocation('/urd/tree/main', repos)).toEqual({
			repo: 'urd',
			view: 'tree',
			rev: 'main',
			path: ''
		});
		expect(parseLocation('/urd/tree/main/crates/urd-types/src', repos)).toEqual({
			repo: 'urd',
			view: 'tree',
			rev: 'main',
			path: 'crates/urd-types/src'
		});
	});

	it('reads a revision that holds a slash, a hash or a tilde as one segment', () => {
		expect(parseLocation('/urd/tree/feature%2Fnested/src', repos)).toEqual({
			repo: 'urd',
			view: 'tree',
			rev: 'feature/nested',
			path: 'src'
		});
		expect(parseLocation('/urd/log/git%231a2b3c4', repos)).toMatchObject({ rev: 'git#1a2b3c4' });
		expect(parseLocation('/urd/log/main~3', repos)).toMatchObject({ rev: 'main~3' });
		expect(parseLocation('/urd/log/%40', repos)).toMatchObject({ rev: '@' });
	});

	it('decodes each component of a path', () => {
		expect(parseLocation('/urd/blob/main/a%20b/%3Cscript%3E.txt', repos)).toEqual({
			repo: 'urd',
			view: 'blob',
			rev: 'main',
			path: 'a b/<script>.txt'
		});
		expect(parseLocation('/urd/blob/main/100%25%20%23%3F.txt', repos)).toMatchObject({
			path: '100% #?.txt'
		});
	});

	it('reads files, raw files, history and changesets', () => {
		expect(parseLocation('/urd/blob/v1.0/README.md', repos)).toEqual({
			repo: 'urd',
			view: 'blob',
			rev: 'v1.0',
			path: 'README.md'
		});
		expect(parseLocation('/urd/raw/main/logo.png', repos)).toMatchObject({ view: 'raw' });
		expect(parseLocation('/urd/log/main/src/lib.rs', repos)).toEqual({
			repo: 'urd',
			view: 'log',
			rev: 'main',
			path: 'src/lib.rs'
		});
		expect(parseLocation('/urd/changeset/c63ca114', repos)).toEqual({
			repo: 'urd',
			view: 'changeset',
			rev: 'c63ca114'
		});
		expect(parseLocation('/urd/refs', repos)).toEqual({ repo: 'urd', view: 'refs' });
		expect(parseLocation('/urd/tags', repos)).toEqual({ repo: 'urd', view: 'tags' });
		expect(parseLocation('/urd/go', repos)).toEqual({ repo: 'urd', view: 'go' });
	});

	it('finds a repository whose name has several components', () => {
		expect(parseLocation('/team/app/tree/main/src', repos)).toEqual({
			repo: 'team/app',
			view: 'tree',
			rev: 'main',
			path: 'src'
		});
		expect(parseLocation('/team/tree/main', repos)).toMatchObject({ repo: 'team', view: 'tree' });
		expect(parseLocation('/team/app', repos)).toEqual({ repo: 'team/app', view: 'home' });
	});

	it('keeps a directory named like a view inside the path', () => {
		expect(parseLocation('/urd/tree/main/src/tree/blob/log', repos)).toEqual({
			repo: 'urd',
			view: 'tree',
			rev: 'main',
			path: 'src/tree/blob/log'
		});
	});

	it('falls back to a shorter repository name when the longer one does not parse', () => {
		// `team/app` is a repository, and so is `team`: `/team/app/...` with no view after
		// `app` is read as the repository `team` only if that reading parses.
		expect(parseLocation('/team/refs', repos)).toEqual({ repo: 'team', view: 'refs' });
		expect(parseLocation('/team/app/refs', repos)).toEqual({ repo: 'team/app', view: 'refs' });
		// `a/tree` has no view `main`, so this is the tree of `a` at `main`.
		expect(parseLocation('/a/tree/main/x', ['a', 'a/tree'])).toEqual({
			repo: 'a',
			view: 'tree',
			rev: 'main',
			path: 'x'
		});
		// The repository `tree` has no view `main`.
		expect(parseLocation('/tree/main', repos)).toBeNull();
		expect(parseLocation('/tree/tree/main', repos)).toEqual({
			repo: 'tree',
			view: 'tree',
			rev: 'main',
			path: ''
		});
	});

	it('refuses what is not a location', () => {
		expect(parseLocation('/', repos)).toBeNull();
		expect(parseLocation('/nope/tree/main', repos)).toBeNull();
		expect(parseLocation('/urd/tree', repos)).toBeNull();
		expect(parseLocation('/urd/blob/main', repos)).toBeNull();
		expect(parseLocation('/urd/raw/main', repos)).toBeNull();
		expect(parseLocation('/urd/changeset', repos)).toBeNull();
		expect(parseLocation('/urd/changeset/abc/extra', repos)).toBeNull();
		expect(parseLocation('/urd/refs/extra', repos)).toBeNull();
		expect(parseLocation('/urd/elsewhere/main', repos)).toBeNull();
	});

	it('refuses a path Urd would refuse', () => {
		expect(parseLocation('/urd/tree/main/a//b', repos)).toBeNull();
		expect(parseLocation('/urd/tree/main/a/../b', repos)).toBeNull();
		expect(parseLocation('/urd/tree/main/./b', repos)).toBeNull();
		expect(parseLocation('/urd/tree/main/a%2Fb', repos)).toBeNull();
		expect(parseLocation('/urd/tree/main/a%00b', repos)).toBeNull();
		expect(parseLocation('/urd/tree/main/%E0%A4%A', repos)).toBeNull();
		expect(parseLocation('/urd/tree//src', repos)).toBeNull();
	});

	it('takes a trailing slash as none', () => {
		expect(parseLocation('/urd/tree/main/src/', repos)).toMatchObject({ path: 'src' });
		expect(parseLocation('/urd/', repos)).toEqual({ repo: 'urd', view: 'home' });
	});
});

describe('href', () => {
	it('writes each location as the URL that reads back as it', () => {
		const locations = [
			{ repo: 'urd', view: 'home' },
			{ repo: 'urd', view: 'tree', rev: 'main', path: '' },
			{ repo: 'urd', view: 'tree', rev: 'feature/nested', path: 'src/tree' },
			{ repo: 'urd', view: 'blob', rev: 'git#1a2b', path: 'a b/<script>.txt' },
			{ repo: 'urd', view: 'blob', rev: '@', path: '100% #?.txt' },
			{ repo: 'team/app', view: 'raw', rev: 'v1.0', path: 'logo.png' },
			{ repo: 'urd', view: 'log', rev: 'main~2', path: '' },
			{ repo: 'urd', view: 'log', rev: 'main', path: 'ünïcødé ☃/x' },
			{ repo: 'urd', view: 'changeset', rev: 'c63ca1145785' },
			{ repo: 'urd', view: 'refs' },
			{ repo: 'urd', view: 'tags' },
			{ repo: 'urd', view: 'go' }
		] as const;
		for (const location of locations) {
			const url = href(location);
			expect(url.startsWith('/')).toBe(true);
			expect(parseLocation(url, repos)).toEqual(location);
		}
	});

	it('writes no character that HTML or a URL would read otherwise', () => {
		const url = href({ repo: 'urd', view: 'blob', rev: 'main', path: '"<>\'`&?#% .txt' });
		expect(url).not.toMatch(/["<>'`&?# ]/);
		expect(url).toBe('/urd/blob/main/%22%3C%3E%27%60%26%3F%23%25%20.txt');
	});

	it('writes the root of a tree without a trailing slash', () => {
		expect(href({ repo: 'urd', view: 'tree', rev: 'main', path: '' })).toBe('/urd/tree/main');
		expect(href({ repo: 'urd', view: 'log', rev: 'main', path: '' })).toBe('/urd/log/main');
	});
});

describe('paths', () => {
	it('splits and joins', () => {
		expect(splitPath('')).toEqual([]);
		expect(splitPath('a/b/c')).toEqual(['a', 'b', 'c']);
		expect(joinPath('', 'a')).toBe('a');
		expect(joinPath('a/b', 'c d')).toBe('a/b/c d');
	});

	it('gives the parent of a path', () => {
		expect(parent('')).toBeNull();
		expect(parent('a')).toBe('');
		expect(parent('a/b/c')).toBe('a/b');
	});

	it('knows what a path is', () => {
		expect(validPath('')).toBe(true);
		expect(validPath('a/b')).toBe(true);
		expect(validPath('...')).toBe(true);
		expect(validPath('a/')).toBe(false);
		expect(validPath('/a')).toBe(false);
		expect(validPath('a/./b')).toBe(false);
		expect(validPath('..')).toBe(false);
		expect(validPath('a\u0000b')).toBe(false);
	});

	it('gives the crumbs of a path', () => {
		expect(crumbs('')).toEqual([]);
		expect(crumbs('a/b/c')).toEqual([
			{ name: 'a', path: 'a' },
			{ name: 'b', path: 'a/b' },
			{ name: 'c', path: 'a/b/c' }
		]);
	});
});

describe('refRevision and tagRevision', () => {
	it('keep a ref by its bare name when nothing else would be read in it', () => {
		expect(refRevision('main')).toBe('main');
		expect(refRevision('feature/nested-name')).toBe('feature/nested-name');
		expect(refRevision('release-1.0')).toBe('release-1.0');
	});

	it('name a ref explicitly when its name could be read as an id, an operator or a kind', () => {
		// Four to sixty-four hex digits are the start of an id before they are a ref.
		expect(refRevision('cafe')).toBe('ref#cafe');
		expect(refRevision('deadbeef')).toBe('ref#deadbeef');
		expect(refRevision('abc')).toBe('abc');
		expect(refRevision('work~2')).toBe('ref#work~2');
		expect(refRevision('git#main')).toBe('ref#git#main');
		expect(refRevision('@')).toBe('ref#@');
	});

	it('name a ref explicitly when a tag has its name too', () => {
		expect(refRevision('both', true)).toBe('ref#both');
		expect(refRevision('both', false)).toBe('both');
	});

	it('always name a tag as one: a ref of the same name would come first', () => {
		expect(tagRevision('v1.0')).toBe('tag#v1.0');
	});
});
