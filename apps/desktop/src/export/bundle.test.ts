// A bundle's list before it is built: which files that may hold secrets are kept out, which links will not work once it is
// unpacked, and that the ones said to work do, worked out again here from the paths in the zip.
import { strict as assert } from 'node:assert';
import { posix } from 'node:path';
import { test } from 'node:test';
import { createNames } from '../names/here.ts';
import { rememberImageRoot } from '../render/images.ts';
import { packed, surveyBundle, type Packed, type Survey } from './bundle.ts';
import { brokenWords } from './bundle-links.ts';
import { readPage } from './pointed.ts';

const enc = new TextEncoder();
const DOC = '/r/notes/index.md';

/** A repository at `/r` with these files, all listed but `unlisted`; `real` says where a path leads on a disk that is not as strict as this one. */
function repo(files: Readonly<Record<string, string>>, { unlisted = {}, real = (p: string) => p }: { unlisted?: Readonly<Record<string, string>>; real?: (p: string) => string } = {}) {
  const disk: Readonly<Record<string, string>> = { ...files, ...unlisted };
  const paths = Object.keys(disk);
  for (const path of paths) rememberImageRoot(path, '/r');
  const entries = Object.keys(files).map((path) => ({ path })) as never;
  const names = createNames({
    shell: {
      async realPath(p) {
        const at = real(p);
        if (!paths.some((f) => f === at || f.startsWith(`${at}/`))) throw Object.assign(new Error('gone'), { code: 'not-found' });
        return at;
      },
      stat: async (p) => (paths.includes(real(p)) ? { isDir: false } : paths.some((f) => f.startsWith(`${p}/`)) ? { isDir: true } : null),
      readHead: () => Promise.reject(new Error('the list reads no file it only names')),
    },
    index: { entries: () => entries, roots: () => ['/r'], rootFor: async () => '/r' },
    open: () => [],
  });
  return async (ticked: readonly string[], pointed: boolean, said: Readonly<Record<string, boolean>> = {}, manifest = true): Promise<{ survey: Survey; goes: Packed }> => {
    const survey = await surveyBundle({ ticked, pointed, names, read: (path) => readPage(path, null, async () => disk[path]!), gone: () => false });
    return { survey: survey!, goes: packed(survey!, { pointed, manifest }, new Map(Object.entries(said))) };
  };
}

/** Each link said not to work, with why, in the order of the page. */
const why = (goes: Packed, page = DOC): Record<string, string> => Object.fromEntries(goes.layout.broken.filter((b) => b.page === page).map((b) => [b.written, b.why]));
const zipped = (goes: Packed): string[] => [...goes.layout.at.values()].sort();

test('a file that may hold secrets, linked from a page, stays out until the reader lets that one in', async () => {
  const files = { [DOC]: '[a](.env) [b](keys/id_rsa) [c](keys/server.pem) [d](keys/id_rsa.pub) [e](plan.md) and `deploy/.env.local`', '/r/notes/.env': 'K=1', '/r/notes/keys/id_rsa': 'k', '/r/notes/keys/server.pem': 'k', '/r/notes/keys/id_rsa.pub': 'p', '/r/notes/plan.md': '# Plan', '/r/notes/deploy/.env.local': 'K=1' };
  const at = repo(files);
  const { goes } = await at([DOC], true);
  assert.deepEqual(zipped(goes), ['notes/index.md', 'notes/keys/id_rsa.pub', 'notes/plan.md']);
  assert.deepEqual([...goes.held].sort(), ['/r/notes/.env', '/r/notes/deploy/.env.local', '/r/notes/keys/id_rsa', '/r/notes/keys/server.pem']);
  assert.deepEqual(why(goes), { '.env': 'secret', 'keys/id_rsa': 'secret', 'keys/server.pem': 'secret' });
  const one = (await at([DOC], true, { '/r/notes/.env': true })).goes;
  assert.deepEqual(zipped(one), ['notes/.env', 'notes/index.md', 'notes/keys/id_rsa.pub', 'notes/plan.md'], 'that file, and no other');
  assert.deepEqual([one.secrets.length, one.held.length], [4, 3], 'the one let in is still said');
  // Not asked for, none goes in and none is a question.
  assert.deepEqual((await at([DOC], false)).goes.secrets, []);
});

test('a file that may hold secrets, ticked in Places, is said and goes in, and can be taken out of the bundle here', async () => {
  const at = repo({ [DOC]: '[a](.env)', '/r/notes/.env': 'K=1' });
  const { goes } = await at([DOC, '/r/notes/.env'], false);
  assert.deepEqual([goes.secrets, goes.held, goes.ticked], [['/r/notes/.env'], [], [DOC, '/r/notes/.env']]);
  const out = (await at([DOC, '/r/notes/.env'], false, { '/r/notes/.env': false })).goes;
  assert.deepEqual([zipped(out), out.held, why(out)], [['notes/index.md'], ['/r/notes/.env'], { '.env': 'secret' }]);
});

