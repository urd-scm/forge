import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { acceptsGzip, compressed } from './compress';

describe('acceptsGzip', () => {
	it('reads gzip in the list of encodings, whatever its case and place', () => {
		expect(acceptsGzip('gzip')).toBe(true);
		expect(acceptsGzip('br, GZIP;q=0.5, deflate')).toBe(true);
		expect(acceptsGzip('*')).toBe(true);
	});

	it('refuses gzip given a weight of zero, or not named', () => {
		expect(acceptsGzip('gzip;q=0')).toBe(false);
		expect(acceptsGzip('gzip; q=0.000')).toBe(false);
		expect(acceptsGzip('br, deflate')).toBe(false);
		expect(acceptsGzip('identity')).toBe(false);
		expect(acceptsGzip('*;q=0')).toBe(false);
		expect(acceptsGzip('')).toBe(false);
		expect(acceptsGzip(null)).toBe(false);
	});

	it('takes gzip named with a weight even when every other encoding is refused', () => {
		expect(acceptsGzip('*;q=0, gzip;q=0.1')).toBe(true);
	});
});

function page(body: string, init: ResponseInit = {}): Response {
	return new Response(body, {
		status: 200,
		headers: { 'content-type': 'text/html; charset=utf-8' },
		...init
	});
}

describe('compressed', () => {
	it('compresses a page with gzip, says so, and that it depends on what was accepted', async () => {
		const body = '<p>hello</p>'.repeat(500);
		const response = compressed(page(body), 'GET', 'gzip, br');
		expect(response.headers.get('content-encoding')).toBe('gzip');
		expect(response.headers.get('vary')).toBe('accept-encoding');
		expect(response.headers.get('content-length')).toBeNull();
		const bytes = Buffer.from(await response.arrayBuffer());
		expect(bytes.length).toBeLessThan(body.length / 10);
		expect(gunzipSync(bytes).toString()).toBe(body);
	});

	it('weakens the entity tag: the compressed bytes are not the bytes it named', () => {
		const text = new Response('x'.repeat(4000), {
			headers: { 'content-type': 'text/plain', etag: '"abc"' }
		});
		expect(compressed(text, 'GET', 'gzip').headers.get('etag')).toBe('W/"abc"');
	});

	it('compresses plain text too', () => {
		const text = new Response('x'.repeat(4000), {
			headers: { 'content-type': 'text/plain; charset=utf-8' }
		});
		expect(compressed(text, 'GET', 'gzip').headers.get('content-encoding')).toBe('gzip');
	});

	it('leaves alone what gains nothing or must not change', () => {
		const leave = (response: Response, method = 'GET', accept = 'gzip') =>
			compressed(response, method, accept) === response;
		expect(leave(page('x'.repeat(4000)), 'GET', 'br')).toBe(true);
		expect(leave(page('x'.repeat(4000)), 'HEAD')).toBe(true);
		expect(leave(new Response(null, { status: 304 }))).toBe(true);
		expect(leave(new Response(null, { status: 303, headers: { location: '/' } }))).toBe(true);
		expect(
			leave(new Response(new Uint8Array(4000), { headers: { 'content-type': 'image/png' } }))
		).toBe(true);
		expect(
			leave(
				page('x'.repeat(4000), {
					headers: { 'content-type': 'text/html', 'content-encoding': 'br' }
				})
			)
		).toBe(true);
	});
});
