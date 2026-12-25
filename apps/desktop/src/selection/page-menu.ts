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
import { ALL_ACTIONS_TITLE, isAllActionsRow, verbMenuLabel, verbMenuRows, type MenuAnchor, type VerbMenuRow } from './verb-menu.ts';
import { linkKind, linkName, selectedLinkUrl } from './link-address.ts';
import { VERB_ROWS } from './verbs.ts';
import { writeCopy } from '../commands/copy-write.ts';
import { canOpenExternal } from '../commands/link.ts';
import { fileEnvOf } from '../files/env-of.ts';
import { fileMenu } from '../files/menu.ts';
import { fileTypeOf } from '@marxy/core';
import { followLinkFrom, followNameFrom, fromOf, linkHere, readLink, type Answer } from '../names/follow.ts';
import { leadsTo, readName } from '../names/leads-to.ts';
import { canAsk, cwdOf, LEADS } from '../names/marks.ts';
import { NAME, nameIn, WRITTEN } from '../names/written.ts';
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
 * The file menu's rows (files/menu.ts) for the file a link or a name leads to, without those already in `taken`. What a
 * row hands over is looked at first, as Go looks: a symlink takes no verb out of the repository either, and a file the
 * index had not heard of is the one the row acts on.
 */
function fileRows(handle: AppHandle, target: string, folder: boolean, taken: readonly string[], look: () => Promise<Answer>): VerbMenuRow[] {
  const rowsFor = (path: string, isFolder: boolean): VerbMenuRow[] => fileMenu({ path, folder: isFolder }, 'link', fileEnvOf(handle)).rows.filter((r) => !taken.includes(r.title));
  const looked = (row: VerbMenuRow) => async (): Promise<void> => {
    const to = await look();
    if (to.kind === 'none') notify({ kind: 'refused', text: to.say });
    else if (to.kind === 'choose') notify({ kind: 'refused', text: `${to.name} could now be any of ${to.among.length} files · nothing was opened · Go lists them.` });
    else if (to.kind === 'open') await (to.path === target ? row : rowsFor(to.path, to.folder).find((r) => r.title === row.title))?.run?.();
  };
  // Unpin and the rows on held text ask nothing of what is at the link's end: they stand when the file has since gone.
  const own = new Set(['file.save', 'file.read-changes', 'file.discard', ...(fileEnvOf(handle).isPinned(target) ? ['file.pin'] : [])]);
  return rowsFor(target, folder).map((r) => (r.group === 'copy' || r.run === undefined || own.has(r.key ?? '') ? r : { ...r, run: looked(r) }));
}

/**
 * A link to a file: that file's rows, after the link's own and without the ones it already has (Go is the link's, Copy
 * address its link). None for any other selection, a link Marxy would refuse, or one that could be several files: Go
 * gives the list.
 */
