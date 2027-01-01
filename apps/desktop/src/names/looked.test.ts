// Where a page's links lead, looked at ahead of a click: what the disk says goes before what the index says, a few are
// asked at a time, and an answer stands until the files here change.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { placeLinks, type PlacedLink } from '../left/doc-model.ts';
import { rememberImageRoot } from '../render/images.ts';
import type { Names } from './follow.ts';
import { createNames } from './here.ts';
import { lookAhead, lookedFrom, notLooked, type Asked } from './looked.ts';

const DOC = '/r/docs/start.md';
rememberImageRoot(DOC, '/r');

function world(index: string[], disk: string[]): { names: Names; most: () => number; asked: () => number; add: (path: string) => void } {
  let entries = index.map((path) => ({ path })) as never;
  let now = 0;
  let most = 0;
  let asked = 0;
  const names = createNames({
    shell: {
      async realPath(p) {
        if (p === '/r') return p;
        asked++;
        most = Math.max(most, ++now);
        await new Promise((r) => setTimeout(r, 0));
        now--;
        if (p === '/r/docs/away.md') return '/etc/away.md';
        if (!disk.some((f) => f === p || f.startsWith(`${p}/`))) throw Object.assign(new Error('gone'), { code: 'not-found' });
        return p;
      },
      stat: async (p) => (disk.includes(p) ? { isDir: false } : disk.some((f) => f.startsWith(`${p}/`)) ? { isDir: true } : null),
      readHead: async () => assert.fail('a list reads no file: one kept online would be fetched'),
    },
    index: { entries: () => entries, roots: () => ['/r'], rootFor: async () => '/r' },
    open: () => [DOC],
  });
  return { names, most: () => most, asked: () => asked, add: (path) => void (entries = [...index, path].map((p) => ({ path: p })) as never) };
}

const place = (names: Names, urls: string[], written: string[] = []): PlacedLink[] =>
  placeLinks({
    docPath: DOC,
    links: urls.map((url, i) => ({ url, line: i + 1 })),
    written: written.map((w, i) => ({ w, line: urls.length + i + 1 })),
    here: names.here(),
    root: names.root(DOC),
    places: names.places(),
    looked: lookedFrom(names, DOC).at,
  });
const asksOf = (xs: readonly PlacedLink[]): Asked[] => xs.flatMap((x) => (x.ask ? [x.ask] : []));

test('each link stands where a click takes it once the disk is asked, and is not said to lead nowhere before', async () => {
  const disk = [DOC, '/r/docs/plan.md', '/r/docs/out/report.md', '/r/top/x.md', '/r/a/same.md', '/r/b/same.md', '/r/same/same.md', '/r/docs/away.md'];
  // The index has not heard that gone.md left, and holds nothing git ignores (`out/`, `top/`).
  const { names } = world([DOC, '/r/docs/plan.md', '/r/docs/gone.md', '/r/docs/away.md', '/r/a/same.md', '/r/b/same.md'], disk);
  const urls = ['plan.md#x', 'out/report.md:3', '/top/x.md', 'gone.md', 'nope.md', 'same.md', 'away.md', '../../etc/x.md', 'file:///r/docs/plan.md', 'https://a.example', 'data:text/plain,x', '#here', 'out/'];
  const before = place(names, urls, ['docs/gone.md']);
  assert.deepEqual(before.map((p) => p.place), ['file', 'unlooked', 'unlooked', 'file', 'unlooked', 'several', 'file', 'dead', 'file', 'web', 'web', 'self', 'unlooked', 'file']);
  await lookAhead(names, DOC, asksOf(before), () => false);
  const after = place(names, urls, ['docs/gone.md']);
  assert.deepEqual(after.map((p) => [p.w, p.place, p.path ?? null]), [
    ['plan.md#x', 'file', '/r/docs/plan.md'],
    ['out/report.md:3', 'file', '/r/docs/out/report.md'],
    ['/top/x.md', 'file', '/r/top/x.md'],
    ['gone.md', 'dead', null],
    ['nope.md', 'dead', null],
    ['same.md', 'several', null],
    ['away.md', 'dead', null],
    ['../../etc/x.md', 'dead', null],
    ['file:///r/docs/plan.md', 'file', '/r/docs/plan.md'],
    ['https://a.example', 'web', null],
    ['data:text/plain,x', 'web', null],
    ['#here', 'self', null],
    ['out/', 'file', '/r/docs/out'],
  ]);
  const why = (w: string) => after.find((p) => p.w === w)!.why;
  assert.equal(why('nope.md'), undefined, 'nothing is there, which its place says');
  assert.match(why('away.md')!, /through a link on the disk/);
  assert.match(why('../../etc/x.md')!, /outside this repository/);
  assert.match(why('file:///r/docs/plan.md')!, /a drive or a scheme/, 'the list opens it, and says that the page does not');
  assert.match(why('data:text/plain,x')!, /a scheme/);
  assert.equal(after[1]!.at, 3);
  assert.equal(after[12]!.folder, true);
});

test('a page’s links are asked about a few at a time, once, and again when the files here change', async () => {
  const w = world([DOC], [DOC]);
  const asks = Array.from({ length: 100 }, (_, i): Asked => ({ by: 'link', written: `n${i}.md` }));
  await lookAhead(w.names, DOC, asks, () => false);
  assert.equal(w.asked(), 100);
  assert.ok(w.most() <= 8, `${w.most()} at once`);
  const { turn } = lookedFrom(w.names, DOC);
  assert.deepEqual(notLooked(w.names, DOC, asks), []);
  w.add('/r/docs/new.md');
  assert.equal(notLooked(w.names, DOC, asks).length, 100);
  assert.equal(lookedFrom(w.names, DOC).at(asks[0]!)?.kind, 'none', 'what was heard is still told');
  await lookAhead(w.names, DOC, asks, () => false);
  assert.equal(lookedFrom(w.names, DOC).turn, turn, 'nothing new, nothing to draw');
  let turns = 0;
  await lookAhead(w.names, '/r/docs/other.md', asks, () => ++turns > 2);
  assert.equal(w.asked(), 216, 'ended between two turns');
});
