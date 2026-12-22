#!/usr/bin/env node
// Makes the repositories the forge's tests browse, and a data folder of `urdd` that serves
// them.
//
//   node scripts/fixture.mjs [--out .fixture] [--port 7790]
//
// A history is written with git (fixed names and dates, so the same ids every time),
// imported with `urd import git` into a local repository, and its store copied into the
// data folder: `urdd` keeps a repository at `<data>/repos/<name>/store`, laid out as a
// local repository's `.urd/store`. Three repositories are served:
//
// - `fixture`: the history, with hostile contents (HTML and scripts in Markdown, in file
//   names and in messages), binary and large files, a merge, refs and tags;
// - `team/app`: the same store under a name with a slash;
// - `empty`: a repository without history.
//
// The binaries come from `URD_BIN` (default `.urd-target/release`). The folder also gets
// `forge.token`, a read token of the server for every repository, minted on its key, and
// `forge.config.json`, the forge's configuration for that server, which reads with it.

import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { crc32, deflateSync } from 'node:zlib';

const { values } = parseArgs({
	options: {
		out: { type: 'string', default: '.fixture' },
		port: { type: 'string', default: '7790' }
	}
});

const out = resolve(values.out);
const port = Number(values.port);
const bin = resolve(process.env.URD_BIN ?? '.urd-target/release');
const urd = join(bin, 'urd');
const urdd = join(bin, 'urdd');

const source = join(out, 'source');
const work = join(out, 'work');
const data = join(out, 'data');

rmSync(out, { recursive: true, force: true });
mkdirSync(source, { recursive: true });
mkdirSync(work, { recursive: true });

// ------------------------------------------------------------------------------------------
// The history, written with git.

let clock = Date.UTC(2026, 0, 5, 9, 0, 0) / 1000;
let who = { name: 'Ada Writer', email: 'ada@example.com' };

function git(...args) {
	return execFileSync('git', args, {
		cwd: source,
		encoding: 'utf8',
		env: {
			...process.env,
			GIT_CONFIG_NOSYSTEM: '1',
			GIT_CONFIG_GLOBAL: '/dev/null',
			GIT_AUTHOR_NAME: who.name,
			GIT_AUTHOR_EMAIL: who.email,
			GIT_COMMITTER_NAME: who.name,
			GIT_COMMITTER_EMAIL: who.email,
			GIT_AUTHOR_DATE: `${clock} +0100`,
			GIT_COMMITTER_DATE: `${clock} +0100`
		}
	});
}

function write(path, contents) {
	const file = join(source, path);
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, contents);
}

function commit(message) {
	clock += 3600;
	git('add', '--all');
	git('commit', '--quiet', '--allow-empty', '-m', message);
}

/** A generator of numbers with a seed, so binary contents are the same every run. */
function* numbers(seed) {
	let x = seed >>> 0;
	for (;;) {
		x ^= x << 13;
		x ^= x >>> 17;
		x ^= x << 5;
		yield x >>> 0;
	}
}

/** A small PNG of three stripes, the colours of Urd's braid. */
function png() {
	const width = 48;
	const height = 32;
	const colours = [
		[0xf0, 0x64, 0x2d],
		[0xf2, 0xb5, 0x44],
		[0x3f, 0xb8, 0xa0]
	];
	const rows = [];
	for (let y = 0; y < height; y++) {
		const row = [0];
		for (let x = 0; x < width; x++) row.push(...colours[Math.floor((x * 3) / width)]);
		rows.push(...row);
	}
	const chunk = (type, body) => {
		const length = Buffer.alloc(4);
		length.writeUInt32BE(body.length);
		const tagged = Buffer.concat([Buffer.from(type), body]);
		const crc = Buffer.alloc(4);
		crc.writeUInt32BE(crc32(tagged));
		return Buffer.concat([length, tagged, crc]);
	};
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header.set([8, 2, 0, 0, 0], 8);
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk('IHDR', header),
		chunk('IDAT', deflateSync(Buffer.from(rows))),
		chunk('IEND', Buffer.alloc(0))
	]);
}

/** A Rust source of about `lines` lines. */
function rustSource(lines, salt = 0) {
	const parts = ['//! A module written for the forge to show.', '', 'use std::fmt;', ''];
	let i = 0;
	while (parts.length < lines - 8) {
		parts.push(
			`/// The step number ${i}, which adds ${i + salt} to what it is given.`,
			`pub fn step_${i}(value: u64) -> u64 {`,
			`    let added = value.wrapping_add(${i + salt});`,
			`    if added % 7 == 0 { return added / 7; } // "quoted" <tag> & more`,
			'    added',
			'}',
			''
		);
		i++;
	}
	parts.push(
		'pub struct Shown(pub u64);',
		'',
		'impl fmt::Display for Shown {',
		"    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {",
		'        write!(f, "shown: {}", self.0)',
		'    }',
		'}'
	);
	return parts.slice(0, lines).join('\n') + '\n';
}

