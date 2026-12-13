// Several staged changes made one undo step. The history is capped by bytes (`HISTORY_BYTES`), so the earliest
// of the changes may already have been let go: the changes are taken back only if every one of them can be, the
// bytes are checked to be what they were before the first, and otherwise they are all put forward again as
// they were. Nothing here can leave the document different from the result of the changes.

import { byteSplice } from './doc-model.ts';
import type { DocumentStore } from '../document/store.ts';

const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * `done` changes made since the document was `before`, replaced by one change with `label`. True when it is
 * one step now; false when the changes stand as they were, each its own step.
 */
export async function inOneStep(store: DocumentStore, before: Uint8Array, done: number, label: string): Promise<boolean> {
  const after = store.snapshot().buffer.bytes;
  const s = byteSplice(before, after);
  if (s === null) return false;
  let undone = 0;
  // folded: the caller folds before its first change
  while (undone < done && (await store.undo())) undone++;
  let ok = false;
  if (undone === done && same(store.snapshot().buffer.bytes, before)) {
    try {
      // folded: the caller folds before its first change
      ok = await store.apply({ range: { file: store.snapshot().path, start: s.start, end: s.end }, replacement: s.replacement, label, baseVersion: store.snapshot().version });
    } catch {
      // The changes are put forward again below.
    }
  }
  // folded: the caller folds before its first change
  if (!ok) for (let k = 0; k < undone; k++) await store.redo();
  return ok;
}
