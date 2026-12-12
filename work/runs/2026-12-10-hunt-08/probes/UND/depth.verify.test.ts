import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDocumentStore } from '/D:/Dev/marxy-wt/hunt-08/apps/desktop/src/document/store.ts';
test('270 edits, undo all', async () => {
  const s = openDocumentStore({ async writeFileAtomic() {} }, '/t.md', new TextEncoder().encode('start\n'));
  for (let i = 0; i < 270; i++) await s.apply({ range: { file: '/t.md', start: 0, end: 0 }, replacement: 'x', label: 'e' });
  let n = 0; while (s.snapshot().canUndo) { await s.undo(); n++; }
  console.log('undone', n, 'dirty', s.snapshot().dirty, 'text len', s.snapshot().buffer.text.length);
  assert.equal(n, 270);
});
