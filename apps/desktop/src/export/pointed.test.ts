// The files a bundle takes along because a page points to them: found where a click would find them, and only those.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { Names } from '../names/follow.ts';
import { createNames } from '../names/here.ts';
import { rememberImageRoot } from '../render/images.ts';
import { pointedFiles, readPage } from './pointed.ts';

const DOC = '/r/notes/index.md';
const FILES = [DOC, '/r/notes/plan.md', '/r/notes/my notes.md', '/r/notes/docs/plan.md', '/r/notes/img/a.png', '/r/notes/src/main.rs', '/r/docs/x.md', '/r/deep/only.md', '/r/a/same.md', '/r/b/same.md', '/p/other.md', '/p/notes/far.md'];
rememberImageRoot(DOC, '/r');

/** The files in the index, and on a disk that may hold others or lead elsewhere. */
function names(disk: readonly string[] = FILES, links: Readonly<Record<string, string>> = {}, open: readonly string[] = [DOC]): Names {
  const entries = FILES.map((path) => ({ path })) as never;
  return createNames({
    shell: {
      async realPath(p) {
        const real = links[p] ?? p;
        if (!disk.some((f) => f === real || f.startsWith(`${real}/`))) throw Object.assign(new Error('gone'), { code: 'not-found' });
        return real;
      },
      stat: async (p) => (disk.includes(p) ? { isDir: false } : disk.some((f) => f.startsWith(`${p}/`)) ? { isDir: true } : null),
      readHead: async () => new Uint8Array(1),
    },
    index: { entries: () => entries, roots: () => ['/r', '/p'], rootFor: async () => '/r' },
    open: () => open,
  });
}

const pointed = async (text: string, n: Names = names(), have: readonly string[] = [DOC]): Promise<readonly string[]> =>
  (await pointedFiles(n, DOC, (await readPage(DOC, null, async () => text))!.addresses, new Set(have))).files;

const CASES: readonly (readonly [says: string, text: string, files: readonly string[]])[] = [
  ['with a space, encoded', '[a](my%20notes.md)', ['/r/notes/my notes.md']],
  ['in angle brackets', '[a](<my notes.md>)', ['/r/notes/my notes.md']],
  ['with a title', '[a](plan.md "The plan")', ['/r/notes/plan.md']],
  ['by reference', '[a][p], [p] and [P][]\n\n[p]: plan.md "The plan"', ['/r/notes/plan.md']],
  ['from the top of the folder', '[a](/docs/x.md)', ['/r/docs/x.md']],
  ['with a heading, a question or both', '[a](plan.md#part) [b](docs/plan.md?raw=1#part)', ['/r/notes/plan.md', '/r/notes/docs/plan.md']],
  ['many times over', '[one](plan.md:68), [two](plan.md:70), [whole](./plan.md), [again](<plan.md>)', ['/r/notes/plan.md']],
  ['in a table, a quote, a heading, a note and emphasis', '# [a](plan.md)\n\n| h |\n| - |\n| [b](docs/plan.md) |\n\n> *[c](/docs/x.md)*[^n]\n\n[^n]: [d](<my notes.md>)', ['/r/notes/plan.md', '/r/notes/docs/plan.md', '/r/docs/x.md', '/r/notes/my notes.md']],
  ['a picture, and one that is a link', '![a](img/a.png "A") and [![a](img/a.png)](plan.md)', ['/r/notes/plan.md', '/r/notes/img/a.png']],
  ['in the page’s HTML', '<p align="center"><a href="plan.md"><img src="img/a.png" alt=""></a></p>\n\nAnd <a href="docs/plan.md">it</a>.', ['/r/notes/plan.md', '/r/notes/docs/plan.md', '/r/notes/img/a.png']],
  ['a name that one file here has', '[a](only.md)', ['/r/deep/only.md']],
  ['a name that several have is a choice', '[a](same.md)', []],
  ['a folder, nothing there, this page and a place in it', '[a](docs/) [b](nope.md) [c](index.md) [d](#part) [e](index.md#part)', []],
  ['out of the folder, in another place of the reader’s', '[a](../../p/other.md) [../../p/other.md](../../p/other.md) ![b](../../p/other.md) <a href="../../p/other.md">c</a>', []],
  ['in code, a comment or escaped', '`[a](plan.md)`\n\n```\n[a](plan.md)\n```\n\n<!-- [a](plan.md) <a href="plan.md"> -->\n\n\\[a](plan.md)', []],
  ['paths only written, beside the page alone', 'See `src/main.rs:12`, docs/plan.md and `docs/x.md`.\n\n```sh\ncat docs/plan.md\n```', ['/r/notes/src/main.rs', '/r/notes/docs/plan.md']],
];

