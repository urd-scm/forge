import { describe, expect, it } from 'vitest';
import { renderMarkdown, resolveLink } from './markdown';

const at = { repo: 'urd', rev: 'main', dir: 'manual' };
const render = (source: string) => renderMarkdown(source, at);

describe('a README rendered', () => {
	it('renders ordinary Markdown', () => {
		const html = render('# Title\n\nSome *text* and `code`.\n\n- one\n- two\n');
		expect(html).toContain('<h1 id="md-title">Title</h1>');
		expect(html).toContain('<em>text</em>');
		expect(html).toContain('<code>code</code>');
		expect(html).toContain('<li>one</li>');
	});

	it('writes raw HTML as text, never as HTML', () => {
		const html = render(
			'<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\nInline <b onclick="x()">b</b> <iframe src="https://evil.example"></iframe>'
		);
		expect(html).not.toMatch(/<script/i);
		expect(html).not.toMatch(/<img/i);
		expect(html).not.toMatch(/<b[ >]/i);
		expect(html).not.toMatch(/<iframe/i);
		expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
	});

	it('drops links and images to dangerous schemes', () => {
		for (const source of [
			'[x](javascript:alert(1))',
			'[x](JAVASCRIPT:alert(1))',
			'[x](jav&#x61;script:alert(1))',
			'[x](  javascript:alert(1))',
			'<javascript:alert(1)>',
			'[x](vbscript:msgbox(1))',
			'[x](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)',
			'![x](javascript:alert(1))',
			'[x](file:///etc/passwd)'
		]) {
			const html = render(source);
			expect(html, source).not.toMatch(/href="\s*(javascript|vbscript|data|file):/i);
			expect(html, source).not.toMatch(/src="\s*(javascript|vbscript|data|file):/i);
		}
	});

	it('keeps outside links, marked as such', () => {
		const html = render('[site](https://example.com/a?b=1&c=2)');
		expect(html).toContain('href="https://example.com/a?b=1&amp;c=2"');
		expect(html).toContain('rel="nofollow noopener noreferrer"');
	});

	it('links paths of the repository to its pages at the same revision', () => {
		expect(render('[guide](guide.md)')).toContain('href="/urd/blob/main/manual/guide.md"');
		expect(render('[src](../src/main.rs#L3)')).toContain('href="/urd/blob/main/src/main.rs#L3"');
		expect(render('[top](/README.md)')).toContain('href="/urd/blob/main/README.md"');
		expect(render('[dir](../src/)')).toContain('href="/urd/tree/main/src"');
		expect(render('[a b](my%20file.txt)')).toContain('href="/urd/blob/main/manual/my%20file.txt"');
	});

	it('shows images of the repository from their raw bytes', () => {
		expect(render('![logo](img/logo.png)')).toContain('src="/urd/raw/main/manual/img/logo.png"');
	});

	it('shows outside images as links, since the page loads nothing from elsewhere', () => {
		const html = render('![badge](https://img.example/badge.svg)');
		expect(html).not.toContain('<img');
		expect(html).toContain('href="https://img.example/badge.svg"');
		expect(html).toContain('badge');
	});

	it('keeps anchors within the page', () => {
		expect(render('[see](#usage)')).toContain('href="#md-usage"');
	});

	it('aligns table columns with classes, not inline styles', () => {
		const html = render('| a | b |\n|:--|--:|\n| 1 | 2 |\n');
		expect(html).toContain('<table>');
		expect(html).not.toContain('style=');
		expect(html).toContain('class="align-right"');
	});

	it('gives headings ids that stay out of the way of the page', () => {
		const html = render('## Getting started\n\n## Getting started\n\n## <b>x</b> & y');
		expect(html).toContain('id="md-getting-started"');
		expect(html).toContain('id="md-getting-started-1"');
		expect(html).toContain('id="md-b-x-b-y"');
	});

	it('does not link a path out of the repository', () => {
		expect(render('[up](../../../etc/passwd)')).not.toContain('href="/urd/blob/main/../');
	});
});

describe('relative links', () => {
	it('resolves against the directory of the README', () => {
		expect(resolveLink('a.md', 'manual')).toEqual({ path: 'manual/a.md', dir: false, hash: '' });
		expect(resolveLink('./a/b/', 'manual')).toEqual({ path: 'manual/a/b', dir: true, hash: '' });
		expect(resolveLink('../x#frag', 'manual/sub')).toEqual({
			path: 'manual/x',
			dir: false,
			hash: '#frag'
		});
		expect(resolveLink('/x', 'manual')).toEqual({ path: 'x', dir: false, hash: '' });
		expect(resolveLink('..', 'manual')).toEqual({ path: '', dir: true, hash: '' });
		expect(resolveLink('../..', 'manual')).toBeNull();
		expect(resolveLink('a?b=1', '')).toEqual({ path: 'a', dir: false, hash: '' });
		expect(resolveLink('%zz', '')).toBeNull();
	});
});