/** A TypeScript source of `lines` lines, with `variant` changing a few of them. */
function tsSource(n, lines, variant) {
	const parts = [`// Module ${n} of many.`, ''];
	for (let i = 0; parts.length < lines; i++) {
		const changed = variant > 0 && (i === 3 || i === 17 || i === 40);
		parts.push(
			`export function value${i}(x: number): number {`,
			changed ? `\treturn x * ${i + variant} + ${n}; // changed` : `\treturn x + ${i};`,
			'}'
		);
	}
	return parts.slice(0, lines).join('\n') + '\n';
}

git('init', '--quiet', '--initial-branch=main');

// 1. A README with hostile Markdown, and the first sources.
write(
	'README.md',
	`# Fixture

A repository the forge's tests browse. See the [guide](guide/intro.md), the
[sources](src/), the [main file](src/main.rs#L2) and the [license](LICENSE).

![The braid](assets/logo.png)

![An outside badge](https://img.example/badge.svg)

## Hostile content

<script>alert("readme")</script>

<img src=x onerror="alert('readme image')">

<a href="javascript:alert('raw link')">raw link</a>

[a script link](javascript:alert('markdown link'))

[an encoded script link](jav&#x61;script:alert('encoded'))

<iframe src="https://evil.example"></iframe>

<div onclick="alert('div')">a div</div>

| Left | Right |
|:-----|------:|
| a    | 1     |

\`\`\`rust
fn main() { println!("<script>"); }
\`\`\`
`
);
write('LICENSE', 'MIT OR Apache-2.0\n');
write('src/main.rs', 'fn main() {\n    println!("hello from the fixture");\n}\n');
write('src/lib.rs', rustSource(60));
commit('Start the fixture\n\nIts README holds hostile Markdown on purpose.');
git('tag', 'v0.1');

// 2. A guide in a directory.
write('guide/intro.md', '# Introduction\n\nBack to the [README](../README.md).\n');
write('guide/deep/er/still/file.txt', 'A file four directories down.\n');
commit('Add a guide');

// 3. Names and contents that must render inert.
write(
	'hostile/<script>alert(1)</script>.md',
	'# <script>alert("file")</script>\n\nA name with a script.\n'
);
write('hostile/"quote" & <b>bold</b>.txt', 'Quotes and markup in a name.\n');
write('hostile/100% #hash ?query.txt', 'Percent, hash and question mark in a name.\n');
write('hostile/ünïcødé ☃.txt', 'Unicode in a name: ünïcødé ☃\n');
write('hostile/-leading-dash', 'A name that starts with a dash.\n');
write('hostile/tree/blob/log', 'A path made of the names of views.\n');
write(
	'hostile/evil.svg',
	'<svg xmlns="http://www.w3.org/2000/svg" onload="alert(\'svg\')"><script>alert("svg")</script><rect width="10" height="10"/></svg>\n'
);
write(
	'hostile/page.html',
	'<!doctype html><html><body><script>alert("html")</script><img src=x onerror="alert(1)"></body></html>\n'
);
write(
	'hostile/latin1.txt',
	Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x0a, 0x6e, 0x61, 0xef, 0x76, 0x65, 0x0a])
);
write('hostile/no-newline.txt', 'This file ends without a newline');
who = { name: 'Mallory "&" O\'Hara', email: 'mallory@example.com' };
commit(
	'<script>alert("message")</script> Add hostile names\n\nThe body holds <img src=x onerror=alert(1)> and & < > " \' too.'
);
who = { name: 'Ada Writer', email: 'ada@example.com' };

// 4. Binary files, an image, a large file and a long one.
write('assets/logo.png', png());
const random = numbers(7);
write(
	'assets/blob.bin',
	Buffer.from(Array.from({ length: 4096 }, () => random.next().value & 0xff))
);
const large = [];
for (let i = 0; large.length * 64 < 2.5 * 1024 * 1024; i++) {
	large.push(`line ${String(i).padStart(7, '0')} of a file too large to show `.padEnd(63, '.'));
}
write('assets/large.txt', large.join('\n') + '\n');
write('assets/numbers.txt', Array.from({ length: 12000 }, (_, i) => `${i}`).join('\n') + '\n');
commit('Add binary, large and long files');

