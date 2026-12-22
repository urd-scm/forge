/**
 * Code highlighted with Shiki, as lines of HTML whose colours are classes.
 *
 * The page's Content-Security-Policy forbids inline styles, and the forge has a light and
 * a dark theme: so the tokens are coloured by a theme of CSS variables, and each variable
 * becomes a class (`tk-keyword`), which the stylesheet colours for each theme. One pass
 * serves both themes.
 *
 * The forge writes the HTML itself, from the tokens: every character of the code is
 * escaped, and the only markup is a `<span>` with classes from a fixed list.
 *
 * Contents are named by their id, which never changes: highlighted lines are kept in a
 * bounded cache under that id.
 */

import {
	createHighlighterCore,
	createCssVariablesTheme,
	type HighlighterCore,
	type LanguageRegistration
} from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import type { Language } from '../language';

const theme = createCssVariablesTheme({ name: 'urd', variablePrefix: '--tk-', fontStyle: true });

/** The token classes the stylesheet colours. */
const CLASSES = new Set([
	'constant',
	'string',
	'comment',
	'keyword',
	'parameter',
	'function',
	'string-expression',
	'punctuation',
	'link'
]);

/** Lines longer than this are not tokenized: they show as plain text. */
const MAX_LINE_LENGTH = 2000;

/** The most lines highlighted in one file; past it, the file shows as plain text. */
export const MAX_HIGHLIGHT_LINES = 20_000;

let highlighter: Promise<HighlighterCore> | null = null;
const loaded = new Map<Language, Promise<void>>();

function getHighlighter(): Promise<HighlighterCore> {
	highlighter ??= createHighlighterCore({
		themes: [theme],
		langs: [],
		engine: createJavaScriptRegexEngine({ forgiving: true })
	});
	return highlighter;
}

type Grammar = { default: LanguageRegistration[] };

/** The grammars, each imported the first time a file needs it. */
const GRAMMARS: Record<Language, () => Promise<Grammar>> = {
	c: () => import('shiki/langs/c.mjs'),
	cpp: () => import('shiki/langs/cpp.mjs'),
	csharp: () => import('shiki/langs/csharp.mjs'),
	css: () => import('shiki/langs/css.mjs'),
	diff: () => import('shiki/langs/diff.mjs'),
	dockerfile: () => import('shiki/langs/dockerfile.mjs'),
	go: () => import('shiki/langs/go.mjs'),
	haskell: () => import('shiki/langs/haskell.mjs'),
	html: () => import('shiki/langs/html.mjs'),
	ini: () => import('shiki/langs/ini.mjs'),
	java: () => import('shiki/langs/java.mjs'),
	javascript: () => import('shiki/langs/javascript.mjs'),
	json: () => import('shiki/langs/json.mjs'),
	jsx: () => import('shiki/langs/jsx.mjs'),
	kotlin: () => import('shiki/langs/kotlin.mjs'),
	lua: () => import('shiki/langs/lua.mjs'),
	makefile: () => import('shiki/langs/makefile.mjs'),
	markdown: () => import('shiki/langs/markdown.mjs'),
	nix: () => import('shiki/langs/nix.mjs'),
	ocaml: () => import('shiki/langs/ocaml.mjs'),
	php: () => import('shiki/langs/php.mjs'),
	proto: () => import('shiki/langs/proto.mjs'),
	python: () => import('shiki/langs/python.mjs'),
	ruby: () => import('shiki/langs/ruby.mjs'),
	rust: () => import('shiki/langs/rust.mjs'),
	scss: () => import('shiki/langs/scss.mjs'),
	shellscript: () => import('shiki/langs/shellscript.mjs'),
	sql: () => import('shiki/langs/sql.mjs'),
	svelte: () => import('shiki/langs/svelte.mjs'),
	swift: () => import('shiki/langs/swift.mjs'),
	toml: () => import('shiki/langs/toml.mjs'),
	tsx: () => import('shiki/langs/tsx.mjs'),
	typescript: () => import('shiki/langs/typescript.mjs'),
	xml: () => import('shiki/langs/xml.mjs'),
	yaml: () => import('shiki/langs/yaml.mjs'),
	zig: () => import('shiki/langs/zig.mjs')
};

