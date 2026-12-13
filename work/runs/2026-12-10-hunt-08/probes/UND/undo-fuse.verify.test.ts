import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDocumentStore } from '/D:/Dev/marxy-wt/hunt-08/apps/desktop/src/document/store.ts';
const io = { async writeFileAtomic() {} };
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16)).join(' ');
test('undo after earlier edit + fuse: whole history stuck (apply path)', async () => {
  const s = openDocumentStore(io, '/t.txt', new Uint8Array([0x61, 0xc3, 0x78, 0xa9, 0x62, 0x0a]));
  await s.apply({ range: { file: '/t.txt', start: 5, end: 5 }, replacement: 'Q', label: 'older' });
  await s.apply({ range: { file: '/t.txt', start: 2, end: 3 }, replacement: '', label: 'del x' });
  let e1: any, e2: any;
  try { await s.undo(); } catch (e) { e1 = e; }
  try { await s.undo(); } catch (e) { e2 = e; }
  console.log('undo1', e1?.message, '| undo2', e2?.message, '| canUndo', s.snapshot().canUndo, '| bytes', hex(s.snapshot().buffer.bytes));
  assert.equal(e1, undefined);
});
test('redo of fuse', async () => {
  // undo of an insert of 'x' is fine (range 2..3 -> '' leaves C3 A9? no: removing x fuses) so: insert x between via apply first
  const s = openDocumentStore(io, '/t.txt', new Uint8Array([0x61, 0xc3, 0xa9, 0x62]));
  let e: any;
  try { await s.apply({ range: { file: '/t.txt', start: 2, end: 2 }, replacement: 'x', label: 'ins' }); } catch (x) { e = x; }
  console.log('insert between lead/cont threw:', e?.message, hex(s.snapshot().buffer.bytes));
});
