import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDocumentStore } from '/D:/Dev/marxy-wt/hunt-08/apps/desktop/src/document/store.ts';
const io = { async writeFileAtomic() {} };
test('undo of a delete that made two stray bytes fuse', async () => {
  // C3 'x' A9: Source shows U+DCC3, x, U+DCA9. Reader deletes x: C3 A9 is now one e-acute.
  const s = openDocumentStore(io, '/t.txt', new Uint8Array([0x61, 0xc3, 0x78, 0xa9, 0x62]));
  assert.equal(await s.apply({ range: { file: '/t.txt', start: 2, end: 3 }, replacement: '', label: 'delete' }), true);
  console.log('after delete text:', JSON.stringify(s.snapshot().buffer.text));
  let err; try { await s.undo(); } catch (e) { err = e; }
  console.log('undo threw:', err && err.message);
  console.log('past depth still:', s.snapshot().canUndo, 'dirty', s.snapshot().dirty);
  let err2; try { await s.undo(); } catch (e) { err2 = e; } console.log('second undo threw:', err2 && err2.message);
  assert.equal(err, undefined);
});
