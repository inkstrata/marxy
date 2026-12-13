// check-whole-store finds a store write that does not say where Source is folded.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { unguarded } from './check-whole-store.mjs';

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
