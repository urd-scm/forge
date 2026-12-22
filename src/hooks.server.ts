/**
 * What every response of the forge goes through: the reader's colour scheme, the raw
 * bytes of files, and the headers that keep untrusted content inert.
 */

import { isHttpError } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { dev } from '$app/env';
import { isBinary } from '#lib/content.ts';
import { imageType } from '#lib/language.ts';
import { parseLocation } from '#lib/paths.ts';
import { config } from '#lib/server/config.ts';
import { compressed } from '#lib/server/compress.ts';
import { raw } from '#lib/server/pages.ts';

/**
 * The policy of every page. The forge sends no script at all: pages are rendered on the
 * server and work without one. Styles, fonts and images come from the forge only (an image
 * of a README from elsewhere is shown as a link), and no page may be framed.
 */
export const PAGE_POLICY = [
	"default-src 'none'",
	"script-src 'none'",
	"style-src 'self'",
	"img-src 'self' data:",
	"font-src 'self'",
	"form-action 'self'",
	"base-uri 'none'",
	"frame-ancestors 'none'"
].join('; ');

/**
 * The policy of a file's raw bytes: whatever they are, nothing in them runs, even an SVG or
 * an HTML file opened on its own.
 */
export const RAW_POLICY =
	"default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox";

const COMMON_HEADERS: Record<string, string> = {
	'x-content-type-options': 'nosniff',
	'referrer-policy': 'same-origin',
	'cross-origin-opener-policy': 'same-origin',
	'cross-origin-resource-policy': 'same-origin',
	'permissions-policy': 'camera=(), microphone=(), geolocation=()'
};

function setHeaders(response: Response, policy: string): Response {
	// Responses of fetch and of redirects may have immutable headers: copy them if so.
	let result = response;
	try {
		result.headers.set('x-content-type-options', 'nosniff');
	} catch {
		result = new Response(response.body, response);
	}
	for (const [name, value] of Object.entries(COMMON_HEADERS)) result.headers.set(name, value);
	if (!dev || policy === RAW_POLICY) result.headers.set('content-security-policy', policy);
	return result;
}

/** The raw bytes of a file, served so that nothing in them runs. */
async function serveRaw(location: Parameters<typeof raw>[0], request: Request): Promise<Response> {
	let file: Awaited<ReturnType<typeof raw>>;
	try {
		file = await raw(location);
	} catch (thrown) {
		if (isHttpError(thrown)) {
			return new Response(thrown.body.message + '\n', {
				status: thrown.status,
				headers: { 'content-type': 'text/plain; charset=utf-8' }
			});
		}
		throw thrown;
	}
	const etag = `"${file.id}"`;
	const headers: Record<string, string> = {
		etag,
		'cache-control': file.immutable ? 'public, max-age=31536000, immutable' : 'no-cache'
	};
	const image = file.kind === 'link' ? null : imageType(location.path);
	if (image) {
		headers['content-type'] = image;
	} else if (isBinary(file.content)) {
		const name = location.path.slice(location.path.lastIndexOf('/') + 1);
		headers['content-type'] = 'application/octet-stream';
		headers['content-disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(name)}`;
	} else {
		headers['content-type'] = 'text/plain; charset=utf-8';
	}
	// A compressed answer carries the tag weakened (W/"…"): it names the same bytes.
	const asked = (request.headers.get('if-none-match') ?? '').split(',').map((t) => t.trim());
	if (asked.includes(etag) || asked.includes(`W/${etag}`) || asked.includes('*')) {
		return new Response(null, { status: 304, headers });
	}
	return new Response(file.content as Uint8Array<ArrayBuffer>, { headers });
}

export const handle: Handle = async ({ event, resolve }) => {
	const theme = event.cookies.get('theme');
	event.locals.theme = theme === 'light' || theme === 'dark' ? theme : null;

	const accepted = event.request.headers.get('accept-encoding');
	if (event.request.method === 'GET' || event.request.method === 'HEAD') {
		const location = parseLocation(
			event.url.pathname,
			config().repositories.map((r) => r.name)
		);
		if (location?.view === 'raw') {
			const response = setHeaders(await serveRaw(location, event.request), RAW_POLICY);
			return compressed(response, event.request.method, accepted);
		}
	}

	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%forge.theme%', event.locals.theme ?? 'system')
	});
	return compressed(setHeaders(response, PAGE_POLICY), event.request.method, accepted);
};
