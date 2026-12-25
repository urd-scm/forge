# Urd forge

A web forge for [Urd](https://github.com/urd-scm/urd) repositories: browse files, history and
changesets with their diffs, served by an `urdd` server.

It uses only Urd's public API.

Work in progress: the forge reads repositories, it does not change them yet.

## What it shows

- the repositories of its configuration;
- a repository's home: its README, its files, the latest changes of `main`, its refs and tags;
- a folder at a revision, with the size of each entry and what each folder holds;
- a file at a revision, highlighted, with its raw bytes a link away; a binary or very large
  file is named, not shown;
- the history from a revision, of the whole repository or of a path, a page at a time;
- a changeset: its author, time, message and parents, and its changes file by file;
- the refs and the tags;
- the regions of a repository, folders whose files only their readers read: a file of a region
  the forge's token does not read is named, with its size and id, and not shown, its raw bytes
  are refused (403), and a diff says it is in a restricted region; the region's folder is
  marked in its listing. A region the token reads is shown as any other folder;
- a revision picker that takes a ref, a tag, the start of an id or an imported commit's id
  (`git#1a2b3c4`).

Pages keep stable URLs: `/<repo>/tree/<rev>/<path>`, `/<repo>/blob/<rev>/<path>`,
`/<repo>/raw/<rev>/<path>`, `/<repo>/log/<rev>/<path>`, `/<repo>/changeset/<id>`,
`/<repo>/refs`, `/<repo>/tags`.

Every page is rendered on the server and works without a script; none is sent. What a
repository holds is shown as text: Markdown is rendered without its HTML, and each page's
policy forbids scripts, inline styles and anything from another origin. Raw files are served
as plain text, images or downloads, sandboxed.

## Running it

You need Node 22 and npm, and Urd's `urd` and `urdd` binaries. To build them from a checkout
of [urd-scm/urd](https://github.com/urd-scm/urd):

```sh
cargo build --release -p urdd -p urd-cli --manifest-path ../urd/Cargo.toml --target-dir .urd-target
```

Then install, make the fixture (a data folder of `urdd` with four repositories, and a read
token minted on its key), and serve it. Making it runs `urdd` for a moment, on port 7790, to
write the repository with regions through it:

```sh
npm ci
npm run fixture                          # uses URD_BIN, default .urd-target/release
.urd-target/release/urdd serve .fixture/data &
npm run build
FORGE_CONFIG=.fixture/forge.config.json node build
```

The forge listens on <http://localhost:3000> (`PORT` and `HOST` change it; behind a proxy, set
`ORIGIN` to the public URL).

`npm run dev` serves it with reloads, at <http://localhost:5173>; the page policy is only
sent by a build.

### Configuration

A JSON file, `forge.config.json` in the working folder, or the file `FORGE_CONFIG` names:

```json
{
	"server": "http://127.0.0.1:7700",
	"token": "…",
	"repositories": [{ "name": "urd", "description": "Version control" }]
}
```

- `server`: the URL of the `urdd` server.
- `token` (or `tokenFile`, a file that holds it, relative to the configuration): the token
  the forge reads with, sent as `Authorization: Bearer`. The forge's server makes every call;
  the token never reaches a browser. Leave both out for a server that asks for none.
- `repositories`: the repositories to show, in order. A name may hold `/` (`team/app`).

A key the forge does not know is an error.

## Tests

```sh
npm run check        # types
npm run lint         # prettier and eslint
npm run test:unit -- --run
npm run build && npm run fixture && npx playwright test
```

The unit tests cover the forge's logic: URLs and paths, revisions, history cursors, diffs and
their limits, Markdown, highlighting, configuration, and what its calls send.

The end-to-end tests browse every page of the fixture with Chromium, as a reader would, through
a built forge and a real `urdd` (Playwright starts both; `URD_BIN` names the folder of Urd's
binaries). The fixture holds hostile content on purpose: HTML and scripts in Markdown, in file
names and in messages, binary and large files, a merge, a ref and a tag of the same name. The
tests follow links, check that nothing hostile runs, and that the forge's token is in no
response. Its repository `regions` has two regions, `secret`, which the forge's user does not
read, and `shared`, which it reads: the tests check that the pages, diffs and raw answers of
`secret` hold none of its contents, and that `shared` is shown as any folder.

CI runs both, against an `urdd` built from the commit of Urd the client is generated from.

## The client of Urd's API

`src/lib/gen` is generated with [buf](https://buf.build) and `protoc-gen-es` from Urd's
protocol at the commit `buf.gen.yaml` names. To follow another commit, change `ref` there,
run `npm run gen`, and commit what changes.

## License

Licensed under either of [Apache License, Version 2.0](LICENSE-APACHE) or
[MIT license](LICENSE-MIT) at your option.
