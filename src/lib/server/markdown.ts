/**
 * READMEs rendered safely.
 *
 * A README is written by anyone who can write to a repository, and read by everyone who
 * opens it: it is untrusted. So:
 *
 * - Raw HTML is never HTML: markdown-it runs with `html: false`, which writes it as text.
 * - Links go only to `http`, `https`, `mailto`, the page itself (`#…`) or the repository;
 *   markdown-it already drops `javascript:`, `vbscript:`, `file:` and `data:` (but for
 *   images), and the forge drops every other scheme.
 * - A relative link goes to the forge's page of that path at the same revision, an image of
 *   the repository to its raw bytes. An image from elsewhere becomes a link: the page loads
 *   nothing from other sites (its Content-Security-Policy says so too).
 * - Headings get ids prefixed with `md-`, so a README can't name an element of the page.
 * - Table alignment is a class, not an inline style, which the page's policy forbids.
 * - Last, the HTML goes through sanitize-html with a list of the tags and attributes
 *   Markdown makes: whatever the steps above miss, it drops.
 */

import MarkdownIt, { type MarkdownIt as Renderer, type Token } from 'markdown-it';
import sanitizeHtml from 'sanitize-html';
import { href } from '../paths';

/** Where a README is: its repository, the revision it is read at, and its directory. */
export interface Place {
	repo: string;
	rev: string;
	/** The directory that holds the README; empty for the root. */
	dir: string;
}

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const OUTSIDE = /^(https?:|mailto:)/i;

/**
 * A relative link resolved against a directory: the path it names, whether it names a
 * directory, and its fragment. Null if it leaves the repository or does not decode.
 */
export function resolveLink(
	link: string,
	dir: string
): { path: string; dir: boolean; hash: string } | null {
	const hashAt = link.indexOf('#');
	const hash = hashAt < 0 ? '' : link.slice(hashAt);
	let rest = hashAt < 0 ? link : link.slice(0, hashAt);
	const queryAt = rest.indexOf('?');
	if (queryAt >= 0) rest = rest.slice(0, queryAt);
	let decoded: string;
	try {
		decoded = decodeURIComponent(rest);
	} catch {
		return null;
	}
	if (decoded.includes('\u0000')) return null;
	const absolute = decoded.startsWith('/');
	const stack = absolute || dir === '' ? [] : dir.split('/');
	const parts = decoded.split('/');
	let isDir = false;
	parts.forEach((part, i) => {
		const last = i === parts.length - 1;
		isDir = last && (part === '' || part === '.' || part === '..');
	});
	for (const part of parts) {
		if (part === '' || part === '.') continue;
		if (part === '..') {
			if (stack.length === 0) return null;
			stack.pop();
			continue;
		}
		stack.push(part);
	}
	return { path: stack.join('/'), dir: isDir || stack.length === 0, hash };
}

/** The id of a heading, from its text. */
function slug(text: string): string {
	return text
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, '-')
		.replace(/^-+|-+$/g, '');
}

/** The text of an inline token's children, as written. */
function inlineText(token: Token | undefined): string {
	if (!token?.children) return '';
	return token.children
		.filter((child) => child.type === 'text' || child.type === 'code_inline')
		.map((child) => child.content)
		.join('');
}

