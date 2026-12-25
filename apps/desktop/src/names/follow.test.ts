// One table of names, asked every way a reader can ask: typed in the Line, listed in the Links panel, followed as a link
// (a Markdown page, an HTML page and a Word document follow by the same call), and written in the page's text.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { AppHandle } from '../app-types.ts';
import { setAppHandle } from '../commands/app-handle.ts';
import { placeLinks } from '../left/doc-model.ts';
import { referenceNotice, referenceRows } from '../line/go-rows.ts';
import { rememberImageRoot } from '../render/images.ts';
import { followLinkFrom, followNameFrom, readLink, type Answer, type Names } from './follow.ts';
import { createNames } from './here.ts';
import { entryNamed } from './in-archive.ts';
import { hasScheme } from './link-target.ts';
import { LEADS_OUT, NOT_THERE } from './there.ts';

const DOC = '/r/docs/guide/start.md';
const FILES = ['/r/README.md', '/r/docs/plan.md', DOC, '/r/docs/guide/setup.md', '/r/docs/my file.md', '/r/src/app.ts', '/r/core/src/deep/only.ts', '/r/a/index.ts', '/r/b/index.ts', '/r/docs/b#1.md', '/p/other.md'];

/** The files in the index, and on a disk that may hold others. */
function names(index: readonly string[] = FILES, disk: readonly string[] = index, links: Readonly<Record<string, string>> = {}): Names & { looked: string[] } {
  const looked: string[] = [];
  const entries = index.map((path) => ({ path })) as never;
  const missing = () => Object.assign(new Error('gone'), { code: 'not-found' });
  const made = createNames({
    shell: {
      async realPath(p) {
        looked.push(p);
        const real = links[p] ?? p;
        if (p !== '/r' && !disk.some((f) => f === real || f.startsWith(`${real}/`))) throw missing();
        return real;
      },
      stat: async (p) => (disk.includes(p) ? { isDir: false } : disk.some((f) => f.startsWith(`${p}/`)) ? { isDir: true } : null),
      readHead: async () => new Uint8Array(1),
    },
    index: { entries: () => entries, roots: () => ['/r', '/p'], rootFor: async () => '/r' },
    open: () => [DOC, 'marxy:files:/r', 'untitled:1', null],
  });
  return { ...made, looked };
}
rememberImageRoot(DOC, '/r');

const inLine = (n: Names, name: string): string[] => {
  setAppHandle({ names: n } as unknown as AppHandle);
  return referenceRows(`${name}:1`, DOC).map((r) => r.key.slice('ref:'.length, -':1-null'.length));
};
const inPanel = (n: Names, url: string): string[] => {
  const [p] = placeLinks({ docPath: DOC, links: [{ url, line: 1 }], written: [], here: n.here(), root: n.root(DOC), places: n.places() });
  return p!.place === 'file' ? [p!.path!] : p!.place === 'several' ? p!.among!.map((l) => l.path) : [];
};
const pathsOf = (a: Answer): string[] => {
  return a.kind === 'open' ? [a.path] : a.kind === 'choose' ? a.among.map((l) => l.path) : [];
};
const followed = async (n: Names, href: string): Promise<string[]> => pathsOf(await followLinkFrom(n, DOC, href));

const CASES: readonly (readonly [says: string, name: string, leads: readonly string[], href?: string])[] = [
  ['beside the page', 'setup.md', ['/r/docs/guide/setup.md']],
  ['with a dot before it', './setup.md', ['/r/docs/guide/setup.md']],
  ['above it', '../plan.md', ['/r/docs/plan.md']],
  ['with a space, encoded in a link', '../my file.md', ['/r/docs/my file.md'], '../my%20file.md'],
  ['with a hash in its name', '../b#1.md', ['/r/docs/b#1.md'], '../b%231.md'],
  ['from a folder above', 'guide/setup.md', ['/r/docs/guide/setup.md']],
  ['from the repository’s top', 'src/app.ts', ['/r/src/app.ts']],
  ['the one file that ends so', 'deep/only.ts', ['/r/core/src/deep/only.ts']],
  ['several files end so', 'index.ts', ['/r/a/index.ts', '/r/b/index.ts']],
  ['none does', 'nope.md', []],
  ['climbing to nothing', '../nope/setup.md', []],
];

