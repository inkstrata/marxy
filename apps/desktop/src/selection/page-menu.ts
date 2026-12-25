// The page's menu, as the right-click's owner (menu/context.ts) asks for it: the verbs of the page's selection, then the
// verb bar's, a link's own first on a link. A right-click inside the article selects what a click would (a link is
// selected, never followed), unless it lands inside the reader's drag, which it keeps, and opens the menu at the pointer.
// From the keyboard it opens under the selection, wherever the focus is short of a surface with a menu of its own. Enter
// with something selected opens the same menu, from the key dispatcher (bind.ts); so does a right-click on the verb bar,
// which runs the bar's own "all" (`cursor.menu`).
import type { AppHandle } from '../app-types.ts';
import { commands, type AppContext } from '../commands/index.ts';
import type { ContextMenu, MenuProvider } from '../menu/context.ts';
import { buildAppContext, menuAnchorFor, openPalette } from './bind.ts';
import { isAllActionsRow, verbMenuLabel, verbMenuRows, type MenuAnchor, type VerbMenuRow } from './verb-menu.ts';
import { linkKind, selectedLinkUrl } from './link-address.ts';
import { localLinkTarget } from './link-target.ts';
import { fileEnvOf } from '../files/env-of.ts';
import { fileMenu } from '../files/menu.ts';
import { fileTypeOf } from '@marxy/core';
import { lookAt } from '../names/there.ts';
import { notify } from '../notices/index.ts';

function rectHasPoint(rect: DOMRect, x: number, y: number): boolean {
  return x >= rect.left - 1 && x <= rect.right + 1 && y >= rect.top - 1 && y <= rect.bottom + 1;
}

/** Whether a recorded drag's range covers the point: a right-click inside it keeps it. */
function rangeHasPoint(range: Range | undefined, x: number, y: number): boolean {
  if (!range || !range.startContainer.isConnected) return false;
  for (const rect of range.getClientRects()) if (rectHasPoint(rect, x, y)) return true;
  return false;
}

/**
 * A link to a file: the file menu's rows for where it leads (files/menu.ts), after the link's own and without the ones
 * it already has (Go is the link's, Copy address its link). None for any other selection, or a link Marxy would refuse.
 */
function linkFileRows(handle: AppHandle, ctx: AppContext, taken: readonly VerbMenuRow[]): VerbMenuRow[] {
  const url = selectedLinkUrl(ctx.selection);
  const from = handle.currentPath();
  if (url === null || from === null || linkKind(url) !== 'file') return [];
  const local = localLinkTarget(from, url, handle.imageRoot(from));
  if ('refused' in local || local.target === from) return [];
  const titles = new Set(taken.map((r) => r.title));
  // A folder is told by the slash after it, or by the files the index holds under it: nothing asks the disk for a menu. A
  // name that says neither (`../dist`, which no index lists) has no rows of its own; Go looks, and opens what it is.
  const under = `${local.target}/`;
  // scale: one pass over the index's paths, once per right-click on a link to a file
  const folder = /\/(?:[?#]|$)/.test(url) || handle.index.entries().some((e) => e.path.startsWith(under));
  if (!folder && fileTypeOf(local.target) === undefined && !handle.index.entries().some((e) => e.path === local.target)) return [];
  const rows = fileMenu({ path: local.target, folder }, 'link', fileEnvOf(handle)).rows.filter((r) => !titles.has(r.title));
  // What a row hands over is looked at first, as Go looks: a symlink takes no verb out of the repository either.
  const looked = (run: () => void | Promise<void>) => async (): Promise<void> => {
    const there = await lookAt(handle.shell, local.target, handle.imageRoot(from));
    if ('refused' in there) notify({ kind: 'refused', text: there.refused });
    else await run();
  };
  // Unpin and the rows on held text ask nothing of what is at the link's end: they stand when the file has since gone.
  const own = new Set(['file.save', 'file.read-changes', 'file.discard', ...(fileEnvOf(handle).isPinned(local.target) ? ['file.pin'] : [])]);
  return rows.map((r) => (r.group === 'copy' || r.run === undefined || own.has(r.key ?? '') ? r : { ...r, run: looked(r.run) }));
}

/**
 * The same menu Enter opens: the selection's verbs, then the verb bar's, each with its chord from the app's keymap. With
 * none (a part that takes no verb, as a margin note), undefined: the window's menu opens instead.
 */
function menuOf(handle: AppHandle, ctx: AppContext, at: MenuAnchor): ContextMenu | undefined {
  const own = verbMenuRows(ctx, commands(), true, handle.keymap());
  // "All actions…" stays last: the file's rows go before it.
  const all = own.filter((r) => isAllActionsRow(r));
  const rest = own.filter((r) => !isAllActionsRow(r));
  const rows = [...rest, ...linkFileRows(handle, ctx, rest), ...all];
  return rows.length === 0 ? undefined : { label: verbMenuLabel(ctx), rows, at, context: ctx, allActions: () => openPalette('>') };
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
    if (target.closest('.marxy-verb-bar')) {
      const ctx = buildAppContext(handle);
      const all = commands().find((c) => c.id === 'cursor.menu');
      if (!all?.when(ctx)) return undefined;
      void all.run(ctx);
      return null;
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
