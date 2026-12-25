import { createServer, type Http2Server, type Http2Session } from 'node:http2';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { create, fromBinary, toBinary, type DescMessage } from '@bufbuild/protobuf';
import type { GenMessage } from '@bufbuild/protobuf/codegenv2';
import { RepoErrorSchema } from '../gen/urd/repo/v1/error_pb.js';
import { ListResponseSchema, RegionSchema } from '../gen/urd/regions/v1/regions_pb.js';
import {
	CallerResponseSchema,
	EntryKind,
	EntryRequestSchema,
	EntryResponseSchema,
	HasContentsRequestSchema,
	HasContentsResponseSchema,
	ListDirRequestSchema,
	ListDirResponseSchema,
	ReadContentRequestSchema,
	ReadContentResponseSchema,
	RefsResponseSchema,
	TagChangesetsResponseSchema,
	TagResponseSchema,
	type Entry
} from '../gen/urd/repo/v1/repo_pb.js';
import {
	ChangesetsResponseSchema,
	HistoryResponseSchema,
	ResolveResponseSchema
} from '../gen/urd/view/v1/view_pb.js';

// A server that answers the calls of the pages of a repository from a tree held here: a
// public file, a folder the forge reads (`shared`, region `shared`) and one it does not
// (`vault`, region `vault`), each with a README. It answers as `urdd` does: a read in the
// namespace of a region the forge's user does not read is denied, naming the region.

const ID = 'c'.repeat(64);
const bytesOf = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex'));
const idOf = (fill: number) => new Uint8Array(32).fill(fill);

interface File {
	id: Uint8Array;
	contents: string;
}

const files: Record<string, File> = {
	'README.md': { id: idOf(1), contents: '# Public\n' },
	'shared/README.md': { id: idOf(2), contents: '# Shared\n\nRead by the forge.\n' },
	'shared/notes.txt': { id: idOf(3), contents: 'shared notes\n' },
	'vault/README.md': { id: idOf(4), contents: '# Vault\n\nNot for the forge.\n' },
	'vault/key.txt': { id: idOf(5), contents: 'the key\n' },
	'vault/logo.png': { id: idOf(6), contents: 'not really a picture' }
};

const regions = [
	create(RegionSchema, { id: 'shared', folder: 'shared', readers: ['forge'] }),
	create(RegionSchema, { id: 'vault', folder: 'vault', readers: ['ada'], writers: ['ada'] })
];

/** The path of the file whose contents are `id`. */
function pathOf(id: Uint8Array): string | undefined {
	return Object.keys(files).find((path) => Buffer.from(files[path].id).equals(id));
}

/** The region whose namespace holds the contents `id`, as the server keeps them. */
function regionOfContent(id: Uint8Array): string | null {
	const top = pathOf(id)?.split('/')[0];
	return regions.find((region) => region.folder === top)?.id ?? null;
}

