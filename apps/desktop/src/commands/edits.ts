// Operations, undo and redo against the open document's store. This
// module holds no document state: the buffer, the history and the saved baseline are the store's
// (document/store.ts), and every change here is one of its transitions. Operations change only the
// in-memory buffer; the file changes on explicit save (save.ts).
import type { Edit } from '@marxy/core';
import type { AppContext } from './registry.ts';
import { appHandle } from './app-handle.ts';
import type { DocumentSnapshot, DocumentStore } from '../document/store.ts';
import { notify } from '../notices/index.ts';

/** The open document's store, through the running app; null before the first document. */
function openStore(): DocumentStore | null {
  return appHandle()?.document() ?? null;
}

async function reportFailedChange(what: string, e: unknown): Promise<void> {
  notify({ kind: 'error', text: `Could not ${what}: ${e instanceof Error ? e.message : String(e)}. The document is unchanged.` });
}

/**
 * Source text typed in any pane that shows `store` goes into it first. Every writer of a whole store (an undo or redo,
 * a restore, a discard, a staged replace, an outline move) calls this before it reads the store's bytes, so no caller
 * decides which pane to fold and none leaves a pane's typed text held apart from the result. `check-whole-store` holds
 * every `store.apply`, `store.undo` and `store.redo` to it.
 */
export async function foldWholeStore(store: DocumentStore | null): Promise<void> {
  if (store) await appHandle()?.foldSourceOf(store);
}

/**
 * The document as the reader has it: Source text typed and not folded goes into the store, then the snapshot is taken.
 * Whatever hands the reader the document's text or counts its lines reads it from here. `check-whole-store` counts the
 * other reads of a snapshot, so a new reader that skips this fails it.
 */
export async function asTyped(store: DocumentStore): Promise<DocumentSnapshot> {
  await foldWholeStore(store);
  return store.snapshot();
}

/**
 * An operation's splice, as the store's `apply` transition. Resolves false when the change was refused
 * (no document, a range the buffer no longer has, a store closed by another open): the store is
 * untouched and the reader is told so, so a caller shows no success. `baseVersion` is the store version
 * the range was resolved at: the store refuses it, untouched, once another change to the bytes has
 * landed since. A save or a rename in between does not.
 */
export async function applyDocumentMutation(
  store: DocumentStore | null,
  input: {
    readonly range: Edit['range'];
    readonly replacement: string;
    readonly label: string;
    readonly baseVersion: number | undefined;
  },
): Promise<boolean> {
  try {
    if (!store) throw new Error('no open document');
    // folded: an operation resolved against the page at baseVersion: a fold since refuses it
    return await store.apply({
      range: input.range,
      replacement: input.replacement,
      label: input.label,
      baseVersion: input.baseVersion,
    });
  } catch (e) {
    await reportFailedChange('apply that change', e);
    return false;
  }
}

/** A context with edits through its store, at the version it has now, for one built without them. */
export function attachDocumentEdits(ctx: AppContext): AppContext {
  if (ctx.applyBufferMutation) return ctx;
  const baseVersion = ctx.document?.snapshot().version;
  return { ...ctx, applyBufferMutation: (input) => applyDocumentMutation(ctx.document, { ...input, baseVersion }) };
}

export function historyCanUndo(store: DocumentStore | null = openStore()): boolean {
  return (store?.snapshot().canUndo ?? false) || (appHandle()?.document() === store && Boolean(appHandle()?.hasUnfoldedSource()));
}

export function historyCanRedo(store: DocumentStore | null = openStore()): boolean {
  return store?.snapshot().canRedo ?? false;
}

async function stepHistory(store: DocumentStore | null, direction: 'undo' | 'redo'): Promise<void> {
  if (!store) return;
  try {
    // Text typed in Source is part of the document's history: fold it in first, so undo takes it out
    // and the next fold cannot write it back over the result.
    await foldWholeStore(store);
    // folded: foldWholeStore above
    const stepped = await (direction === 'undo' ? store.undo() : store.redo());
    // Undo has run out short of the file's first change: say why, so the reader does not think it broke.
    if (stepped && direction === 'undo') {
      const now = store.snapshot();
      if (!now.canUndo && now.historyTrimmed) notify({ kind: 'info', text: 'That was the oldest change Marxy kept. Earlier ones were let go to save memory, so undo goes no further.' });
    }
  } catch (e) {
    await reportFailedChange(direction, e);
  }
}

export function undoDocumentEdit(store: DocumentStore | null = openStore()): Promise<void> {
  return stepHistory(store, 'undo');
}

export function redoDocumentEdit(store: DocumentStore | null = openStore()): Promise<void> {
  return stepHistory(store, 'redo');
}
