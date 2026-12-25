// check-whole-store finds a store write that does not say where Source is folded.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { badNotes, overCounted, readsOf, unguarded } from './check-whole-store.mjs';

test('a store.apply, undo or redo with no folded note is found; one with the note on or just above it is not', () => {
  assert.deepEqual(unguarded('await store.apply({ a });'), [1]);
  assert.deepEqual(unguarded('x();\nawait store.undo();\nawait doc.store.redo();'), [2, 3]);
  assert.deepEqual(unguarded('// folded: the caller\nawait store.apply({ a });'), []);
  assert.deepEqual(unguarded('await store.apply({ a }); // folded: above'), []);
  assert.deepEqual(unguarded('// folded: x\n\n\n\nawait store.apply({ a });'), [5]);
  assert.deepEqual(unguarded('const n = stores.apply(1); applyDocumentMutation(store, {});'), []);
  assert.deepEqual(unguarded('await stores.apply(1);'), []);
});

test('a renamed receiver and a call split over lines are found; a call named in a comment is not', () => {
  assert.deepEqual(unguarded('await s.undo();'), [1]);
  assert.deepEqual(unguarded('x();\nawait target.apply({ a });'), [2]);
  assert.deepEqual(unguarded('await base.document.redo();'), [1]);
  assert.deepEqual(unguarded('const ok = await doc.store\n  .apply(\n    { range },\n  );'), [2]);
  assert.deepEqual(unguarded('const ok = await view.store.apply(\n  {\n range });'), [1]);
  assert.deepEqual(unguarded('// store.undo() is called below\nawait fine();'), []);
  assert.deepEqual(unguarded('/* s.apply({ x }) */ run();'), []);
  assert.deepEqual(unguarded('// folded: caller\nawait s.undo();'), []);
});

test('a snapshot read for its text, its parse or whole is counted; a fact about the document is not, nor a comment', () => {
  assert.equal(readsOf('store.snapshot().buffer.bytes; s?.snapshot().ast; show(store.snapshot(), x);'), 3);
  assert.equal(readsOf('const snap = store.snapshot();\nconst b = shown?.snapshot?.().buffer;'), 2);
  assert.equal(readsOf('s.snapshot().path; s.snapshot().dirty; s.snapshot()?.version; s\n.snapshot()\n.disk;'), 0);
  assert.equal(readsOf('// store.snapshot().buffer\n/* x.snapshot() */ asTyped(store);'), 0);
});

test('a read that says why typing is not folded in is not counted; one with no note, or one too far under it, is', () => {
  assert.equal(readsOf('const s = store.snapshot();'), 1);
  assert.equal(readsOf('const s = store.snapshot(); // unfolded: a redraw'), 0);
  assert.equal(readsOf('// unfolded: a redraw\nconst s = store.snapshot();'), 0);
  assert.equal(readsOf('// unfolded: a redraw\n\n\nconst s = store.snapshot();'), 0);
  assert.equal(readsOf('// unfolded: a redraw\n\n\n\nconst s = store.snapshot();'), 1);
  assert.equal(readsOf('const s = store.snapshot();\n// unfolded: a redraw'), 1);
  assert.equal(readsOf('// folded: the caller\nconst s = store.snapshot();'), 1);
});

test('one note answers for one line of reads, not for the next', () => {
  assert.equal(readsOf('// unfolded: a redraw\nask(a.snapshot(), () => b.snapshot().buffer);'), 0);
  assert.equal(readsOf('// unfolded: a redraw\nconst a = s.snapshot();\nconst b = t.snapshot();'), 1);
  assert.equal(readsOf('const a = s.snapshot(); // unfolded: a redraw\nconst b = t.snapshot();'), 1);
});

test('a note with no reason, or with no read at or under it, is refused, and answers for nothing', () => {
  assert.equal(badNotes('// unfolded:\nconst s = store.snapshot();').length, 1);
  assert.match(badNotes('x();\nconst s = store.snapshot(); // unfolded:  ')[0], /^2: .*no reason/);
  assert.equal(readsOf('// unfolded:\nconst s = store.snapshot();'), 1);
  assert.match(badNotes('// unfolded: a redraw\nx();')[0], /^1: .*no read/);
  assert.equal(badNotes('// unfolded: a redraw\nconst p = store.snapshot().path;').length, 1);
  assert.equal(badNotes('// unfolded: a redraw\n\n\n\nconst s = store.snapshot();').length, 1);
  assert.deepEqual(badNotes('// unfolded: a redraw\nconst s = store.snapshot();'), []);
});

test('a file that reads more often than recorded fails, a new one included; one at or under its count does not', () => {
  assert.deepEqual(overCounted({ a: 2, b: 1 }, { a: 2, b: 3 }), []);
  assert.equal(overCounted({ a: 3 }, { a: 2 }).length, 1);
  assert.deepEqual(overCounted({ fresh: 1 }, {}), ['fresh: 1 reads of a snapshot, 0 recorded']);
});
