import {
	createServer,
	type Http2Server,
	type Http2Session,
	type IncomingHttpHeaders
} from 'node:http2';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { create } from '@bufbuild/protobuf';
import { Code, ConnectError } from '@connectrpc/connect';
import { RepoErrorSchema } from '../gen/urd/repo/v1/error_pb.js';

// A server that records what each call sends, and answers every call with an error: the
// forge's clients are tested against what they put on the wire.
interface Seen {
	path: string;
	headers: IncomingHttpHeaders;
	body: Buffer;
}

let server: Http2Server;
const sessions: Http2Session[] = [];
let seen: Seen[] = [];
let folder: string;

beforeAll(async () => {
	server = createServer((request, response) => {
		const chunks: Buffer[] = [];
		request.on('data', (chunk: Buffer) => chunks.push(chunk));
		request.on('end', () => {
			seen.push({ path: request.url, headers: request.headers, body: Buffer.concat(chunks) });
			// The repository `old` is served by a server older than regions.
			const code = request.url.startsWith('/old/') ? 'unimplemented' : 'not_found';
			response.writeHead(404, { 'content-type': 'application/json' });
			response.end(JSON.stringify({ code, message: 'nothing here' }));
		});
	});
	server.on('session', (session) => sessions.push(session));
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	const address = server.address();
	if (address === null || typeof address === 'string') throw new Error('no port');

	folder = mkdtempSync(join(tmpdir(), 'forge-urd-test-'));
	writeFileSync(join(folder, 'token'), 'a-read-token\n');
	writeFileSync(
		join(folder, 'forge.config.json'),
		JSON.stringify({
			server: `http://127.0.0.1:${address.port}`,
			tokenFile: 'token',
			repositories: [{ name: 'team/app' }]
		})
	);
	vi.stubEnv('FORGE_CONFIG', join(folder, 'forge.config.json'));
	vi.resetModules();
});

afterAll(async () => {
	vi.unstubAllEnvs();
	rmSync(folder, { recursive: true, force: true });
	// The clients keep their connection open while idle: the server closes it.
	for (const session of sessions) session.destroy();
	await new Promise<void>((done) => server.close(() => done()));
});

describe('clients', () => {
	it('send the token, the declared length, and the repository in the path', async () => {
		seen = [];
		const { clients } = await import('./urd');
		const { view } = clients('team/app');
		const error = await view.resolve({ revision: 'ref#main' }).catch((e: unknown) => e);
		expect(error).toBeInstanceOf(ConnectError);
		expect((error as ConnectError).code).toBe(Code.NotFound);

		expect(seen).toHaveLength(1);
		const [call] = seen;
		expect(call.path).toBe('/team/app/urd.view.v1.View/Resolve');
		expect(call.headers['authorization']).toBe('Bearer a-read-token');
		expect(call.headers['content-type']).toBe('application/proto');
		expect(call.headers['content-length']).toBe(String(call.body.length));
		expect(call.body.length).toBeGreaterThan(0);
	});

	it('are made once per repository', async () => {
		const { clients } = await import('./urd');
		expect(clients('team/app')).toBe(clients('team/app'));
	});

	it('read the map of the regions and who the server takes the forge for', async () => {
		seen = [];
		const { callerOf, clients, regionsOf } = await import('./urd');
		const c = clients('team/app');
		// A repository the server lacks is still not found.
		await expect(regionsOf(c)).rejects.toMatchObject({ code: Code.NotFound });
		await expect(callerOf(c)).rejects.toMatchObject({ code: Code.NotFound });
		expect(seen.map((call) => call.path)).toEqual([
			'/team/app/urd.regions.v1.Regions/List',
			'/team/app/urd.repo.v1.Repo/Caller'
		]);
	});

	it('take a server older than regions for one with no region and no user', async () => {
		const { callerOf, clients, regionsOf } = await import('./urd');
		const c = clients('old');
		expect(await regionsOf(c)).toEqual([]);
		expect(await callerOf(c)).toBeNull();
	});
});

/** A read the server denies: the forge's user does not read the region `region`. */
function denial(region: string): ConnectError {
	return new ConnectError('not a reader', Code.PermissionDenied, undefined, [
		{
			desc: RepoErrorSchema,
			value: create(RepoErrorSchema, {
				error: { case: 'refused', value: { refusal: { case: 'notReader', value: region } } }
			})
		}
	]);
}

describe('deniedRegion', () => {
	it('names the region of a read the server denies', async () => {
		const { deniedRegion } = await import('./urd');
		expect(deniedRegion(denial('vault'))).toBe('vault');
	});

	it('names none for another failure, a refused token included', async () => {
		const { deniedRegion } = await import('./urd');
		expect(deniedRegion(new ConnectError('no', Code.PermissionDenied))).toBeNull();
		expect(deniedRegion(new ConnectError('no', Code.NotFound))).toBeNull();
		expect(deniedRegion(new Error('boom'))).toBeNull();
	});
});

describe('failure', () => {
	it('says a repository the server lacks is not found', async () => {
		const { failure } = await import('./urd');
		const result = failure(new ConnectError('no', Code.NotFound), 'team/app');
		expect(result).toEqual({
			status: 404,
			message: 'The server has no repository named team/app.'
		});
	});

	it('refuses the contents of a region the forge does not read, and names it', async () => {
		const { failure } = await import('./urd');
		expect(failure(denial('vault'), 'team/app')).toEqual({
			status: 403,
			message: 'This is in the restricted region vault, whose contents the forge does not read.'
		});
	});

	it('says a refused token is the configuration to check', async () => {
		const { failure } = await import('./urd');
		const result = failure(new ConnectError('no', Code.Unauthenticated), 'team/app');
		expect(result.status).toBe(502);
		expect(result.message).toContain("refused the forge's token");
	});

	it('names the server it cannot reach', async () => {
		const { failure } = await import('./urd');
		const { config } = await import('./config');
		const result = failure(new ConnectError('down', Code.Unavailable), 'team/app');
		expect(result).toEqual({
			status: 502,
			message: `The forge can't reach the Urd server at ${config().server}.`
		});
	});

	it('takes what is not a call error for a failure of the forge', async () => {
		const { failure } = await import('./urd');
		expect(failure(new Error('boom'), 'team/app').status).toBe(500);
	});
});