test('a page points to the files here that a click on it would open, however the link is written', async () => {
  for (const [says, text, files] of CASES) assert.deepEqual([...(await pointed(text))].sort(), [...files].sort(), says);
});

test('relative links and bare paths, never a URL', async () => {
  assert.deepEqual(await pointed('See [the plan](docs/plan.md#scope), [site](https://x.y/z.md) and `src/main.rs:12`.'), ['/r/notes/docs/plan.md', '/r/notes/src/main.rs']);
});

test('a link to a line gives the file, beside the page or in a folder, and once', async () => {
  for (const href of ['plan.md:68', 'plan.md:68:3', 'plan.md:68-70', 'plan.md#part', 'plan.md']) assert.deepEqual(await pointed(`[the plan](${href})`), ['/r/notes/plan.md'], href);
  assert.deepEqual(await pointed('[the plan](docs/plan.md:68)'), ['/r/notes/docs/plan.md']);
  assert.deepEqual(await pointed('[one place](plan.md:68) and [another](plan.md:70), [the whole](plan.md)'), ['/r/notes/plan.md']);
});

test('an address with a scheme, on a drive or on another machine gives nothing', async () => {
  for (const href of ['mailto:a@b.c', 'https://x.y', 'https://x.y:8080/', 'tel:5550100', 'localhost:3000', 'C:/r/plan.md:68', 'C:\\r\\plan.md', '//host/share/plan.md:68', 'file:///r/notes/plan.md']) assert.deepEqual(await pointed(`[x](${href})`), [], href);
});

test('the disk is asked as a click asks it, and what is in the bundle already is left', async () => {
  assert.deepEqual(await pointed('[a](plan.md) ![b](img/a.png) `src/main.rs`', names([DOC])), [], 'gone since the index was made');
  assert.deepEqual(await pointed('[a](plan.md) ![b](img/a.png) `src/main.rs`', names(FILES, { '/r/notes/plan.md': '/p/other.md', '/r/notes/img/a.png': '/p/other.md', '/r/notes/src/main.rs': '/p/other.md' })), [], 'out of the repository by links on the disk');
  assert.deepEqual(await pointed('[a](plan.md) [b](docs/plan.md)', names(), [DOC, '/r/notes/plan.md']), ['/r/notes/docs/plan.md']);
});

test('only what Marxy lists, in the page’s own repository, whatever is open: a page cannot name a key into a bundle', async () => {
  const key = '/home/x/.ssh/k.pem';
  const env = '/r/notes/secret.txt';
  const disk = [...FILES, key, env, '/r/notes/only.md'];
  const every = '[a](secret.txt) `secret.txt` ./secret.txt [b](../../home/x/.ssh/k.pem)\n\n```\ncat ../../home/x/.ssh/k.pem ../../p/other.md\n```\n\n`../../p/other.md` and [c](plan.md)';
  for (const open of [[DOC], [DOC, key, env], [key, env, DOC]]) assert.deepEqual(await pointed(every, names(disk, {}, open)), ['/r/notes/plan.md'], open.join(' '));
  // Git ignores the one beside the page and lists one of that name elsewhere: a click opens the first, so neither goes in.
  assert.deepEqual(await pointed('[a](only.md)', names(disk)), []);
  // Within the repository a path may climb.
  assert.deepEqual(await pointed('`../docs/x.md`'), ['/r/docs/x.md']);
});

test('a page made to be slow is given up on, and one that cannot be read is said to be', async () => {
  assert.equal(await readPage(DOC, null, async () => `[a](plan.md)\n\n${'[b](x\n\n'.repeat(4000)}`, { limitMs: () => -1 }), null);
  assert.equal(await readPage(DOC, null, async () => `[a](plan.md)\n\n${'[b](x\n\n'.repeat(4000)}`, { gone: () => true }), null, 'nobody waits for it');
  assert.equal(await readPage(DOC, null, () => Promise.reject(new Error('gone'))), null);
});

test('200 KB of `](` and no `)` is read at once: no link can be in it', async () => {
  const text = `docs/plan.md\n${']('.repeat(100_000)}`;
  const from = process.cpuUsage();
  assert.deepEqual(await pointed(text), ['/r/notes/docs/plan.md']);
  const { user, system } = process.cpuUsage(from);
  assert.ok(user + system < 250_000, `${(user + system) / 1000} ms`);
});
