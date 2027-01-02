// The shape of a name written in a page's text, and which names are marked once it is known where they lead.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { filesHere, leadsTo, readName } from './leads-to.ts';
import { markOf } from './marks.ts';
import { namesIn, readsAsName } from './written.ts';

const found = (text: string): string[] => {
  const at = namesIn(text);
  return Array.from({ length: at.length / 2 }, (_, i) => text.slice(at[2 * i], at[2 * i + 1]));
};

test('a path, a path with a line and a file’s name are found in plain words, without the sentence’s stops', () => {
  assert.deepEqual(found('See src/app.ts:12-18, then docs/plan.md. Is it README.md?'), ['src/app.ts:12-18', 'docs/plan.md', 'README.md']);
  assert.deepEqual(found('(in packages/core/) and “plan.md#rollback”; ../notes.md… and .gitignore'), ['packages/core/', 'plan.md#rollback', '../notes.md', '.gitignore']);
  assert.deepEqual(found('plan.md—and C:\\Dev\\a.ts:4'), ['plan.md', 'C:\\Dev\\a.ts:4']);
  assert.deepEqual(found('Version 0.3 took 1.5 s at 12:30, 50% of it. Wait... https://a.b/c.md or ada@a.org'), []);
  assert.deepEqual(found('A sentence with none of them.'), []);
});

test('a word with neither a slash nor an ending is no name', () => {
  for (const text of ['docs', 'src', 'git status', '', '...', 'https://a.b/c.ts', 'x'.repeat(2000) + '/a.ts']) assert.equal(readsAsName(text), false, text.slice(0, 20));
  for (const text of ['docs/', 'a.ts', 'a.ts:12', 'my notes.md', 'src/app.ts#L3', '..\\a.ts']) assert.equal(readsAsName(text), true, text);
});

test('a line of a million characters is read once', () => {
  for (const text of ['.'.repeat(1e6), 'a/'.repeat(5e5), `${'.'.repeat(1000)}x `.repeat(1000), 'a.b '.repeat(2.5e5), `${':1'.repeat(500)} `.repeat(1000), `${'x'.repeat(1e6)}/a.ts`, 'x'.repeat(1000).concat('/ ').repeat(1000)]) {
    const t0 = performance.now();
    namesIn(text);
    assert.ok(performance.now() - t0 < 2000, `${text.slice(0, 6)} took ${performance.now() - t0} ms`);
  }
});

test('only a name that leads to another file, or to a line, is marked, and its tooltip says where', () => {
  const here = filesHere(['/r/docs/a.md', '/r/docs/plan.md', '/r/src/app.ts', '/r/a/index.ts', '/r/b/index.ts', '/r/.github/x.yml'], false);
  const mark = (written: string) => {
    const name = readName(written)!;
    return markOf(name, leadsTo(name.path, { doc: '/r/docs/a.md', root: '/r', places: [] }, here), '/r/docs/a.md', '/r');
  };
  assert.deepEqual(mark('app.ts:12-18'), { how: 'one', says: 'src/app.ts · lines 12–18', cites: true });
  assert.deepEqual(mark('plan.md:3'), { how: 'one', says: 'docs/plan.md · line 3', cites: true });
  assert.deepEqual(mark('src/'), { how: 'one', says: 'r/src/', cites: false }, 'from the repository’s own folder, as a list of them says it');
  assert.deepEqual(mark('index.ts'), { how: 'several', says: 'Could be any of 2 here', cites: false });
  assert.deepEqual(mark('a.md:4'), { how: 'one', says: 'docs/a.md · line 4', cites: true });
  for (const none of ['a.md', 'gone.ts', '.github', 'example.com']) assert.equal(mark(none), null, none);
});

test('a match a search tool printed is the file and its line, whatever the line says', () => {
  const names = (text: string): string[] => {
    const at = namesIn(text);
    return Array.from({ length: at.length / 2 }, (_, i) => text.slice(at[2 * i], at[2 * i + 1]));
  };
  assert.deepEqual(names('src/app.ts:212:const n = 1'), ['src/app.ts:212']);
  assert.deepEqual(names('src/app.ts:212:7:const n = 1'), ['src/app.ts:212:7']);
  assert.deepEqual(names('see src/app.ts:212: it fails'), ['src/app.ts:212']);
  assert.deepEqual(names('C:\\work\\app.ts:3:x'), ['C:\\work\\app.ts:3']);
});
