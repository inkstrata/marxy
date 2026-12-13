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
});
