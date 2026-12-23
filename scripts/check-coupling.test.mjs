// check-coupling counts what ties the app's folders together, and fails only on growth.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { folderOf, grown, measure } from './check-coupling.mjs';

const at = (path, text) => ({ path: `apps/desktop/src/${path}`, text });

test('appHandle() is counted per folder, but not where the app is put together, nor in a comment', () => {
  const m = measure([
    at('view/a.ts', 'appHandle().toast();\nconst s = appHandle ().shell; // appHandle()'),
    at('commands/open.ts', 'appHandle().open();'),
    at('app.ts', 'export const appHandle = () => app; appHandle();'),
  ]);
  assert.deepEqual(m.reach, { view: 2 });
});

test('a string that looks like the start of a comment hides no call, and an optional call is one', () => {
  const m = measure([at('view/pick.ts', `el.accept = 'image/*';\nappHandle().open();\nappHandle?.();\n/** What was picked. */\nexport const picked = 1;`)]);
  assert.deepEqual(m.reach, { view: 2 });
});

test('an import of the inside of core counts, types and all; one from the package does not', () => {
  const m = measure([at('find/a.ts', `import { a } from '@marxy/core/src/x.ts';\nimport type { B } from '@marxy/core/src/y.ts';\nimport { c } from '@marxy/core';`)]);
  assert.deepEqual(m.deep, { find: 2 });
});

test('two folders that import each other are a knot once; a type-only way back is not', () => {
  const tied = [at('view/a.ts', `import { x } from '../pane/b.ts';`), at('pane/b.ts', `import { y } from '../view/a.ts';`)];
  assert.deepEqual(measure(tied).knots, ['pane view']);
  assert.deepEqual(measure([tied[0], at('pane/b.ts', `import type { Y } from '../view/a.ts';`)]).knots, []);
  assert.deepEqual(measure([at('view/a.ts', `import { x } from '../platform.ts';`), at('platform.ts', `import { y } from './view/a.ts';`)]).knots, []);
});

test('a file past 1,500 lines is held to the next hundred', () => {
  assert.deepEqual(measure([at('view/big.ts', '\n'.repeat(1512)), at('view/small.ts', '\n'.repeat(1499))]).giants, { 'view/big.ts': 1600 });
});

test('only growth is reported, by the folder or file it is in', () => {
  const recorded = { reach: { view: 2 }, deep: { find: 5 }, knots: ['pane view'], giants: { 'view/big.ts': 1600 } };
  const none = { reach: [], deep: [], knots: [], giants: [] };
  assert.deepEqual(grown(recorded, recorded), none);
  assert.deepEqual(grown({ reach: {}, deep: { find: 1 }, knots: [], giants: {} }, recorded), none);
  assert.deepEqual(grown({ reach: { view: 3, find: 1 }, deep: { find: 6 }, knots: ['find pane', 'pane view'], giants: { 'view/big.ts': 1700 } }, recorded), {
    reach: ['view 3 (recorded 2)', 'find 1 (recorded 0)'], deep: ['find 6 (recorded 5)'], knots: ['find and pane'], giants: ['view/big.ts 1700 (recorded 1600)'],
  });
  assert.equal(folderOf('apps/desktop/src/app.ts'), '.');
});
