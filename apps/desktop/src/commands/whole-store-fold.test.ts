// Every writer of a whole store folds the Source text typed in any pane first, whichever pane is focused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setAppHandle } from './app-handle.ts';
import { undoDocumentEdit, foldWholeStore } from './edits.ts';
import type { AppHandle } from '../app.ts';
import { openDocumentStore, type DocumentStore } from '../document/store.ts';
import { restoreCopy } from '../versions/restore.ts';

const enc = new TextEncoder();
const dec = new TextDecoder();
const PATH = '/d/a.md';

function open(text: string): DocumentStore {
  return openDocumentStore({ async writeFileAtomic() {}, async peekFile() { return enc.encode(text); } }, PATH, enc.encode(text));
}

/** A window whose focused pane shows another document, while a second pane over `store` holds typed Source text. */
function windowWith(store: DocumentStore, typed: string): { folds: () => number } {
  let pending: string | null = typed;
  let folds = 0;
  setAppHandle({
    document: () => null,
    hasUnfoldedSource: () => false,
    foldSource: async () => {},
    async foldSourceOf(s: DocumentStore) {
      if (s !== store || pending === null) return;
      const text = pending;
      pending = null;
      folds++;
      await s.commitSource(text);
    },
  } as unknown as AppHandle);
  return { folds: () => folds };
}

test('foldWholeStore folds the pane that shows the store even when another pane is focused', async () => {
  const store = open('# One\n');
  const w = windowWith(store, '# One typed\n');
  await foldWholeStore(store);
  assert.equal(dec.decode(store.snapshot().buffer.bytes), '# One typed\n');
  assert.equal(w.folds(), 1);
});

test('undo takes out the text typed in the other pane, not just the last staged change', async () => {
  const store = open('# One\n');
  const w = windowWith(store, '# One typed\n');
  await undoDocumentEdit(store);
  assert.equal(w.folds(), 1, 'the typed text was folded in before the step');
  assert.equal(dec.decode(store.snapshot().buffer.bytes), '# One\n');
  assert.equal(store.snapshot().dirty, false);
});

test('a restored copy lands over the typed text, and Save has nothing held apart', async () => {
  const store = open('# One\n');
  windowWith(store, '# One typed\n');
  assert.equal(await restoreCopy(store, enc.encode('# Older\n'), Date.now(), {} as never), 'staged');
  assert.equal(dec.decode(store.snapshot().buffer.bytes), '# Older\n');
  await store.undo();
  assert.equal(dec.decode(store.snapshot().buffer.bytes), '# One typed\n', 'undoing the restore brings back what was typed');
});