test('a name leads to the same place from the Line, the Links panel, a followed link and the page’s text', async () => {
  const n = names();
  for (const [says, name, leads, href = name] of CASES) {
    assert.deepEqual(inLine(n, name), leads, `the Line, ${says}`);
    assert.deepEqual(inPanel(n, href), leads, `the panel, ${says}`);
    assert.deepEqual(await followed(n, href), leads, `a link, ${says}`);
    assert.deepEqual(pathsOf(await followNameFrom(n, DOC, name)), leads, `the text, ${says}`);
  }
});

test('a link keeps its refusals: nothing is looked for once its spelling leads out', async () => {
  const n = names([...FILES, '/etc/x.md']);
  for (const href of ['../../../p/other.md', '..%2F..%2F..%2Fp%2Fother.md', '//host/share/setup.md', 'a/D:/setup.md', '/../x.md']) {
    const a = await followLinkFrom(n, DOC, href);
    assert.equal(a.kind, 'none', href);
    assert.doesNotMatch(a.kind === 'none' ? a.say : '', new RegExp(NOT_THERE), href);
  }
  assert.deepEqual(n.looked, [], 'and the disk is not asked');
  const [climbs] = placeLinks({ docPath: DOC, links: [{ url: '../../../p/other.md', line: 1 }], written: [], here: n.here(), root: '/r', places: ['/r', '/p'] });
  assert.equal(climbs!.place, 'dead');
  assert.match(climbs!.why!, /outside this repository/);
  assert.deepEqual(await followed(n, 'other.md'), [], 'a file of another place is not in this repository');
  assert.deepEqual(inLine(n, 'other.md'), ['/p/other.md'], 'the Line looks in every place');
});

test('an address from the repository’s top leads there, as GitHub has it, and one that names nothing there stays refused', async () => {
  const n = names([...FILES, '/etc/x.md']);
  const outside = 'That link points outside this repository and was not opened.';
  assert.deepEqual(await followLinkFrom(n, DOC, '/docs/plan.md#rollback'), { kind: 'open', open: '/r/docs/plan.md', path: '/r/docs/plan.md', folder: false, elsewhere: false, fragment: 'rollback' });
  assert.deepEqual(await followLinkFrom(n, DOC, '/etc/x.md'), { kind: 'none', say: outside }, 'the disk’s own /etc is not the repository’s');
  assert.ok(!n.looked.includes('/etc/x.md'), 'and it is not looked at');
  const panel = (url: string) => placeLinks({ docPath: DOC, links: [{ url, line: 1 }], written: [], here: n.here(), root: '/r', places: ['/r'] })[0]!;
  assert.equal(panel('/docs/plan.md').path, '/r/docs/plan.md');
  for (const href of ['//host/x.md', '/../x.md', '/D:/x.md']) assert.ok('refused' in readLink(DOC, href, '/r'), href);
});

test('a bare file name with a line is a file to a link, and what only looks like one is still a scheme', async () => {
  const n = names([...FILES, '/r/docs/guide/plan.md']);
  assert.deepEqual(await followLinkFrom(n, DOC, 'plan.md:68'), { kind: 'open', open: '/r/docs/guide/plan.md', path: '/r/docs/guide/plan.md', folder: false, elsewhere: false, fragment: 'L68' });
  for (const href of ['plan.md:68', 'plan.md:68-70', 'plan.md:6:2', 'C:/r/plan.md', 'docs/plan.md:68']) assert.equal(hasScheme(href), false, href);
  for (const href of ['example.com:8080/x', 'mailto:a@b.c', 'javascript:1', 'localhost:3000', 'plan.md:x', 'data:text/html,1']) assert.equal(hasScheme(href), true, href);
  const places = (url: string) => placeLinks({ docPath: DOC, links: [{ url, line: 1 }], written: [], here: n.here(), root: '/r', places: ['/r'] })[0]!;
  assert.deepEqual([places('plan.md:68').place, places('plan.md:68').at], ['file', 68]);
  // The first number is the line; a column after it, or the last line of a range, is not. A whole address the same.
  for (const url of ['plan.md:068', 'plan.md:68:3', './plan.md:68:3', 'plan.md:68-70', '../guide/plan.md:68:3', 'file:///r/docs/guide/plan.md:68:3']) assert.deepEqual([places(url).place, places(url).at], ['file', 68], url);
  assert.equal(places('example.com:8080/x').place, 'web');
});