// 5. A source of 2,000 lines, a symbolic link and an executable script.
write('src/big.rs', rustSource(2000));
symlinkSync('../README.md', join(source, 'src/readme-link'));
write('tools/run.sh', '#!/bin/sh\necho run\n');
chmodSync(join(source, 'tools/run.sh'), 0o755);
commit('Add a long source, a link and a script');

// 6. Fifty files, then a changeset that changes all fifty.
for (let n = 0; n < 50; n++)
	write(`many/module-${String(n).padStart(2, '0')}.ts`, tsSource(n, 600, 0));
commit('Add fifty modules');
for (let n = 0; n < 50; n++)
	write(`many/module-${String(n).padStart(2, '0')}.ts`, tsSource(n, 600, 1));
commit('Change all fifty modules');

// 7. A mode change, a rename and a deletion.
chmodSync(join(source, 'src/main.rs'), 0o755);
git('mv', 'guide/intro.md', 'guide/introduction.md');
git('rm', '--quiet', 'LICENSE');
write('src/lib.rs', rustSource(60, 3));
commit('Rename the introduction, drop the license, make main executable');

// 8. A branch with a name that holds a slash, merged back.
git('checkout', '--quiet', '-b', 'feature/nested-name');
write('feature.txt', 'Work on a branch.\n');
commit('Start a feature');
write('feature.txt', 'Work on a branch.\nMore work.\n');
commit('Finish the feature');
git('checkout', '--quiet', 'main');
write('src/main.rs', 'fn main() {\n    println!("hello from main");\n}\n');
commit('Change main while the feature is made');
clock += 3600;
git('merge', '--quiet', '--no-ff', '-m', 'Merge the feature', 'feature/nested-name');

// 9. A folder of 1,001 files, more than a page of a listing and of a diff holds.
for (let n = 0; n <= 1000; n++)
	write(`notes/note-${String(n).padStart(4, '0')}.txt`, `Note ${n}.\n`);
commit('Add a thousand and one notes');

// 10. A long history on one file, for pages of history.
for (let i = 1; i <= 120; i++) {
	write('counter.txt', `${i}\n`);
	commit(`Count to ${i}`);
}

// 11. An annotated tag whose message holds markup, and a last change of the README.
clock += 3600;
git('tag', '-a', 'v1.0', '-m', 'Version 1.0 <script>alert("tag")</script>');
write(
	'README.md',
	'# Fixture\n\nThe [guide](guide/introduction.md) moved.\n\n![The braid](assets/logo.png)\n'
);
commit('Point the README at the guide that moved');

// 12. A branch and a tag of the same name, which a revision cannot tell apart.
git('branch', 'both', 'v0.1');
git('tag', 'both', 'main~1');

// ------------------------------------------------------------------------------------------
// Imported into Urd, and served.

execFileSync(urd, ['init'], { cwd: work, stdio: 'inherit' });
execFileSync(urd, ['import', 'git', source], { cwd: work, stdio: 'inherit' });
execFileSync(
	urdd,
	['init', data, '--listen', `127.0.0.1:${port}`, '--admin', `127.0.0.1:${port + 1}`],
	{ stdio: 'inherit' }
);
for (const name of ['fixture', 'team/app']) {
	const store = join(data, 'repos', name, 'store');
	mkdirSync(dirname(store), { recursive: true });
	cpSync(join(work, '.urd', 'store'), store, { recursive: true });
}
execFileSync(urdd, ['repo', 'create', 'empty', '--dir', data], { stdio: 'inherit' });

const token = execFileSync(
	urdd,
	[
		'token',
		'mint',
		'--user',
		'forge',
		'--repo',
		'*',
		'--op',
		'read',
		'--ttl',
		'30d',
		'--dir',
		data
	],
	{ encoding: 'utf8' }
).trim();
writeFileSync(join(out, 'forge.token'), token + '\n', { mode: 0o600 });

writeFileSync(
	join(out, 'forge.config.json'),
	JSON.stringify(
		{
			server: `http://127.0.0.1:${port}`,
			tokenFile: 'forge.token',
			repositories: [
				{ name: 'fixture', description: 'Hostile content, binary files, a merge, refs and tags' },
				{ name: 'team/app', description: 'The same history, under a name with a slash' },
				{ name: 'empty', description: 'A repository without history' }
			]
		},
		null,
		'\t'
	) + '\n'
);
console.log(`made the fixture in ${out}; serve it with: ${urdd} serve ${data}`);
