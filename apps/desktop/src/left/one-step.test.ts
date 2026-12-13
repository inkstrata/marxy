// Several staged changes made one undo step, and never a wrong document when history has let some go.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocumentStore, type StoreIo } from '../document/store.ts';
import { inOneStep } from './one-step.ts';

const enc = new TextEncoder();
const dec = new TextDecoder();
const PATH = '/repo/doc.txt';
const io = { async read() { return null; }, async write() {} } as unknown as StoreIo;
const text = (s: ReturnType<ReturnType<typeof openDocumentStore>['snapshot']>): string => dec.decode(s.buffer.bytes);

/** Each step swaps the first two blocks, as a section moved past a sibling does. */
async function swapN(store: ReturnType<typeof openDocumentStore>, a: string, b: string, n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    const [x, y] = i % 2 === 0 ? [a, b] : [b, a];
    await store.apply({ range: { file: PATH, start: 0, end: x.length + y.length }, replacement: y + x, label: 'move' });
  }
}

test('small moves become one step and one undo puts the document back', async () => {
  const [a, b] = ['A'.repeat(50) + '\n', 'B'.repeat(50) + '\n'];
  const store = openDocumentStore(io, PATH, enc.encode(a + b + 'tail\n'));
  const before = store.snapshot().buffer.bytes;
  await swapN(store, a, b, 3);
  const expected = text(store.snapshot());
  assert.equal(await inOneStep(store, before, 3, 'Move section'), true);
  assert.equal(text(store.snapshot()), expected);
  assert.equal(await store.undo(), true);
  assert.equal(dec.decode(before), text(store.snapshot()));
  assert.equal(await store.undo(), false, 'one step, not three');
});

test('moves too big for the history cap leave the right document, never a wrong one', async () => {
  // The first step changes X and the second puts X back, so the net change is in Y alone: if the first step had
  // been let go and the others taken back, X would still be changed and a splice over Y would hide it.
  const x = 'X'.repeat(3_200_000) + '\n';
  const y = 'Y'.repeat(3_200_000) + '\n';
  const store = openDocumentStore(io, PATH, enc.encode(x + y + 'tail\n'));
  const before = store.snapshot().buffer.bytes;
  await store.apply({ range: { file: PATH, start: 0, end: x.length }, replacement: 'Q'.repeat(3_200_000) + '\n', label: 'one' });
  await store.apply({ range: { file: PATH, start: 0, end: x.length }, replacement: x, label: 'two' });
  await store.apply({ range: { file: PATH, start: x.length, end: x.length + y.length }, replacement: 'R'.repeat(3_200_000) + '\n', label: 'three' });
  const expected = text(store.snapshot());
  assert.equal(store.snapshot().historyTrimmed, true, 'the cap let the first change go');
  assert.equal(await inOneStep(store, before, 3, 'Move section'), false);
  assert.equal(text(store.snapshot()), expected, 'the document is what the changes made');
  assert.equal(await store.undo(), true, 'what history kept can still be undone');
});
