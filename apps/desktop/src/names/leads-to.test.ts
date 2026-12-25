import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { filesHere, leadsTo, readName, typedLeads, whereOf, type From } from './leads-to.ts';

const paths = (name: string, from: From, files: readonly string[]): string[] => typedLeads(name, from, filesHere(files)).map((l) => l.path);
const nowhere: From = { doc: null, root: null, places: [] };
const at = (doc: string, root: string, places: readonly string[] = [root]): From => ({ doc, root, places });

test('a written name: its path, its line, its range, its heading', () => {
  assert.deepEqual(readName('docs/plan.md:12-18'), { path: 'docs/plan.md', line: 12, to: 18 });
  assert.deepEqual(readName('`src/watcher.ts:31`'), { path: 'src/watcher.ts', line: 31 });
  assert.deepEqual(readName('C:/r/a.md:3'), { path: 'C:/r/a.md', line: 3 });
  assert.deepEqual(readName('src/app.ts:12:5'), { path: 'src/app.ts', line: 12 }, 'a column is not part of the name');
  assert.deepEqual(readName('src/app.ts:12:5-14:2'), { path: 'src/app.ts', line: 12, to: 14 });
  assert.deepEqual(readName('src/app.ts:12, :40-52'), { path: 'src/app.ts', line: 12 });
  assert.deepEqual(readName('src/app.ts#L12-L20'), { path: 'src/app.ts', line: 12, to: 20 });
  assert.deepEqual(readName('a.ts:18-12'), { path: 'a.ts', line: 18 });
  assert.deepEqual(readName('plan.md#rollback'), { path: 'plan.md', anchor: 'rollback' });
  assert.deepEqual(readName('c#/a.cs'), { path: 'c#/a.cs' });
  assert.deepEqual(readName('plan.md'), { path: 'plan.md' });
  assert.deepEqual(readName('12'), { path: '12' });
  assert.equal(readName('plan.md:0'), null);
  assert.equal(readName('  '), null);
  assert.equal(readName(`${'a/'.repeat(2000)}b.md:1`), null, 'longer than a path');
});

test('a reference typed in the Line: as written, beside the page, by its ending', () => {
  const files = ['/w/docs/plan.md', '/w/src/watcher.ts', '/x/src/watcher.ts'];
  assert.deepEqual(paths('/w/docs/plan.md', nowhere, files), ['/w/docs/plan.md']);
  assert.deepEqual(paths('plan.md', at('/w/docs/other.md', '/w'), files), ['/w/docs/plan.md']);
  assert.deepEqual(paths('docs/plan.md', nowhere, files), ['/w/docs/plan.md']);
  assert.deepEqual(paths('src/watcher.ts', at('/x/README.md', '/x'), files), ['/x/src/watcher.ts']);
  assert.deepEqual(paths('src/watcher.ts', nowhere, files), ['/w/src/watcher.ts', '/x/src/watcher.ts'], 'two, and no page to choose by');
  assert.deepEqual(paths('nope.md', nowhere, files), []);
});

test('on Windows either slash and any case match, and the answer is spelled as the index spells it', () => {
  const files = ['C:/w/Docs/Plan.md', 'C:/w/src/watcher.ts', 'C:/x/src/watcher.ts'];
  assert.deepEqual(paths('docs\\plan.md', nowhere, files), ['C:/w/Docs/Plan.md']);
  assert.deepEqual(paths('C:\\W\\docs\\plan.md', nowhere, files), ['C:/w/Docs/Plan.md']);
  assert.deepEqual(paths('plan.md', at('C:\\w\\docs\\other.md', 'C:/w'), files), ['C:/w/Docs/Plan.md']);
  assert.deepEqual(paths('src/watcher.ts', at('c:\\X\\README.md', 'c:/X'), files), ['C:/x/src/watcher.ts']);
  assert.deepEqual(leadsTo('docs/', at('C:/w/README.md', 'C:/w'), filesHere(files)), [{ path: 'C:/w/Docs', folder: true }]);
  // Elsewhere a backslash is a name character and case counts.
  assert.deepEqual(paths('a\\b.md', nowhere, ['/w/a\\b.md', '/w/a/b.md']), ['/w/a\\b.md']);
  assert.deepEqual(paths('PLAN.md', nowhere, ['/w/plan.md']), []);
});

