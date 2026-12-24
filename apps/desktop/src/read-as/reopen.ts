import { appHandle } from '../commands/app-handle.ts';
import { asTyped } from '../commands/edits.ts';
import { notify } from '../notices/index.ts';
import { hasUnsaved } from '../unsaved.ts';
import { rereadPanes } from './reread.ts';

type Handle = NonNullable<ReturnType<typeof appHandle>>;

/**
 * A file is read another way by reading it again from disk, which an open over unsaved edits will not do. True when
 * `path` has such edits, typed Source counted and folded in first, and the reader has been told so: every way of asking
 * for another reading asks here before it keeps the choice.
 */
export async function refusedOverUnsaved(handle: Handle, path: string): Promise<boolean> {
  const pane = handle.panes().panes.find((p) => p.path() === path && !p.view.viewer()?.binary);
  const store = pane?.content.store?.();
  if (!store) return false;
  await asTyped(store);
  if (!hasUnsaved(handle, store)) return false;
  notify({ kind: 'refused', text: 'Save or undo the changes first: the file is read again from disk.', transient: true });
  return true;
}

/** Reads `path` again in every pane that shows it, the focused one first. */
export async function reopen(handle: Handle, path: string): Promise<void> {
  const { panes, focused } = handle.panes();
  try {
    await rereadPanes(panes, focused, path, () => handle.open(path, { reread: true }));
  } catch (e) {
    notify({ kind: 'error', text: `${path.split('/').pop()} could not be read again: ${e instanceof Error ? e.message : String(e)}` });
  }
}
