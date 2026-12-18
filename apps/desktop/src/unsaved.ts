// The one answer to "does this file have unsaved changes": the store's own dirty flag, Source text typed in a pane that
// shows the store and not yet folded into it, and a file staged by a replace that no pane shows (a held store, which is
// dirty by definition, left/held.ts). Every place that marks, offers or counts unsaved work asks here; none reads
// `snapshot().dirty` alone.
import { isGlanceStore } from './document/open-glance.ts';
import type { AppHandle } from './app-types.ts';
import type { DocumentStore } from './document/store.ts';
import { heldStores } from './left/held.ts';

type Handle = Pick<AppHandle, 'panes'>;

/** The store has changes not saved: dirty, or typed in Source and not folded yet. */
export function hasUnsaved(handle: Handle, store: DocumentStore): boolean {
  if (store.snapshot().dirty) return true;
  return handle.panes().panes.some((p) => p.content.store() === store && p.view.sourceHasUnfoldedEdits());
}

/** The store a pane shows for `path`, else a held one: the store whose bytes are the file as the reader has it. */
export function storeAt(handle: Handle, path: string): DocumentStore | null {
  for (const p of handle.panes().panes) {
    const s = p.content.store();
    // A glance holds a cut copy under the file's own path: it is never the file.
    if (s && !isGlanceStore(s) && s.snapshot().path === path) return s;
  }
  return heldStores().find((s) => s.snapshot().path === path) ?? null;
}

/** Whether the file at `path` has unsaved changes, shown in a pane or held. */
export function hasUnsavedAt(handle: Handle, path: string): boolean {
  const s = storeAt(handle, path);
  return s !== null && hasUnsaved(handle, s);
}

/** The paths with unsaved changes, in every pane and held. */
export function unsavedPaths(handle: Handle): Set<string> {
  const out = new Set<string>();
  for (const p of handle.panes().panes) {
    const s = p.content.store();
    if (s && hasUnsaved(handle, s)) out.add(s.snapshot().path);
  }
  for (const s of heldStores()) out.add(s.snapshot().path);
  return out;
}