function linkFileRows(handle: AppHandle, url: string | null, taken: readonly VerbMenuRow[]): VerbMenuRow[] {
  const from = handle.currentPath();
  if (url === null || from === null || linkKind(url) !== 'file') return [];
  const { names } = handle;
  const link = readLink(from, url, names.root(from));
  const found = linkHere(from, url, names.root(from), names.here());
  if ('refused' in link || 'refused' in found || found.leads.length > 1) return [];
  const lead = found.leads[0];
  const target = lead?.path ?? link.target;
  if (target === from) return [];
  // A folder is told by the slash after it, or by the files the index holds under it: nothing asks the disk for a menu. A
  // name that says neither (`../dist`, which no index lists) has no rows of its own; Go looks, and opens what it is.
  const folder = lead?.folder ?? /\/(?:[?#]|$)/.test(url);
  if (!folder && lead === undefined && fileTypeOf(target) === undefined) return [];
  return fileRows(handle, target, folder, taken.map((r) => r.title), () => followLinkFrom(names, from, url));
}

/**
 * The rows of a name written in the text, `el`: Go, and with one file to go to, that file's. A name in plain words is no
 * part that can be selected, so `ctx` is its paragraph: its verbs are left out for a name that leads somewhere.
 */
function nameMenuOf(handle: AppHandle, ctx: AppContext, el: Element, at: MenuAnchor): ContextMenu {
  const written = nameIn(el);
  const from = handle.currentPath();
  const { names } = handle;
  const name = readName(written);
  const leads = el.matches(LEADS) && name !== null ? leadsTo(name.path, fromOf(names, from, cwdOf(el)), names.here()) : [];
  const own = verbMenuRows(ctx, commands(), true, handle.keymap()).filter((r) => r.command?.id !== 'link.go');
  const all = own.filter((r) => isAllActionsRow(r));
  const verbs = leads.length > 0 && el.classList.contains(WRITTEN) ? [] : own.filter((r) => !isAllActionsRow(r));
  const go: VerbMenuRow = { command: null, title: 'Go', key: 'name.go', group: 'do', run: () => handle.selection.selectAt(el, { link: 'go' }) };
  const lead = leads.length === 1 ? leads[0]! : null;
  const file = lead === null || from === null || lead.path === from ? [] : fileRows(handle, lead.path, lead.folder, ['Go', ...verbs.map((r) => r.title)], () => followNameFrom(names, from, written, cwdOf(el)));
  return { label: name?.path ?? written, rows: [go, ...verbs, ...file, ...all], at, context: ctx, allActions: () => openPalette('>') };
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
  // Of the page, not of the part: with a full menu it waits behind "All actions…".
  const print = commands().find((c) => c.id === 'document.print');
  const page: VerbMenuRow[] = own.length === 0 || print === undefined ? [] : [{ command: print, title: print.title, group: 'copy', wait: true }];
  const rows = [...rest, ...linkFileRows(handle, selectedLinkUrl(ctx.selection), rest), ...page, ...all];
  return rows.length === 0 ? undefined : { label: verbMenuLabel(ctx), rows, at, context: ctx, allActions: () => openPalette('>') };
}

/**
 * The link of the page at `target`, whoever drew it. None in a derived view, which follows no link, nor for `[words]()`,
 * which has no address.
 */
function linkAt(handle: AppHandle, target: Element): HTMLAnchorElement | null {
  const a = target.closest('a[href]');
  if (!(a instanceof HTMLAnchorElement) || a.closest('[data-marxy-derived]') !== null) return null;
  return handle.selection.runtime()?.article.contains(a) === true && addressOf(a) !== '' ? a : null;
}

const addressOf = (a: HTMLAnchorElement): string => (a.getAttribute('href') ?? '').trim();

/** What a link with no node is called in its menu's head: a footnote's by the note's number, for its address is the page's own. */
function headOf(a: HTMLAnchorElement): string {
  if (a.parentElement?.classList.contains('marxy-footnote-ref')) return `Note ${a.textContent ?? ''}`;
  return a.classList.contains('marxy-footnote-back') ? 'Back to the text' : linkName(addressOf(a));
}

/**
 * The menu of the link `a`, which was just asked to be selected. One written in Markdown is a part, and is selected: its
 * menu is the selection's. The others have no node, so no bytes a verb could act on (HTML's `<a>`, a footnote's number and
 * its way back, a margin note's copy, a notebook's page): they give what a link has by its address alone, in the same words.
 */
function linkMenuOf(handle: AppHandle, a: HTMLAnchorElement, at: MenuAnchor): ContextMenu | undefined {
  const ctx = buildAppContext(handle);
  if (ctx.selection.kind === 'node' && ctx.selection.el === a && selectedLinkUrl(ctx.selection) !== null) return menuOf(handle, ctx, at);
  const url = addressOf(a);
  const kind = linkKind(url);
  const row = (id: string, run: () => void | Promise<void>): VerbMenuRow => ({ command: null, title: VERB_ROWS[id]!.words!, key: id, group: VERB_ROWS[id]!.group, run });
  const follow = (id: string): VerbMenuRow => row(id, () => handle.selection.selectAt(a, { link: 'go' }));
  const goes = kind === 'inside' || kind === 'file' ? [follow('link.go')] : kind === 'web' && canOpenExternal() ? [follow('link.open-external')] : [];
  const own = [...goes, row('link.copy-address', async () => void (await writeCopy(ctx, { text: url }, 'Copied the address')))];
  const rows = [...own, ...linkFileRows(handle, url, own), { command: null, title: ALL_ACTIONS_TITLE }];
  return { label: headOf(a), rows, at, context: ctx, allActions: () => openPalette('>') };
}

/** The name written in the text at `target` that a menu can be asked for. */
function nameAt(target: Element): Element | null {
  const el = target.closest(`[${NAME}]`);
  return el !== null && canAsk(el) ? el : null;
}

/** The page's menu for `handle`'s selection: given at the window's root, so the keyboard reaches it from anywhere. */
export function pageMenu(handle: AppHandle): MenuProvider {
  return ({ target, point }) => {
    if (point === null) {
      // A name that has the focus is what the key asks about, whatever is selected.
      const name = target.matches(LEADS) ? target : null;
      if (name !== null) {
        void handle.selection.selectAt(name, { link: 'select' });
        const box = name.getBoundingClientRect();
        return nameMenuOf(handle, buildAppContext(handle), name, { x: box.left, y: box.bottom, top: box.top });
      }
      // So is a link, but for a drag, which is the reader's.
      const link = handle.selection.state().selection.kind === 'text' ? null : linkAt(handle, target);
      if (link !== null) {
        void handle.selection.selectAt(link, { link: 'select' });
        const box = link.getBoundingClientRect();
        return linkMenuOf(handle, link, { x: box.left, y: box.bottom, top: box.top });
      }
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
      const link = linkAt(handle, target);
      if (link !== null) return linkMenuOf(handle, link, point);
      const name = nameAt(target);
      if (name !== null) return nameMenuOf(handle, buildAppContext(handle), name, point);
    }
    return menuOf(handle, buildAppContext(handle), point);
  };
}