test('a link in an archive’s entry names another entry, at the line it cites, and nothing outside the archive', () => {
  const from = (href: string) => entryNamed('pack/docs/README.md', href);
  for (const href of ['plan.md:68', './plan.md:68', 'plan.md:68:3', 'plan.md:68-70', 'plan.md:068', 'plan.md#L68', './plan.md#L68-L70', 'plan.md?plain=1#L68']) assert.deepEqual(from(href), { name: 'pack/docs/plan.md', line: 68 }, href);
  for (const href of ['../src/my%20app.ts#part', '../src/my%20app.ts#L0', '../src/my%20app.ts#']) assert.deepEqual(from(href), { name: 'pack/src/my app.ts' }, href);
  assert.deepEqual(from('sub/'), { name: 'pack/docs/sub' });
  for (const href of ['', '#part', '/x.md', '\\x.md', '../../../x.md', 'https://x.invalid', 'javascript:1', 'C:/x.md', 'mailto:1', 'com.example.app:open', 'b%E0%A4%A.md']) assert.equal(from(href), null, href);
});

test('a name in the text lands on its line, is looked for once on the disk, and says when it is nowhere', async () => {
  const at = async (n: Names, name: string) => {
    const a = await followNameFrom(n, DOC, name);
    return a.kind === 'open' ? [a.path, a.fragment ?? null] : a.kind === 'none' ? a.say : a.among.length;
  };
  assert.deepEqual(await at(names(), 'src/app.ts:12-18'), ['/r/src/app.ts', 'L12-L18']);
  assert.deepEqual(await at(names(), '`../plan.md#rollback`'), ['/r/docs/plan.md', 'rollback']);
  assert.deepEqual(await at(names(), 'other.md'), ['/p/other.md', null], 'a file of another of the reader’s places');
  // The index leaves `dist` out, and has not heard of the newest file: neither is marked, and asked outright each opens.
  const n = names(FILES, [...FILES, '/r/dist/app.js', '/r/docs/guide/new.md']);
  assert.deepEqual(await at(n, 'dist/app.js:3'), ['/r/dist/app.js', 'L3']);
  assert.deepEqual(await at(n, 'new.md'), ['/r/docs/guide/new.md', null]);
  assert.equal(await at(n, 'src/gone.ts:4'), 'Nothing here is called src/gone.ts · nothing was opened.');
  n.looked.length = 0;
  for (const name of ['//host/share/x.md', '\\\\host\\share\\x.md', '../../../etc/x.md', 'C:/x/y.md', 'a/NUL\0.md']) assert.match(String(await at(n, name)), /^Nothing here is called/, name);
  assert.deepEqual(n.looked, [], 'another machine, a drive or a folder outside is never looked at');
  const away = names(FILES, [...FILES, '/else/app.ts'], { '/r/src/app.ts': '/else/app.ts' });
  assert.equal(await at(away, 'src/app.ts'), LEADS_OUT, 'nor does a symlink take a name out of the repository');
});

test('a name is read from the folder its writer says, when that is in a place of the reader’s, and gains no more by it', async () => {
  const PAGE = '/logs/p/s.jsonl';
  const on = async (n: Names, name: string, cwd: string | null) => pathsOf(await followNameFrom(n, PAGE, name, cwd));
  // Each folder of `/r` is in its repository; the page is in none.
  const over = (n: Names & { looked: string[] }) => ({ ...n, rootSoon: async (doc: string) => (doc.startsWith('/r/') ? '/r' : '/logs/p'), root: (doc: string) => (doc.startsWith('/r/') ? '/r' : '/logs/p') });
  const disk = [...FILES, '/r/dist/app.js', '/etc/x.md', '/logs/p/near.md'];
  const n = over(names([...FILES, '/r/a/src/app.ts', '/etc/x.md'], disk.concat('/r/a/src/app.ts')));
  assert.deepEqual(await on(n, 'src/app.ts:3', '/r'), ['/r/src/app.ts']);
  assert.deepEqual(await on(n, 'src/app.ts:3', '/r/a/'), ['/r/a/src/app.ts'], 'the folder it was in then');
  assert.deepEqual(await on(n, 'deep/only.ts', '/r/docs'), ['/r/core/src/deep/only.ts'], 'and its repository');
  assert.deepEqual(await on(n, 'near.md', null), ['/logs/p/near.md'], 'with none said, beside the page');
  n.looked.length = 0;
  for (const cwd of ['/etc', '/', '/r/../etc', '/r/../../etc', 'etc', '', '//host/share']) assert.deepEqual(await on(n, 'x.md', cwd), [], `${cwd} is no place`);
  assert.deepEqual(n.looked.filter((p) => !p.startsWith('/logs/p')), [], 'and is never looked in');
  assert.deepEqual(await on(n, 'dist/app.js', '/r'), [], 'what the index leaves out is the page’s own repository’s to open');
  assert.deepEqual(n.looked.filter((p) => p.startsWith('/r')), []);
  assert.deepEqual(pathsOf(await followNameFrom({ ...n, rootSoon: async () => '/r' }, '/r/docs/s.jsonl', 'dist/app.js', '/r')), ['/r/dist/app.js'], 'a session kept in it may');
});

