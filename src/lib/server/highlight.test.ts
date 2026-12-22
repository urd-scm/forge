import { describe, expect, it } from 'vitest';
import { highlight, plainLines } from './highlight';

describe('highlighted code', () => {
	it('gives one line of HTML for each line of the file', async () => {
		const lines = await highlight('fn main() {\n    let x = 1;\n}\n', 'rust');
		expect(lines).toHaveLength(3);
		expect(lines[0]).toMatch(/<span class="tk-[a-z-]+">fn<\/span>/);
	});

	it('colours with classes only: no inline style, which the page policy forbids', async () => {
		const lines = await highlight('const a = "x"; // note\n', 'typescript');
		const html = lines.join('\n');
		expect(html).not.toContain('style=');
		expect(html).toMatch(/class="tk-string/);
		expect(html).toMatch(/class="tk-comment/);
	});

	it('escapes what the code holds', async () => {
		const source =
			'const s = "</span><script>alert(1)</script>";\n// <img src=x onerror=alert(1)> & &amp;\n';
		for (const lines of [await highlight(source, 'typescript'), plainLines(source)]) {
			const html = lines.join('\n');
			expect(html).not.toContain('<script');
			expect(html).not.toContain('<img');
			expect(html).toContain('&lt;script&gt;');
			expect(html).toContain('&amp;amp;');
		}
	});

	it('gives plain lines for a language it does not know', async () => {
		expect(await highlight('a < b\n', null)).toEqual(['a &lt; b']);
	});

	it('keeps empty lines and a last line without a newline', async () => {
		expect(plainLines('a\n\nb')).toEqual(['a', '', 'b']);
		expect(await highlight('a\n\nb', 'rust')).toHaveLength(3);
	});
});
