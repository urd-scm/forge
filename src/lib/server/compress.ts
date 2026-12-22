/**
 * Pages and text compressed with gzip for the browsers that take it: a page of code or of a
 * diff is mostly repeated markup, a tenth of its size once compressed. A proxy in front of
 * the forge leaves a response that is already compressed as it is.
 */

/** The weight a list of encodings (`Accept-Encoding`) gives gzip: 0 if none. */
function gzipWeight(header: string): number {
	let named: number | null = null;
	let any: number | null = null;
	for (const item of header.split(',')) {
		const [name, ...params] = item.split(';').map((part) => part.trim().toLowerCase());
		let weight = 1;
		for (const param of params) {
			const match = /^q\s*=\s*([0-9.]+)$/.exec(param);
			if (match) weight = Number(match[1]);
		}
		if (name === 'gzip' || name === 'x-gzip') named = weight;
		else if (name === '*') any = weight;
	}
	return named ?? any ?? 0;
}

/** Whether a request's `Accept-Encoding` takes gzip. */
export function acceptsGzip(header: string | null): boolean {
	return header !== null && gzipWeight(header) > 0;
}

const COMPRESSIBLE = /^(text\/|application\/(json|javascript)|image\/svg\+xml)/;

/**
 * The response compressed with gzip, if the request takes it and compressing gains
 * something: a body of text, not already encoded, to a GET. Otherwise the response itself.
 */
export function compressed(response: Response, method: string, accept: string | null): Response {
	if (method !== 'GET' || response.status !== 200 || response.body === null) return response;
	if (response.headers.has('content-encoding')) return response;
	if (!COMPRESSIBLE.test(response.headers.get('content-type') ?? '')) return response;
	if (!acceptsGzip(accept)) return response;
	const headers = new Headers(response.headers);
	headers.set('content-encoding', 'gzip');
	headers.delete('content-length');
	const etag = headers.get('etag');
	if (etag && !etag.startsWith('W/')) headers.set('etag', `W/${etag}`);
	const vary = headers.get('vary');
	headers.set('vary', vary ? `${vary}, accept-encoding` : 'accept-encoding');
	return new Response(response.body.pipeThrough(new CompressionStream('gzip')), {
		status: response.status,
		statusText: response.statusText,
		headers
	});
}
