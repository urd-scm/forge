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
// - `empty`: a repository without history;
// - `regions`: a history with two regions, written through the server (see below):
//   `secret`, which the forge's user does not read, and `shared`, which it reads.
//
// The binaries come from `URD_BIN` (default `.urd-target/release`). The folder also gets
// `forge.token`, a read token of the server for every repository, minted on its key, and
// `forge.config.json`, the forge's configuration for that server, which reads with it.

import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
	chmodSync,
	closeSync,
	cpSync,
	mkdirSync,
	openSync,
	rmSync,
	symlinkSync,
	writeFileSync
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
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

// ------------------------------------------------------------------------------------------
// A repository with regions, written through the server.
//
// A region is made over a folder no file of the history is in yet, and the contents of its
// files are put in its namespace before a changeset adds them, by a writer of the region:
// so this history is written to a served `urdd`, by `ada`, who administers the repository
// and writes both regions. `secret` is read by ada alone; `shared` by the forge's user too.
//
// `urd` does not put contents in a region's namespace yet: they are put there with the
// server's API (`PutContents` with the region), then `urd commit` makes each changeset,
// which also puts them in the public namespace. The forge reads each file in the namespace
// of its region, and is refused there for a region it does not read.

const REGIONS_PEOPLE = [
	{ id: 'secret', folder: 'secret', read: [], write: ['ada'] },
	{ id: 'shared', folder: 'shared', read: ['forge'], write: ['ada'] }
];

execFileSync(urdd, ['repo', 'create', 'regions', '--dir', data], { stdio: 'inherit' });
const adminToken = execFileSync(
	urdd,
	[
		'token',
		'mint',
		'--user',
		'ada',
		'--repo',
		'regions',
		'--op',
		'admin',
		'--ttl',
		'1h',
		'--dir',
		data
	],
	{ encoding: 'utf8' }
).trim();

/** Runs `then` while `urdd` serves the data folder, its log in `urdd.log`, then stops it. */
async function serving(then) {
	const log = openSync(join(out, 'urdd.log'), 'w');
	const server = spawn(urdd, ['serve', data], { stdio: ['ignore', log, log] });
	const exited = once(server, 'exit');
	try {
		for (let tries = 0; ; tries++) {
			if (server.exitCode !== null) throw new Error(`urdd stopped: see ${out}/urdd.log`);
			const up = await fetch(`http://127.0.0.1:${port}/healthz`).catch(() => null);
			if (up?.ok) break;
			if (tries > 200) throw new Error(`urdd did not answer in 10 s: see ${out}/urdd.log`);
			await sleep(50);
		}
		await then();
	} finally {
		if (server.exitCode === null && server.signalCode === null) server.kill('SIGTERM');
		await exited;
		closeSync(log);
	}
}

const regionsWork = join(out, 'regions-work');
const urdConfig = join(out, 'urd.toml');
writeFileSync(urdConfig, '');
const urdEnv = {
	...process.env,
	URD_CONFIG: urdConfig,
	URD_NODE: 'off',
	URD_TOKEN: adminToken,
	URD_USER_NAME: 'Ada Writer',
	URD_USER_EMAIL: 'ada@example.com'
};

function urdIn(cwd, ...args) {
	execFileSync(urd, args, { cwd, env: urdEnv, stdio: ['ignore', 'ignore', 'inherit'] });
}

function writeIn(dir, path, contents) {
	const file = join(dir, path);
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, contents);
}

/** Puts the contents of files in the namespace of `region`, as their writer. */
async function putInRegion(region, contents) {
	const answer = await fetch(`http://127.0.0.1:${port}/regions/urd.repo.v1.Repo/PutContents`, {
		method: 'POST',
		headers: {
			authorization: `Bearer ${adminToken}`,
			'content-type': 'application/json',
			'connect-protocol-version': '1'
		},
		body: JSON.stringify({
			contents: contents.map((c) => Buffer.from(c).toString('base64')),
			region
		})
	});
	if (!answer.ok) throw new Error(`put in ${region}: ${answer.status} ${await answer.text()}`);
}

/** Writes `files` in the working copy, their contents put in their region first, and commits. */
async function commitRegions(message, files) {
	for (const { id, folder } of REGIONS_PEOPLE) {
		const inside = Object.entries(files)
			.filter(([path]) => path.startsWith(folder + '/'))
			.map(([, contents]) => contents);
		if (inside.length > 0) await putInRegion(id, inside);
	}
	for (const [path, contents] of Object.entries(files)) writeIn(regionsWork, path, contents);
	urdIn(regionsWork, 'commit', '-m', message);
}

await serving(async () => {
	urdIn(
		out,
		'clone',
		'--materialized',
		`http://127.0.0.1:${port}/regions`,
		regionsWork,
		'--ref',
		'main'
	);
	await commitRegions('Start a repository with regions', {
		'README.md':
			'# Regions\n\nTwo folders are regions: `secret`, which the forge does not read, and `shared`, which it reads.\n',
		'notes.txt': 'Public notes.\n'
	});
	for (const { id, folder, read, write } of REGIONS_PEOPLE) {
		const people = [
			...(read.length > 0 ? ['--read', read.join(',')] : []),
			'--write',
			write.join(',')
		];
		urdIn(regionsWork, 'region', 'set', id, '--folder', folder, ...people);
	}
	await commitRegions('Add the files of both regions', {
		'secret/README.md': '# Secret\n\nSECRET-README: the forge never renders this.\n',
		'secret/key.txt': 'SECRET-KEY-1: the forge never shows this.\n',
		'secret/logo.png': png(),
		'shared/README.md': '# Shared\n\nThe forge reads this folder.\n',
		'shared/notes.md': '# Shared notes\n\nSHARED-NOTES: the forge shows these.\n'
	});
	await commitRegions('Change a public file and a file of each region', {
		'notes.txt': 'Public notes.\nPUBLIC-CHANGE: more of them.\n',
		'secret/key.txt': 'SECRET-KEY-2: the forge never shows this either.\n',
		'shared/notes.md':
			'# Shared notes\n\nSHARED-NOTES: the forge shows these.\nSHARED-CHANGE: and this line.\n'
	});
});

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
				{ name: 'empty', description: 'A repository without history' },
				{ name: 'regions', description: 'A folder the forge reads, and one it does not' }
			]
		},
		null,
		'\t'
	) + '\n'
);
console.log(`made the fixture in ${out}; serve it with: ${urdd} serve ${data}`);
