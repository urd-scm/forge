/**
 * What a file holds, from its name: the language its code is highlighted as, or the type
 * of an image a browser shows.
 */

import { baseName } from './paths';

/** The languages the forge highlights: each is loaded the first time a file needs it. */
export const LANGUAGES = [
	'c',
	'cpp',
	'csharp',
	'css',
	'diff',
	'dockerfile',
	'go',
	'haskell',
	'html',
	'ini',
	'java',
	'javascript',
	'json',
	'jsx',
	'kotlin',
	'lua',
	'makefile',
	'markdown',
	'nix',
	'ocaml',
	'php',
	'proto',
	'python',
	'ruby',
	'rust',
	'scss',
	'shellscript',
	'sql',
	'svelte',
	'swift',
	'toml',
	'tsx',
	'typescript',
	'xml',
	'yaml',
	'zig'
] as const;

/** A language the forge highlights. */
export type Language = (typeof LANGUAGES)[number];

const BY_EXTENSION: Record<string, Language> = {
	c: 'c',
	h: 'c',
	cc: 'cpp',
	cpp: 'cpp',
	cxx: 'cpp',
	hpp: 'cpp',
	hh: 'cpp',
	cs: 'csharp',
	css: 'css',
	diff: 'diff',
	patch: 'diff',
	go: 'go',
	hs: 'haskell',
	html: 'html',
	htm: 'html',
	ini: 'ini',
	cfg: 'ini',
	java: 'java',
	js: 'javascript',
	mjs: 'javascript',
	cjs: 'javascript',
	json: 'json',
	jsx: 'jsx',
	kt: 'kotlin',
	kts: 'kotlin',
	lua: 'lua',
	mk: 'makefile',
	md: 'markdown',
	markdown: 'markdown',
	nix: 'nix',
	ml: 'ocaml',
	mli: 'ocaml',
	php: 'php',
	proto: 'proto',
	py: 'python',
	rb: 'ruby',
	rs: 'rust',
	scss: 'scss',
	sh: 'shellscript',
	bash: 'shellscript',
	zsh: 'shellscript',
	sql: 'sql',
	svelte: 'svelte',
	swift: 'swift',
	toml: 'toml',
	tsx: 'tsx',
	ts: 'typescript',
	mts: 'typescript',
	cts: 'typescript',
	xml: 'xml',
	svg: 'xml',
	yaml: 'yaml',
	yml: 'yaml',
	zig: 'zig'
};

const BY_NAME: Record<string, Language> = {
	makefile: 'makefile',
	gnumakefile: 'makefile',
	dockerfile: 'dockerfile',
	'cargo.lock': 'toml',
	'flake.lock': 'json'
};

/** The extension of a name, lowercase, or none for a name without one. */
function extension(name: string): string | null {
	const dot = name.lastIndexOf('.');
	return dot <= 0 ? null : name.slice(dot + 1).toLowerCase();
}

/** The language a file's code is highlighted as; null for plain text. */
export function languageOf(path: string): Language | null {
	const name = baseName(path);
	const known = BY_NAME[name.toLowerCase()];
	if (known) return known;
	const ext = extension(name);
	return ext === null ? null : (BY_EXTENSION[ext] ?? null);
}

const IMAGES: Record<string, string> = {
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	gif: 'image/gif',
	webp: 'image/webp',
	avif: 'image/avif',
	svg: 'image/svg+xml'
};

/** The media type of an image a browser shows, from a file's name; null for others. */
export function imageType(path: string): string | null {
	const ext = extension(baseName(path));
	return ext === null ? null : (IMAGES[ext] ?? null);
}