function entriesOf(dir: string): Entry[] {
	const names = new Map<string, Entry>();
	for (const [path, file] of Object.entries(files)) {
		const rest = dir === '' ? path : path.startsWith(dir + '/') ? path.slice(dir.length + 1) : null;
		if (rest === null) continue;
		const [name, ...below] = rest.split('/');
		names.set(name, {
			$typeName: 'urd.repo.v1.Entry',
			name,
			kind: below.length > 0 ? EntryKind.DIR : EntryKind.REGULAR,
			id: below.length > 0 ? idOf(9) : file.id,
			size: BigInt(below.length > 0 ? 0 : file.contents.length),
			files: below.length > 0 ? 1n : 0n,
			dirs: 0n
		});
	}
	return [...names.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** The calls the server was asked, by method, with what each was given. */
let calls: { method: string; body: Buffer }[] = [];

type Answer = { message: DescMessage; value: object } | { denied: string };

/** Denies a read in `region`, unless the forge's user reads it. */
function check(region: string | undefined): { denied: string } | null {
	if (region === undefined) return null;
	const found = regions.find((r) => r.id === region);
	return found && !found.readers.includes('forge') ? { denied: region } : null;
}

const answers: Record<string, (body: Buffer) => Answer> = {
	'urd.view.v1.View/Resolve': () => ({
		message: ResolveResponseSchema,
		value: { outcome: { case: 'changeset', value: { value: bytesOf(ID), hex: ID } } }
	}),
	'urd.view.v1.View/Changesets': () => ({
		message: ChangesetsResponseSchema,
		value: {
			changesets: [{ changeset: { id: { value: bytesOf(ID), hex: ID }, message: 'Add regions' } }]
		}
	}),
	'urd.view.v1.View/History': () => ({ message: HistoryResponseSchema, value: {} }),
	'urd.repo.v1.Repo/Refs': () => ({ message: RefsResponseSchema, value: {} }),
	'urd.repo.v1.Repo/Tag': () => ({ message: TagResponseSchema, value: {} }),
	'urd.repo.v1.Repo/TagChangesets': () => ({ message: TagChangesetsResponseSchema, value: {} }),
	'urd.regions.v1.Regions/List': () => ({ message: ListResponseSchema, value: { regions } }),
	'urd.repo.v1.Repo/Caller': () => ({ message: CallerResponseSchema, value: { user: 'forge' } }),
	'urd.repo.v1.Repo/Entry': (body) => {
		const { path } = fromBinary(EntryRequestSchema, body);
		const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
		const entry = entriesOf(dir).find((e) => e.name === path.slice(path.lastIndexOf('/') + 1));
		return { message: EntryResponseSchema, value: { entry } };
	},
	'urd.repo.v1.Repo/ListDir': (body) => {
		const { dir } = fromBinary(ListDirRequestSchema, body);
		return {
			message: ListDirResponseSchema,
			value: { listing: { entries: entriesOf(dir ?? ''), more: false } }
		};
	},
	'urd.repo.v1.Repo/HasContents': (body) => {
		const { ids, region } = fromBinary(HasContentsRequestSchema, body);
		return (
			check(region) ?? {
				message: HasContentsResponseSchema,
				value: { held: ids.map((id) => regionOfContent(id) === (region ?? null)) }
			}
		);
	},
	'urd.repo.v1.Repo/ReadContent': (body) => {
		const { id, region } = fromBinary(ReadContentRequestSchema, body);
		const path = pathOf(id);
		const held = path !== undefined && regionOfContent(id) === (region ?? null);
		return (
			check(region) ?? {
				message: ReadContentResponseSchema,
				value: { content: held ? Buffer.from(files[path].contents) : undefined }
			}
		);
	}
};

let server: Http2Server;
const sessions: Http2Session[] = [];
let folder: string;

beforeAll(async () => {
	server = createServer((request, response) => {
		const chunks: Buffer[] = [];
		request.on('data', (chunk: Buffer) => chunks.push(chunk));
		request.on('end', () => {
			const body = Buffer.concat(chunks);
			const method = (request.url ?? '').replace(/^\/fixture\//, '');
			calls.push({ method, body });
			const answer = answers[method]?.(body);
			if (answer === undefined) {
				response.writeHead(404, { 'content-type': 'application/json' });
				response.end(JSON.stringify({ code: 'unimplemented', message: method }));
			} else if ('denied' in answer) {
				const detail = create(RepoErrorSchema, {
					error: {
						case: 'refused',
						value: { refusal: { case: 'notReader', value: answer.denied } }
					}
				});
				response.writeHead(403, { 'content-type': 'application/json' });
				response.end(
					JSON.stringify({
						code: 'permission_denied',
						message: `not a reader of the region ${answer.denied}`,
						details: [
							{
								type: 'urd.repo.v1.RepoError',
								value: Buffer.from(toBinary(RepoErrorSchema, detail)).toString('base64')
							}
						]
					})
				);
			} else {
				const schema = answer.message as GenMessage<never>;
				response.writeHead(200, { 'content-type': 'application/proto' });
				response.end(Buffer.from(toBinary(schema, create(schema, answer.value as never))));
			}
		});
	});
	server.on('session', (session) => sessions.push(session));
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	const address = server.address();
	if (address === null || typeof address === 'string') throw new Error('no port');

	folder = mkdtempSync(join(tmpdir(), 'forge-pages-test-'));
	writeFileSync(
		join(folder, 'forge.config.json'),
		JSON.stringify({
			server: `http://127.0.0.1:${address.port}`,
			token: 'a-read-token',
			repositories: [{ name: 'fixture' }]
		})
	);
	vi.stubEnv('FORGE_CONFIG', join(folder, 'forge.config.json'));
	vi.resetModules();
});

afterAll(async () => {
	vi.unstubAllEnvs();
	rmSync(folder, { recursive: true, force: true });
	for (const session of sessions) session.destroy();
	await new Promise<void>((done) => server.close(() => done()));
});

beforeEach(() => {
	calls = [];
});

const at = (path: string, view: 'tree' | 'blob' | 'raw' = 'blob') => ({
	repo: 'fixture',
	view,
	rev: 'main',
	path
});

/** The regions the reads of contents were asked in, in their order. */
function readsOf(method: 'ReadContent' | 'HasContents'): (string | null)[] {
	const schema = method === 'ReadContent' ? ReadContentRequestSchema : HasContentsRequestSchema;
	return calls
		.filter((call) => call.method === `urd.repo.v1.Repo/${method}`)
		.map((call) => fromBinary(schema, call.body).region ?? null);
}

describe('a file of a region the forge does not read', () => {
	it('has a page that names the region, with its path, size and id from the tree, and no bytes', async () => {
		const { blob } = await import('./pages');
		const page = await blob(at('vault/key.txt'));
		expect(page.file).toEqual({
			path: 'vault/key.txt',
			kind: 'file',
			size: 8,
			content: '05'.repeat(32),
			display: { kind: 'restricted', region: 'vault', folder: 'vault' }
		});
		expect(JSON.stringify(page)).not.toContain('the key');
		// Its contents were never asked for in the public namespace.
		expect(readsOf('ReadContent')).not.toContain(null);
	});

	it('is restricted even when its page would not read it: an image', async () => {
		const { blob } = await import('./pages');
		const page = await blob(at('vault/logo.png'));
		expect(page.file.display).toEqual({ kind: 'restricted', region: 'vault', folder: 'vault' });
	});

	it('has its raw bytes refused with 403', async () => {
		const { raw } = await import('./pages');
		const refused: unknown = await raw(at('vault/key.txt', 'raw')).catch((e: unknown) => e);
		expect(refused).toMatchObject({ status: 403 });
		expect((refused as { body: { message: string } }).body.message).toContain(
			'restricted region vault'
		);
		expect(readsOf('ReadContent')).toEqual([]);
	});
});

describe('a file of a region the forge reads', () => {
	it('is read in the namespace of its region, and shown', async () => {
		const { blob } = await import('./pages');
		const page = await blob(at('shared/notes.txt'));
		expect(page.file.display).toMatchObject({ kind: 'code' });
		expect(JSON.stringify(page.file.display)).toContain('shared notes');
		expect(readsOf('ReadContent')).toEqual(['shared']);
	});

	it('has its raw bytes served', async () => {
		const { raw } = await import('./pages');
		const file = await raw(at('shared/notes.txt', 'raw'));
		expect(Buffer.from(file.content).toString()).toBe('shared notes\n');
	});
});

describe('a public file', () => {
	it('is read in the public namespace, as before regions', async () => {
		const { blob } = await import('./pages');
		const page = await blob(at('README.md'));
		expect(page.file.display).toMatchObject({ kind: 'code' });
		expect(readsOf('ReadContent')).toEqual([null]);
		expect(readsOf('HasContents')).toEqual([]);
	});
});

describe('a listing', () => {
	it('marks the folder of a region the forge does not read, and no other', async () => {
		const { tree } = await import('./pages');
		const page = await tree(at('', 'tree'), null);
		const marks = Object.fromEntries(page.entries.map((e) => [e.name, e.restricted]));
		expect(marks).toEqual({ shared: null, vault: 'vault', 'README.md': null });
		expect(page.restricted).toBeNull();
	});

	it('of a folder the forge does not read says so, and leaves its README unread', async () => {
		const { tree } = await import('./pages');
		const page = await tree(at('vault', 'tree'), null);
		expect(page.restricted).toEqual({ region: 'vault', folder: 'vault' });
		expect(page.entries.map((e) => e.name)).toEqual(['README.md', 'key.txt', 'logo.png']);
		expect(page.readme).toBeNull();
	});

	it('of a folder the forge reads renders its README, read in the region', async () => {
		const { tree } = await import('./pages');
		const page = await tree(at('shared', 'tree'), null);
		expect(page.restricted).toBeNull();
		expect(page.readme?.html).toContain('Read by the forge.');
		expect(readsOf('ReadContent')).toEqual(['shared']);
	});

	it('of a repository home marks the same folders', async () => {
		const { home } = await import('./pages');
		const page = await home('fixture');
		if (page.empty) throw new Error('the home has no history');
		expect(page.entries.find((e) => e.name === 'vault')?.restricted).toBe('vault');
		expect(page.entries.find((e) => e.name === 'shared')?.restricted).toBeNull();
	});
});
