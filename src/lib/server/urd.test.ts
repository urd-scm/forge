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
import { Code, ConnectError } from '@connectrpc/connect';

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
			response.writeHead(404, { 'content-type': 'application/json' });
			response.end(JSON.stringify({ code: 'not_found', message: 'nothing here' }));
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