test('the disk is asked before the index, and a symlink out of the repository stays refused', async () => {
  // `index.ts` is there beside the page, though the index has not heard of it and holds two others.
  const a = await followLinkFrom(names(FILES, [...FILES, '/r/docs/guide/index.ts']), DOC, 'index.ts');
  assert.deepEqual(a, { kind: 'open', open: '/r/docs/guide/index.ts', path: '/r/docs/guide/index.ts', folder: false, elsewhere: false });
  const away = names(FILES, [...FILES, '/else/app.ts'], { '/r/src/app.ts': '/else/app.ts' });
  assert.deepEqual(await followLinkFrom(away, DOC, 'src/app.ts'), { kind: 'none', say: LEADS_OUT });
  // The index is behind: the file it holds is gone.
  assert.deepEqual(await followLinkFrom(names(FILES, FILES.filter((f) => f !== '/r/src/app.ts')), DOC, 'src/app.ts'), { kind: 'none', say: NOT_THERE });
});

test('a link lands on the line it cites or the heading it names, and one found elsewhere says so', async () => {
  const landing = async (href: string) => {
    const a = await followLinkFrom(names(), DOC, href);
    return a.kind === 'open' ? [a.path, a.fragment ?? null, a.elsewhere] : [];
  };
  assert.deepEqual(await landing('../plan.md#rollback'), ['/r/docs/plan.md', 'rollback', false]);
  assert.deepEqual(await landing('src/app.ts:12-18'), ['/r/src/app.ts', 'L12-L18', true]);
  assert.deepEqual(await landing('./setup.md:12:5'), ['/r/docs/guide/setup.md', 'L12', false]);
  assert.deepEqual(await landing('../guide/'), ['/r/docs/guide', null, false], 'a folder has no lines');
});

test('a link a hundred thousand characters long is read once', () => {
  for (const href of ['./'.repeat(50_000), `a.md${':1'.repeat(50_000)}`, `./a:${'1'.repeat(100_000)}`, '.'.repeat(100_000)]) {
    const t0 = performance.now();
    readLink(DOC, href, '/r');
    // Trying every start of it took 8.5 seconds.
    assert.ok(performance.now() - t0 < 500, `${href.slice(0, 8)} took ${performance.now() - t0} ms`);
  }
});

test('the Line says how many files it left out', () => {
  setAppHandle({ names: names(Array.from({ length: 20 }, (_, i) => `/r/p${i}/index.ts`)) } as unknown as AppHandle);
  const rows = referenceRows('index.ts:1', DOC);
  assert.equal(rows.length, 13);
  assert.equal(rows[12]!.title, 'and 8 more');
});

test('the Line gives a row for each file a reference could be, and says when there is none', () => {
  setAppHandle({ names: names() } as unknown as AppHandle);
  assert.deepEqual(referenceRows('index.ts:12-18', DOC).map((r) => [r.title, r.detail]), [['index.ts', 'a · lines 12–18'], ['index.ts', 'b · lines 12–18']]);
  assert.deepEqual(referenceRows('src/app.ts:12:5', DOC).map((r) => [r.title, r.detail]), [['src/app.ts:12:5', 'line 12']]);
  assert.deepEqual(referenceRows('plan.md', DOC), [], 'a name with no line is the file list’s');
  assert.equal(referenceNotice('src/gone.ts:12'), 'Nothing here is called src/gone.ts');
  assert.equal(referenceNotice('at 10:30'), null);
});
