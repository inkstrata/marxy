// Saved sets of tabs follow a file that is renamed.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { moveSets } from './sets.ts';

test('a set names a renamed file by its new name, in its tabs and in what each pane shows', () => {
  const other = { name: 'other', tabs: ['/r/c.md'], shown: ['/r/c.md'] };
  const sets = [{ name: 'draft', tabs: ['/r/a.md', '/r/b.md'], shown: ['/r/b.md'] }, other];
  assert.deepEqual(moveSets(sets, { from: '/r/b.md', to: '/r/z.md', folder: false }), [{ name: 'draft', tabs: ['/r/a.md', '/r/z.md'], shown: ['/r/z.md'] }, other]);
  assert.equal(moveSets(sets, { from: '/r/x.md', to: '/r/z.md', folder: false }), null);
});
