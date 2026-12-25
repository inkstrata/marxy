// Where a place in the page is after a transition of the store: a byte offset carried through the change that was made.
import type { Transition } from '../document/store.ts';

/**
 * Where `byte` of the bytes before `change` is in the bytes after it: after the edited
 * range it moves by the change in length, inside it to its start. Unchanged for a transition that did
 * not splice.
 */
export function mapThroughTransition(change: Transition, byte: number): number {
  const splice = spliceOf(change);
  if (splice === null) return byte;
  const { start, removed, inserted } = splice;
  const end = start + removed;
  if (byte < start) return byte;
  if (byte >= end) return byte + inserted - removed;
  return start;
}

/**
 * True when `change` removed the bytes `byte` was in, so it maps to the edit's start:
 * an edit that starts in the block above a held heading and runs into it. The page then
 * holds the first block that starts at or after the edit's start, not the block the start is in.
 */
export function removedBy(change: Transition, byte: number): boolean {
  const splice = spliceOf(change);
  return splice !== null && byte >= splice.start && byte < splice.start + splice.removed;
}

/** The range a splicing transition replaced, in the bytes before it; null for one that did not splice. */
function spliceOf(change: Transition): { start: number; removed: number; inserted: number } | null {
  if (change.kind !== 'apply' && change.kind !== 'commitSource' && change.kind !== 'undo' && change.kind !== 'redo') {
    return null;
  }
  const { edit } = change;
  const [removed, inserted] = change.kind === 'undo' ? [edit.after.length, edit.before.length] : [edit.before.length, edit.after.length];
  return { start: edit.range.start, removed, inserted };
}
