/**
 * The forge's way to Urd: Connect clients of a repository's services on the configured
 * server, and what a failed call means for a page.
 *
 * Every call goes from the forge's server, over one HTTP/2 connection to `urdd`, in
 * Connect's binary format. The token of the configuration rides on each call as
 * `Authorization: Bearer`; no call is made from a browser, so the token never reaches one.
 */

import {
	Code,
	ConnectError,
	createClient,
	type Client,
	type Interceptor
} from '@connectrpc/connect';
import { createConnectTransport, Http2SessionManager } from '@connectrpc/connect-node';
import { toBinary } from '@bufbuild/protobuf';
import { RepoErrorSchema } from '../gen/urd/repo/v1/error_pb.js';
import { Repo } from '../gen/urd/repo/v1/repo_pb.js';
import { View } from '../gen/urd/view/v1/view_pb.js';
import { toHex } from '../hex';
import { config } from './config';

/** The clients of one repository's services. */
export interface Clients {
	/** `urd.repo.v1.Repo`: listings, contents, refs and tags. */
	repo: Client<typeof Repo>;
	/** `urd.view.v1.View`: changesets and history decoded, diffs, revisions resolved. */
	view: Client<typeof View>;
}

/** The longest a call may take before the page gives up on it. */
const CALL_TIMEOUT_MS = 15_000;

/**
 * Declares the length of each request. `urdd` counts a request that declares none as the
 * largest a request may be (about 129 MiB) against the bytes it reads at once (512 MiB by
 * default), so without it no more than three calls of the forge, which declares none over
 * HTTP/2, would be in flight together. A unary request in Connect's binary format, without
 * compression, is the message's bytes.
 */
const declareLength: Interceptor = (next) => (request) => {
	if (!request.stream) {
		const length = toBinary(request.method.input, request.message).byteLength;
		request.header.set('content-length', String(length));
	}
	return next(request);
};

let sessions: Http2SessionManager | null = null;
const byRepo = new Map<string, Clients>();

/** The clients of a configured repository. */
export function clients(repo: string): Clients {
	let found = byRepo.get(repo);
	if (found) return found;
	const { server, token } = config();
	sessions ??= new Http2SessionManager(server, {
		pingIntervalMs: 30_000,
		idleConnectionTimeoutMs: 60_000
	});
	const interceptors: Interceptor[] = [declareLength];
	if (token !== null) {
		interceptors.push((next) => (request) => {
			request.header.set('authorization', `Bearer ${token}`);
			return next(request);
		});
	}
	const transport = createConnectTransport({
		baseUrl: `${server}/${repo}`,
		httpVersion: '2',
		sessionManager: sessions,
		useBinaryFormat: true,
		defaultTimeoutMs: CALL_TIMEOUT_MS,
		interceptors
	});
	found = { repo: createClient(Repo, transport), view: createClient(View, transport) };
	byRepo.set(repo, found);
	return found;
}

/** What a failed call means for a page: its status, and what to tell the reader. */
export interface Failure {
	status: number;
	message: string;
}

/** The page a failed call leads to. */
export function failure(error: unknown, repo: string): Failure {
	if (!(error instanceof ConnectError)) {
		return { status: 500, message: 'The forge failed to read the repository.' };
	}
	const detail = error.findDetails(RepoErrorSchema)[0];
	switch (error.code) {
		case Code.NotFound:
			if (detail?.error.case === 'unknown') {
				return {
					status: 404,
					message: `The repository does not know the changeset ${toHex(detail.error.value)}.`
				};
			}
			return { status: 404, message: `The server has no repository named ${repo}.` };
		case Code.InvalidArgument:
		case Code.FailedPrecondition:
			return { status: 404, message: 'Urd does not take this path or revision.' };
		case Code.Unauthenticated:
		case Code.PermissionDenied:
			return {
				status: 502,
				message: "The Urd server refused the forge's token. Check the forge's configuration."
			};
		case Code.DeadlineExceeded:
			return { status: 504, message: 'The Urd server took too long to answer. Try again.' };
		case Code.ResourceExhausted:
			return { status: 503, message: 'The Urd server is busy. Try again in a moment.' };
		case Code.DataLoss:
			return {
				status: 500,
				message: 'Something the repository stores is damaged; the server says so.'
			};
		case Code.Unavailable:
			if (detail) {
				return {
					status: 503,
					message: 'A store of the Urd server failed or is busy. Try again.'
				};
			}
			return {
				status: 502,
				message: `The forge can't reach the Urd server at ${config().server}.`
			};
		default:
			return { status: 502, message: `The Urd server failed: ${error.rawMessage}` };
	}
}
