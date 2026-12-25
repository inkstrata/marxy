// The context the left frame hands a panel: the kit context, the focused pane, and the panel's own part (its state, a
// redraw, its marker, the cursor). A panel built into the app also gets the app handle; a kit's panel (`kit: true`)
// does not, and is handed a frozen object with nothing more in it than `KitPanelContext` names.
import type { AppHandle } from '../app-types.ts';
import type { KitContext } from '../kits/context.ts';
import type { KitPanelContext, PanelContext, PanelDef } from './types.ts';

/** The part of a panel's context that is the panel's own: the frame keeps these per panel. */
export type PanelOwn<S> = Pick<KitPanelContext<S>, 'st' | 'redraw' | 'light' | 'cursorTo'>;

export function panelContext<S>(def: Pick<PanelDef<S>, 'kit'>, handle: AppHandle, kit: KitContext, own: PanelOwn<S>): KitPanelContext<S> | PanelContext<S> {
  const ctx: KitPanelContext<S> = {
    open: kit.open,
    say: kit.say,
    run: kit.run,
    doc: kit.doc,
    places: kit.places,
    copy: kit.copy,
    textOf: kit.textOf,
    writeNew: kit.writeNew,
    files: kit.files,
    names: kit.names,
    glance: kit.glance,
    folder: kit.folder,
    side: kit.side,
    look: kit.look,
    fileMenu: kit.fileMenu,
    pane() {
      const p = handle.panes().focused;
      return p.path() === null ? null : p;
    },
    st: own.st,
    redraw: own.redraw,
    light: own.light,
    rev() {
      let n = 0;
      for (const p of handle.panes().panes) n = (n * 31 + (p.content.store()?.snapshot().version ?? 0) + (p.path()?.length ?? 0)) | 0;
      return n;
    },
    cursorTo: own.cursorTo,
  };
  return def.kit ? Object.freeze(ctx) : { ...ctx, handle };
}
