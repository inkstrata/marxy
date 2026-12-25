// The window title, folding Source into the store, unsaved changes and what a save needs around it.
// Part of `createOpenPath` (open.ts): its state is the one object in open-state.ts, read at call time.
import { dirname } from '@marxy/core/src/index-model/paths.ts';
import type { AppShell } from '../app.ts';
import { paneOf } from '../notices/index.ts';
import { type SaveDeps } from '../save.ts';
import { updateTitle } from '../title.ts';
import { type DocumentStore } from './store.ts';
import { guardSaveAsDialog } from './save-as-guard.ts';
import { documentName, isUntitled } from './untitled.ts';
import type { OpenCtx } from './open-state.ts';

export function createSaving(c: OpenCtx) {
  const { shell, persistence, index, doc, watches, ownsTitle, viewsOf, deps } = c;
  const s = c.state;

  /** Source text typed, in any pane that shows the open document, and not yet folded into its store. */
  const unfoldedAnywhere = (store: DocumentStore): boolean => viewsOf(store).some((v) => v.sourceHasUnfoldedEdits());

  async function refreshTitle(): Promise<void> {
    if (!shell.setTitle || !ownsTitle()) return;
    const snap = s.current?.snapshot();
    // The document is unsaved when its store is, or when any pane that shows it holds Source text the
    // store does not: the focused pane is not the only one that can.
    await updateTitle(shell, snap?.path ?? s.viewing, (snap?.dirty ?? false) || (s.current !== null && unfoldedAnywhere(s.current)), scratchLabel());
  }

  /** What the open document was called when it was opened with no file; undefined for a file, and for one never named. */
  function scratchLabel(): string | undefined {
    const path = s.current?.snapshot().path;
    return s.scratchLabel ?? (path === undefined ? undefined : deps.scratchNames?.(path)?.label);
  }

  /** Source text typed in any pane that shows the open document goes into its store. */
  async function foldSource(): Promise<void> {
    const open = s.current;
    if (!open) return;
    let folded = false;
    for (const v of viewsOf(open)) if (await v.foldSource()) folded = true;
    if (folded) await refreshTitle();
  }

  function hasUnsavedChanges(): boolean {
    if (!s.current) return false;
    return s.current.snapshot().dirty || unfoldedAnywhere(s.current);
  }

  /** The dialog's answer as the disk spells it: a name typed in another case over a file that is there is that file. */
  const spelled = (dialog: AppShell['saveDialog']): AppShell['saveDialog'] => async (options) => {
    const picked = await dialog(options);
    return picked && deps.spelling ? deps.spelling.opened(picked) : picked;
  };

  /** The store's save, with what only the app can do around it (save.ts). */
  function saveDeps(open: DocumentStore): SaveDeps {
    return {
      store: open,
      shell: Object.assign(Object.create(shell), {
        saveDialog: spelled(guardSaveAsDialog({
          shell,
          open,
          stores: deps.stores,
          hasUnfoldedEdits: (other) => deps.viewsOver(other).some((v) => v.sourceHasUnfoldedEdits()),
          pane: paneOf(doc),
        })),
      }) as AppShell,
      foldSource: async () => {
        if (s.current === open) await foldSource();
      },
      // Held apart only: a key typed after the fold, while the title refreshed, is this pane's own and stays
      // in its editor for the next save, which is no reason to refuse this one.
      holdsUnfoldedSource: () => s.current === open && viewsOf(open).some((v) => v.sourceHeldApart()),
      pane: paneOf(doc),
      saveIn: () => (s.current === open ? s.scratchSaveIn : undefined) ?? deps.scratchNames?.(open.snapshot().path)?.saveIn,
      onSaveAs: async (path, from) => {
        // Not on screen here, by now or from the start: the pages that show the path are still to be the saved document's.
        if (s.current !== open) return deps.displaced?.();
        await shell.allowAssetScope(dirname(path));
        // The watch moved with the store when it took the new path (document/live-reload.ts). The save
        // resolves once the new folder's watch is registered, so a write right after it is seen. A scratch
        // document had no watch: it is now a file, so it gets one, and its place in the folder's index.
        if (isUntitled(from)) {
          s.scratchLabel = undefined;
          s.scratchSaveIn = undefined;
          await (await watches.watch(open)).moved();
          if (ownsTitle()) document.title = `${documentName(path)} — Marxy`;
          persistence.trackOpen(path, () => index.rootFor(path));
          void index.ensureFor(path, open.snapshot().buffer.bytes);
        } else {
          await (await watches.of(open))?.moved();
        }
        // Another pane that showed the path through its own store shows this one by then.
        await deps.displaced?.();
        deps.selection()?.afterRender();
      },
    };
  }

  return { foldSource, hasUnsavedChanges, refreshTitle, saveDeps, scratchLabel };
}