test('the nearest folder above the page wins, and none above the repository is asked', () => {
  const files = ['/r/src/a.ts', '/r/pkg/src/a.ts', '/src/a.ts', '/r/pkg/docs/x.md'];
  assert.deepEqual(paths('src/a.ts', at('/r/pkg/docs/x.md', '/r'), files), ['/r/pkg/src/a.ts']);
  assert.deepEqual(leadsTo('src/b.ts', at('/r/pkg/docs/x.md', '/r'), filesHere([...files, '/src/b.ts'])), []);
});

test('a page never leads by an ending into another place, only by a name written from that place’s top; the Line looks everywhere', () => {
  const files = ['/r/docs/x.md', '/p/src/deep/tool.ts', '/p/notes/todo.md'];
  const from = at('/r/docs/x.md', '/r', ['/r', '/p']);
  assert.deepEqual(leadsTo('deep/tool.ts', from, filesHere(files)), []);
  assert.deepEqual(leadsTo('notes/todo.md', from, filesHere(files)).map((l) => l.path), ['/p/notes/todo.md']);
  assert.deepEqual(paths('deep/tool.ts', from, files), ['/p/src/deep/tool.ts']);
});

test('several are all given, the likeliest first: from a place’s top, then nearest the page, then the least deep', () => {
  const files = ['/r/a/b/c/index.ts', '/r/a/index.ts', '/r/z/index.ts', '/r/z/docs/deep/x.md'];
  assert.deepEqual(leadsTo('index.ts', at('/r/y/x.md', '/r'), filesHere(files)).map((l) => l.path), ['/r/a/index.ts', '/r/z/index.ts', '/r/a/b/c/index.ts']);
  assert.deepEqual(leadsTo('index.ts', { doc: null, root: null, places: ['/r/z'] }, filesHere(files)).map((l) => l.path), ['/r/z/index.ts'], 'the one at a place’s top');
});

test('a name that climbs is read from beside the page alone; a home folder, a dot and nothing are no names', () => {
  const files = ['/r/docs/x.md', '/r/plan.md', '/r/a/plan.md'];
  const from = at('/r/docs/x.md', '/r');
  assert.deepEqual(paths('../plan.md', from, files), ['/r/plan.md']);
  assert.deepEqual(paths('../../plan.md', from, files), []);
  for (const name of ['~/plan.md', '.', './', '', '/']) assert.deepEqual(paths(name, from, files), [], name);
});

test('the choices of a name are told apart by their folder in the repository', () => {
  assert.equal(whereOf({ path: '/r/a/b/index.ts', folder: false }, '/r'), 'a/b');
  assert.equal(whereOf({ path: '/r/index.ts', folder: false }, '/r'), 'r');
  assert.equal(whereOf({ path: '/p/index.ts', folder: false }, '/r'), '/p');
});

test('a name is answered from the table alone: 100,000 files, and a page of 2,000 names', (t) => {
  const files: string[] = [];
  for (let i = 0; i < 100_000; i++) files.push(`/r/packages/p${i % 200}/src/part${i % 1000}/${i % 20 === 0 ? 'index' : `file${i}`}.ts`);
  const t0 = performance.now();
  const here = filesHere(files);
  const t1 = performance.now();
  const from = at('/r/packages/p7/docs/notes/plan.md', '/r');
  let several = 0;
  for (let i = 0; i < 2_000; i++) if (leadsTo(i % 10 === 0 ? 'index.ts' : i % 3 === 0 ? `nowhere/f${i}.ts` : `src/part${i % 1000}/file${i}.ts`, from, here).length > 1) several++;
  t.diagnostic(`table ${(t1 - t0).toFixed(0)} ms, 2,000 names ${(performance.now() - t1).toFixed(0)} ms, ${several} of them several files`);
  assert.equal(several, 200);
});