test('each link that will not work once unpacked is said, with why; those that will are not', async () => {
  const text = [
    '# Index\n\n<a id="own"></a>\n',
    '[ok](plan.md) [ok](plan.md#the-parts) [ok](plan.md:3) [ok](plan.md#L3) [ok](plan.md#raw) [ok](#index) [ok](#own) [ok](#top) [ok](img/) [ok](my%20notes.md) ![ok](img/a.png) [ok](https://x.y/z.md) [ok](mailto:a@b.c) [ok](//host/x)',
    '[x](gone.md) [x](ignored.md) [x](../../out.md) [x](same.md) [x](../lib/) [x](/notes/plan.md) [x](only.md) [x](plan.md#no-such) [x](#nowhere) [x](what%3F.md) [x](aux.md) ![x](img/gone.png)',
  ].join('\n');
  const files = { [DOC]: text, '/r/notes/plan.md': '# Plan\n\n## The parts\n\n<h2 id="raw">Raw</h2>\n', '/r/notes/my notes.md': 'x', '/r/notes/img/a.png': 'x', '/r/a/same.md': 'x', '/r/b/same.md': 'x', '/r/lib/x.ts': 'x', '/r/notes/deep/only.md': 'x', '/r/notes/what?.md': 'x', '/r/notes/aux.md': 'x' };
  const at = repo(files, { unlisted: { '/r/notes/ignored.md': 'x' } });
  const { goes } = await at([DOC], true);
  assert.deepEqual(why(goes), {
    'gone.md': 'missing', 'ignored.md': 'unlisted', '../../out.md': 'outside', 'same.md': 'several', '../lib/': 'folder', '/notes/plan.md': 'top',
    'only.md': 'name', 'plan.md#no-such': 'place', '#nowhere': 'place', 'what%3F.md': 'windows', 'aux.md': 'windows', 'img/gone.png': 'missing',
  });
  const words = brokenWords(goes.layout.broken, goes.layout.at).join('\n');
  assert.match(words, /- In notes\/index\.md: `gone\.md` leads to nothing on this computer either/);
  assert.equal(words.split('\n').length, 12);
  // Left out by the reader's choice, each link to one is said too.
  assert.deepEqual(Object.entries(why((await at([DOC], false)).goes)).filter(([, w]) => w === 'left').map(([l]) => l).sort(), ['/notes/plan.md', 'aux.md', 'img/a.png', 'my%20notes.md', 'only.md', 'plan.md', 'plan.md#L3', 'plan.md#no-such', 'plan.md#raw', 'plan.md#the-parts', 'plan.md:3', 'what%3F.md']);
});

test('a file from outside the ticked files’ folder keeps its folders, so the link to it works', async () => {
  const files = { '/r/docs/a/index.md': '[x](../../lib/src/main.rs) [y](../b/y.md)', '/r/lib/src/main.rs': 'x', '/r/docs/b/y.md': '[back](../a/index.md) and [on](z.md)', '/r/docs/b/z.md': 'z' };
  const { goes } = await repo(files)(['/r/docs/a/index.md'], true);
  assert.deepEqual(zipped(goes), ['r/docs/a/index.md', 'r/docs/b/y.md', 'r/lib/src/main.rs']);
  // Where each link leads from where its page lies in the zip.
  for (const [from, to] of [['a/index.md', '../../lib/src/main.rs'], ['a/index.md', '../b/y.md'], ['b/y.md', '../a/index.md']] as const) assert.ok(zipped(goes).includes(posix.join('r/docs', posix.dirname(from), to)), to);
  assert.deepEqual(goes.layout.broken, [{ page: '/r/docs/b/y.md', written: 'z.md', why: 'left' }], 'the links of a page that came along are looked at too');
});

test('a name whose accents the disk stores apart is packed the way the link writes it; other capitals are said', async () => {
  const stored = '/r/notes/cafe\u0301.md';
  const mac = (p: string): string => Object.keys(files).find((f) => f.normalize('NFC').toLowerCase() === p.normalize('NFC').toLowerCase()) ?? p;
  const files = { [DOC]: '[a](caf%C3%A9.md)', [stored]: 'x', '/r/notes/Plan.md': 'x' };
  const { goes } = await repo(files, { real: mac })([DOC], true);
  assert.equal(goes.layout.at.get(stored), 'notes/caf\u00e9.md');
  assert.deepEqual(goes.layout.broken, []);
  // A link that spells it as the disk does leaves it so.
  const asStored = await repo({ ...files, [DOC]: '[a](cafe%CC%81.md)' }, { real: mac })([DOC], true);
  assert.equal(asStored.goes.layout.at.get(stored), 'notes/cafe\u0301.md');
  const capitals = await repo({ ...files, [DOC]: '[a](plan.md) [b](Plan.md)' }, { real: mac })([DOC], true);
  assert.deepEqual(capitals.goes.pointed, ['/r/notes/Plan.md'], 'a disk that opens it in any capitals puts it in once');
  assert.deepEqual(why(capitals.goes), { 'plan.md': 'spelling' });
});

test('a page packed beside the manifest gives way, and a link to it is said', async () => {
  const { goes } = await repo({ '/index.md': '[m](manifest.md)', '/manifest.md': 'x' })(['/index.md', '/manifest.md'], false);
  assert.deepEqual([zipped(goes), goes.layout.broken.map((b) => b.why)], [['index.md', 'manifest (2).md'], ['name']]);
});

test('a page whose links cannot be read is said, and nobody waiting ends the look', async () => {
  const names = createNames({ shell: { realPath: async (p) => p, stat: async () => null, readHead: async () => enc.encode('') }, index: { entries: () => [] as never, roots: () => ['/r'], rootFor: async () => '/r' }, open: () => [] });
  const ask = { ticked: [DOC], pointed: true, names, read: async () => null, gone: () => false };
  assert.deepEqual((await surveyBundle(ask))!.unread, ['index.md']);
  assert.equal(await surveyBundle({ ...ask, gone: () => true }), null);
});
