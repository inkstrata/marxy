// Per-file-type default mode (.rs/.ts/.py/.css → Source, .md → Rendered).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dotExtensionOf as extensionOf } from '@marxy/core/src/index-model/paths.ts';
import { defaultModeForPath, landingModeForPath, landsInRead } from './default-mode.ts';

const cases = [
  ['fixtures/corpus/04-source.rs', 'source'],
  ['fixtures/corpus/04-source.ts', 'source'],
  ['fixtures/corpus/04-source.py', 'source'],
  ['fixtures/corpus/04-source.css', 'source'],
  ['fixtures/corpus/01-long-technical.md', 'rendered'],
  ['README.md', 'rendered'],
  ['notes.txt', 'rendered'],
  ['post.mdx', 'rendered'],
];

for (const [path, mode] of cases) {
  test(`defaultModeForPath(${path}) → ${mode}`, () => {
    assert.equal(defaultModeForPath(path), mode);
  });
}

test('a backslash in a folder name does not change the file name', () => {
  assert.equal(defaultModeForPath('/repo/a\\b.rs/readme.md'), 'rendered');
});

// An extension-less README, CONTRIBUTING, CHANGELOG, CHANGES or HISTORY opens Rendered.
for (const name of ['README', 'readme', 'CONTRIBUTING', 'CHANGELOG', 'CHANGES', 'HISTORY']) {
  test(`defaultModeForPath(/repo/${name}) -> rendered (the extension-less text family)`, () => {
    assert.equal(defaultModeForPath(`/repo/${name}`), 'rendered');
  });
}

for (const path of ['/repo/Makefile', '/repo/README.rst', '/repo/README.org', '/repo/README.html', '/repo/.gitignore', '/repo/READMEFIRST']) {
  test(`defaultModeForPath(${path}) -> source (not the text family; as before)`, () => {
    assert.equal(defaultModeForPath(path), 'source');
  });
}

// A licence, the authors and a notes file are prose with no extension, and a data file is read as a tree or a table.
for (const path of ['/repo/LICENSE', '/repo/AUTHORS', '/repo/NOTES', '/repo/notes/README/data.json', '/r/feed.atom', '/r/runs.ndjson']) {
  test(`defaultModeForPath(${path}) -> rendered (read)`, () => {
    assert.equal(defaultModeForPath(path), 'rendered');
  });
}

// No other file's opening mode changes: every file in the corpus opens as the earlier rule said.
test('every corpus file opens in the mode it did before, but a log, a diff and a terminal session', () => {
  // a log is read, so `.log` opens Rendered; nothing else in the corpus changed. A `.session` (and `.term`) is read as a terminal.
  // Data files are read as trees, records and tables, and the plain-text names (LICENSE, NOTES...) as prose.
  const read = ['.md', '.markdown', '.mdx', '.txt', '.log', '.diff', '.patch', '.session', '.json', '.jsonl', '.ndjson', '.yaml', '.yml', '.toml', '.xml', '.atom', '.rss', '.csv', '.tsv'];
  const textNames = ['readme', 'contributing', 'changelog', 'changes', 'history', 'notes', 'todo', 'authors', 'license', 'licence', 'copying'];
  // An image (and an SVG) opens as its page in Read, and Source is its bytes or its text.
  const pages = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'];
  const before = (path) => (read.includes(extensionOf(path)) || pages.includes(extensionOf(path)) || textNames.includes(path.split('/').pop().toLowerCase()) ? 'rendered' : 'source');
  const dir = fileURLToPath(new URL('../../../../fixtures/corpus/', import.meta.url));
  const names = readdirSync(dir);
  assert.ok(names.length > 20);
  for (const name of names) assert.equal(defaultModeForPath(`${dir}${name}`), before(`${dir}${name}`), name);
});

// the mode comes from the one file-type table, so the index's other Markdown and text names open Rendered too.
for (const path of ['/r/a.mdown', '/r/a.mkd', '/r/a.text', '/r/A.MDOWN']) {
  test(`defaultModeForPath(${path}) -> rendered (the index classes it markdown or text)`, () => {
    assert.equal(defaultModeForPath(path), 'rendered');
  });
}

// a log, and an `.out` that is usually one, open in Read; the other files the table calls source still open in Source.
for (const path of ['/r/build.log', '/r/BUILD.LOG', '/r/make.out']) {
  test(`defaultModeForPath(${path}) -> rendered (a log is read)`, () => {
    assert.equal(defaultModeForPath(path), 'rendered');
  });
}
// a diff or a patch opens in Read; on main neither was in the table, so each opened in Source.
for (const path of ['/r/change.diff', '/r/fix.patch', '/r/FIX.PATCH']) {
  test(`defaultModeForPath(${path}) -> rendered (a diff is read)`, () => {
    assert.equal(defaultModeForPath(path), 'rendered');
  });
}
for (const path of ['/r/a.html']) {
  test(`defaultModeForPath(${path}) -> source (its row's mode; it lands in Read as a page)`, () => {
    assert.equal(defaultModeForPath(path), 'source');
  });
}

// Code lands in Read, its coloured code reading (an HTML file the sandboxed page), with Source one key away; the row's own
// mode is unchanged, so a link followed beside still treats code as Source's.
for (const path of ['/r/main.rs', '/r/app.py', '/r/Makefile', '/r/index.ts', '/r/a.html', '/r/a.htm', '/r/a.xhtml', '/r/.env', '/r/setup.cfg']) {
  test(`landingModeForPath(${path}) -> rendered (code is read first)`, () => {
    assert.equal(landsInRead(path), true);
    assert.equal(landingModeForPath(path), 'rendered');
  });
}
// Markdown is not code; an SVG or an XML file is not a web page; a theme, a commit message, a rebase list and text no
// reading knows keep landing in Source.
for (const [path, mode] of [
  ['/r/note.md', 'rendered'],
  ['/r/icon.svg', 'rendered'],
  ['/r/feed.xml', 'rendered'],
  ['/r/theme.css', 'source'],
  ['/r/.git/COMMIT_EDITMSG', 'source'],
  ['/r/.git/rebase-merge/git-rebase-todo', 'source'],
  ['/r/README.rst', 'source'],
  ['/r/zz-no-such-kind', 'source'],
]) {
  test(`landingModeForPath(${path}) -> ${mode} (not code that lands in Read)`, () => {
    assert.equal(landsInRead(path), false);
    assert.equal(landingModeForPath(path), mode);
  });
}
// Code from the size a large open starts at (1 MB) lands in Source, as it always did; an HTML file is its page at any size.
test('code lands in Read under 1 MB and in Source from it; an HTML file lands as its page at any size', () => {
  const oneMb = 1024 * 1024;
  assert.equal(landingModeForPath('/r/app.js', oneMb - 1), 'rendered');
  assert.equal(landingModeForPath('/r/app.js', oneMb), 'source');
  assert.equal(landingModeForPath('/r/huge.rs', 6 * 1024 * 1024), 'source');
  assert.equal(landingModeForPath('/r/page.html', 6 * 1024 * 1024), 'rendered');
  assert.equal(landingModeForPath('/r/big.md', 6 * 1024 * 1024), 'rendered');
});