function makeRenderer(): Renderer {
	const md = MarkdownIt({ html: false, linkify: true, typographer: false });

	md.core.ruler.push('forge', (state) => {
		const place = (state.env as { place: Place }).place;
		const used = new Map<string, number>();
		const tokens = state.tokens;
		for (let i = 0; i < tokens.length; i++) {
			const token = tokens[i];
			if (token.type === 'heading_open') {
				const base = slug(inlineText(tokens[i + 1])) || 'section';
				const count = used.get(base) ?? 0;
				used.set(base, count + 1);
				token.attrSet('id', `md-${count === 0 ? base : `${base}-${count}`}`);
			}
			if (token.type === 'th_open' || token.type === 'td_open') {
				const style = attr(token, 'style');
				if (style) {
					const align = /text-align:(left|right|center)/.exec(style)?.[1];
					token.attrs = (token.attrs ?? []).filter(([name]) => name !== 'style');
					if (align) token.attrSet('class', `align-${align}`);
				}
			}
			for (const child of token.children ?? []) {
				if (child.type === 'link_open') rewriteLink(child, place);
				if (child.type === 'image') rewriteImage(child, place);
			}
		}
	});

	md.renderer.rules.image = (tokens, idx, options, env, self) => {
		const token = tokens[idx];
		const src = attr(token, 'src') ?? '';
		const alt = self.renderInlineAsText(token.children ?? [], options, env);
		if (OUTSIDE.test(src) || src.startsWith('//')) {
			// An image from elsewhere would be loaded by every reader's browser: a link to it
			// is loaded only by those who follow it.
			return `<a href="${md.utils.escapeHtml(src)}" rel="nofollow noopener noreferrer">${md.utils.escapeHtml(alt || src)}</a>`;
		}
		if (src === '') return md.utils.escapeHtml(alt);
		token.attrSet('alt', alt);
		return `<img src="${md.utils.escapeHtml(src)}" alt="${md.utils.escapeHtml(alt)}">`;
	};

	return md;
}

function rewriteLink(token: Token, place: Place) {
	const link = (attr(token, 'href') ?? '').trim();
	if (link.startsWith('#')) {
		token.attrSet('href', link.length > 1 ? `#md-${link.slice(1)}` : '#');
		return;
	}
	if (OUTSIDE.test(link) || link.startsWith('//')) {
		token.attrSet('rel', 'nofollow noopener noreferrer');
		return;
	}
	if (SCHEME.test(link)) {
		removeAttr(token, 'href');
		return;
	}
	const target = resolveLink(link, place.dir);
	if (!target) {
		removeAttr(token, 'href');
		return;
	}
	const view = target.dir ? 'tree' : 'blob';
	token.attrSet(
		'href',
		href({ repo: place.repo, view, rev: place.rev, path: target.path }) + target.hash
	);
}

function rewriteImage(token: Token, place: Place) {
	const src = (attr(token, 'src') ?? '').trim();
	if (OUTSIDE.test(src) || src.startsWith('//') || /^data:image\//i.test(src)) return;
	if (SCHEME.test(src)) {
		token.attrSet('src', '');
		return;
	}
	const target = resolveLink(src, place.dir);
	token.attrSet(
		'src',
		target && !target.dir
			? href({ repo: place.repo, view: 'raw', rev: place.rev, path: target.path })
			: ''
	);
}

/** An attribute of a token, as text. */
function attr(token: Token, name: string): string | null {
	const value = token.attrGet(name);
	return value === null ? null : String(value);
}

function removeAttr(token: Token, name: string) {
	token.attrs = (token.attrs ?? []).filter(([attr]) => attr !== name);
}

const SANITIZE: sanitizeHtml.IOptions = {
	allowedTags: [
		'h1',
		'h2',
		'h3',
		'h4',
		'h5',
		'h6',
		'p',
		'a',
		'img',
		'ul',
		'ol',
		'li',
		'blockquote',
		'pre',
		'code',
		'em',
		'strong',
		's',
		'del',
		'hr',
		'br',
		'table',
		'thead',
		'tbody',
		'tr',
		'th',
		'td'
	],
	allowedAttributes: {
		a: ['href', 'title', 'rel'],
		img: ['src', 'alt', 'title'],
		h1: ['id'],
		h2: ['id'],
		h3: ['id'],
		h4: ['id'],
		h5: ['id'],
		h6: ['id'],
		th: ['class'],
		td: ['class'],
		ol: ['start'],
		code: ['class']
	},
	allowedClasses: {
		th: ['align-left', 'align-right', 'align-center'],
		td: ['align-left', 'align-right', 'align-center'],
		code: [/^language-[\w-]+$/]
	},
	allowedSchemes: ['http', 'https', 'mailto'],
	allowedSchemesByTag: { img: ['data'] },
	allowProtocolRelative: false,
	disallowedTagsMode: 'escape'
};

const renderer = makeRenderer();

/** The safe HTML of a README. */
export function renderMarkdown(source: string, place: Place): string {
	return sanitizeHtml(renderer.render(source, { place }), SANITIZE);
}