async function loadLanguage(core: HighlighterCore, language: Language): Promise<void> {
	let loading = loaded.get(language);
	if (!loading) {
		loading = GRAMMARS[language]().then((module) => core.loadLanguage(module.default));
		loaded.set(language, loading);
	}
	await loading;
}

const ESCAPES: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;'
};

/** Text escaped for HTML. */
export function escapeHtml(text: string): string {
	return text.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** The lines of a text, each escaped, for a file shown without colours. */
export function plainLines(text: string): string[] {
	const lines = text.split(/\r?\n/);
	if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
	return lines.map(escapeHtml);
}

/** The classes of a token: its colour and its font style. */
function tokenClass(color: string | undefined, fontStyle: number | undefined): string {
	const classes: string[] = [];
	const name = color ? /^var\(--tk-(?:token-)?([a-z-]+)\)$/.exec(color)?.[1] : undefined;
	if (name && CLASSES.has(name)) classes.push(`tk-${name}`);
	if (fontStyle) {
		if (fontStyle & 1) classes.push('fs-i');
		if (fontStyle & 2) classes.push('fs-b');
		if (fontStyle & 4) classes.push('fs-u');
	}
	return classes.join(' ');
}

/** The languages whose grammars have read a first text without a time limit. */
const warmed = new Set<Language>();
/** How much of a first text is read without a time limit. */
const WARM_CHARS = 4000;

/** The highlighted lines of a text, as HTML; plain lines for a language of null. */
export async function highlight(text: string, language: Language | null): Promise<string[]> {
	if (language === null) return plainLines(text);
	const core = await getHighlighter();
	try {
		await loadLanguage(core, language);
	} catch {
		return plainLines(text);
	}
	const source = (text.endsWith('\n') ? text.slice(0, -1) : text).replace(/\r\n/g, '\n');
	if (!warmed.has(language)) {
		// The first lines a grammar reads compile most of its patterns, which can take longer
		// than a line may (half a second): they would show without colours. They are read once
		// without a limit, before the file is read with one.
		core.codeToTokensBase(source.slice(0, WARM_CHARS), {
			lang: language,
			theme: 'urd',
			tokenizeMaxLineLength: MAX_LINE_LENGTH,
			tokenizeTimeLimit: 0
		});
		warmed.add(language);
	}
	const tokens = core.codeToTokensBase(source, {
		lang: language,
		theme: 'urd',
		tokenizeMaxLineLength: MAX_LINE_LENGTH
	});
	return tokens.map((line) => {
		let html = '';
		let open = '';
		let buffer = '';
		const flush = () => {
			if (buffer === '') return;
			html += open === '' ? buffer : `<span class="${open}">${buffer}</span>`;
			buffer = '';
		};
		for (const token of line) {
			const cls = tokenClass(token.color, token.fontStyle);
			if (cls !== open) {
				flush();
				open = cls;
			}
			buffer += escapeHtml(token.content);
		}
		flush();
		return html;
	});
}

/** The most characters of highlighted lines kept in memory. */
const CACHE_CHARS = 64 * 1024 * 1024;

const cache = new Map<string, string[]>();
let cachedChars = 0;

const size = (lines: string[]) => lines.reduce((sum, line) => sum + line.length + 1, 0);

/**
 * The highlighted lines of a content, from the cache if they are there. `key` names the
 * content: its id, which never changes.
 */
export async function highlightCached(
	key: string,
	text: string,
	language: Language | null
): Promise<string[]> {
	const cacheKey = `${key}:${language ?? ''}`;
	const hit = cache.get(cacheKey);
	if (hit) {
		// Most recently used last.
		cache.delete(cacheKey);
		cache.set(cacheKey, hit);
		return hit;
	}
	const lines = await highlight(text, language);
	const chars = size(lines);
	if (chars > CACHE_CHARS / 4) return lines;
	cache.set(cacheKey, lines);
	cachedChars += chars;
	for (const [oldest, value] of cache) {
		if (cachedChars <= CACHE_CHARS) break;
		cache.delete(oldest);
		cachedChars -= size(value);
	}
	return lines;
}
