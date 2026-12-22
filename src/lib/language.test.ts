import { describe, expect, it } from 'vitest';
import { imageType, languageOf, LANGUAGES } from './language';

describe('the language of a file', () => {
	it('goes by the extension', () => {
		expect(languageOf('src/lib.rs')).toBe('rust');
		expect(languageOf('a/b/c.ts')).toBe('typescript');
		expect(languageOf('x.mjs')).toBe('javascript');
		expect(languageOf('Cargo.toml')).toBe('toml');
		expect(languageOf('README.md')).toBe('markdown');
		expect(languageOf('view.proto')).toBe('proto');
		expect(languageOf('page.svelte')).toBe('svelte');
		expect(languageOf('run.sh')).toBe('shellscript');
		expect(languageOf('UPPER.RS')).toBe('rust');
	});

	it('goes by the whole name for files named by convention', () => {
		expect(languageOf('Makefile')).toBe('makefile');
		expect(languageOf('docker/Dockerfile')).toBe('dockerfile');
		expect(languageOf('Cargo.lock')).toBe('toml');
		expect(languageOf('.gitignore')).toBeNull();
	});

	it('gives none for what it does not know', () => {
		expect(languageOf('notes.txt')).toBeNull();
		expect(languageOf('LICENSE')).toBeNull();
		expect(languageOf('archive.tar.gz')).toBeNull();
		expect(languageOf('.rs')).toBeNull();
	});

	it('names only languages it loads', () => {
		for (const name of ['a.rs', 'a.ts', 'a.py', 'a.go', 'a.c', 'a.json', 'Makefile', 'a.yml']) {
			const language = languageOf(name);
			expect(language).not.toBeNull();
			expect(LANGUAGES).toContain(language);
		}
	});
});

describe('images', () => {
	it('knows the images a browser shows', () => {
		expect(imageType('logo.png')).toBe('image/png');
		expect(imageType('a/photo.JPG')).toBe('image/jpeg');
		expect(imageType('x.svg')).toBe('image/svg+xml');
		expect(imageType('x.gif')).toBe('image/gif');
		expect(imageType('x.webp')).toBe('image/webp');
		expect(imageType('x.txt')).toBeNull();
		expect(imageType('png')).toBeNull();
	});
});
