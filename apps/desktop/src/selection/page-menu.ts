// The page's menu, as the right-click's owner (menu/context.ts) asks for it: the verbs of the page's selection, then the
// verb bar's, a link's own first on a link. A right-click inside the article selects what a click would (a link is
// selected, never followed), unless it lands inside the reader's drag, which it keeps, and opens the menu at the pointer.
// From the keyboard it opens under the selection, wherever the focus is short of a surface with a menu of its own. Enter
// with something selected opens the same menu, from the key dispatcher (bind.ts).
import type { AppHandle } from '../app-types.ts';
import { commands, type AppContext } from '../commands/index.ts';
import type { ContextMenu, MenuProvider } from '../menu/context.ts';
import { buildAppContext, menuAnchorFor, openPalette } from './bind.ts';
import { verbMenuLabel, verbMenuRows, type MenuAnchor } from './verb-menu.ts';

function rectHasPoint(rect: DOMRect, x: number, y: number): boolean {
  return x >= rect.left - 1 && x <= rect.right + 1 && y >= rect.top - 1 && y <= rect.bottom + 1;
}

/** Whether a recorded drag's range covers the point: a right-click inside it keeps it. */
function rangeHasPoint(range: Range | undefined, x: number, y: number): boolean {
  if (!range || !range.startContainer.isConnected) return false;
  for (const rect of range.getClientRects()) if (rectHasPoint(rect, x, y)) return true;
  return false;
}

/** The same menu Enter opens: the selection's verbs, then the verb bar's, each with its chord from the app's keymap. */
function menuOf(handle: AppHandle, ctx: AppContext, at: MenuAnchor): ContextMenu | null {
  const rows = verbMenuRows(ctx, commands(), true, handle.keymap());
  return rows.length === 0 ? null : { label: verbMenuLabel(ctx), rows, at, context: ctx, allActions: () => openPalette('>') };
}

/** The page's menu for `handle`'s selection: given at the window's root, so the keyboard reaches it from anywhere. */
export function pageMenu(handle: AppHandle): MenuProvider {
  return ({ target, point }) => {
    if (point === null) {
      const ctx = buildAppContext(handle);
      if (ctx.selection.kind === 'none') return undefined;
      const anchor = menuAnchorFor(ctx);
      return anchor ? menuOf(handle, ctx, anchor) : undefined;
    }
    const runtime = handle.selection.runtime();
    if (!runtime) return undefined;
    const { article } = runtime;
    if (!article.contains(target) || article.closest('[hidden]') !== null) return undefined;
    const current = handle.selection.state().selection;
    if (current.kind === 'text' && rangeHasPoint(current.range, point.x, point.y)) {
      // WebKit may have selected the word under the pointer; the reader's drag is the selection.
      const live = window.getSelection();
      if (current.range && live) {
        live.removeAllRanges();
        live.addRange(current.range);
      }
    } else {
      window.getSelection()?.removeAllRanges();
      void handle.selection.selectAt(target, { link: 'select' });
    }
    return menuOf(handle, buildAppContext(handle), point);
  };
}
