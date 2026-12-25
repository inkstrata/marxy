// The column page (`marxy:files`, `marxy:files:<folder>`): This computer as the first column, then a column for each
// folder on the path, the one under the cursor opening in the next at once, and at the end a file's facts. Rows are the
// drawer's, drawn a window at a time (left/row-window.ts), so a folder of 100,000 names keeps a few dozen rows in the page.
// Each column is a listbox with its own keys. The page asks the shell only through the kit context's `files` (listing a
// folder the reader went into), and reads nothing from a file but, in a folder of a place, the title of an agent's session
// whose row is in view (`names`); it opens a file or another address through `open`.
import { composing, mayAct } from '../keys/event.ts';
import { carryHold } from '../keys/held.ts';
import { derivesTranscript } from '@marxy/core';
import { basename, sameFilePath } from '@marxy/core/src/index-model/paths.ts';
import { filesPageOf, filesSubjectOf } from '../document/page-address.ts';
import type { BrowseListing, Computer } from '@marxy/shell-api';
import { el } from '../frame/dom.ts';
import { icon } from '../frame/icons.ts';
import { kindIconElement, glyphElement, glyphSvg, langOfPath } from '../kind-icons/icons.ts';
import { viewerGlyphOf } from '../kind-icons/viewer-glyphs.ts';
import { inPlace, type KitContext } from '../kits/context.ts';
import { describeRow } from '../left/aria.ts';
import { windowRows, type RowWindow } from '../left/row-window.ts';
import { sessionRows, type SessionRows } from '../left/session-rows.ts';
import { markedNode, spokenText } from '../frame/model/metadata-marks.ts';
import { row as drawRow } from '../left/ui.ts';
import {
  chainOf, COLUMN_MIN, computerRows, crumbsOf, cutWords, factsOf, fitWidth, glanceLine, glances, headOf, HEAD_BYTES, iconKindOf, listingRows, longestName,
  jumpTo, looksItself, nearestListed, opensColumn, parentOf, pickedEntry, placeIn, plainPath, readsHead, REST_MS, sameEntry, sameListing, volumeWords, type Row,
} from './model.ts';
import { lookAgain } from './again.ts';
import { viewerChanged } from '../viewers/signal.ts';
import type { AppPageHandle } from '../viewers/app-pages.ts';
import { explorerSubject } from './subject.ts';
import { mountGlance } from './glance-page.ts';
import { createGoTo, type GoTo } from './goto.ts';
import { columnPictures, isImage, isImageFolder, type PictureHow } from './pictures.ts';
import { changedCell, DEFAULT_SORT, HEADERS, keepView, kindCell, nextSort, sizeCell, sortRows, viewOf, type Sort, type SortKey } from './table-model.ts';

/** The column keys that act once however long they are held: the rest (arrows, Home, End, PageUp, PageDown) only move. */
const ONCE_KEYS: ReadonlySet<string> = new Set(['Enter', 'o', 'O', ' ', '.', 'v', '/', '+', 'c', 'f', 'r', '~']);

/** Up to this many names a folder is listed again whole as the window comes back to the front, which also finds a file written in place. */
const SMALL_FOLDER = 1000;

const FOLDER = '<path d="M2 4.5a1 1 0 0 1 1-1h3l1.5 1.5H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z"/>';
const DRIVE = '<rect x="2" y="6" width="12" height="6" rx="1.5"/><path d="M4.5 9h.01" stroke-width="2.4"/>';
const HOME = '<path d="M2.5 8 8 3l5.5 5M4 7v6h8V7"/>';
const LOCK = '<rect x="3.5" y="7" width="9" height="6" rx="1.5"/><path d="M5.5 7V5.5a2.5 2.5 0 0 1 5 0V7"/>';

const glyph = (inner: string): HTMLElement => glyphElement(document, glyphSvg(inner), inner);

/** The icon that leads a row: its kind's, a folder's, a drive's. */
function iconOf(row: Row): HTMLElement {
  switch (row.kind) {
    case 'home': return glyph(HOME);
    case 'volume': return glyph(DRIVE);
    case 'folder': return glyph(FOLDER);
    case 'noaccess': return glyph(LOCK);
    default: {
      const viewer = viewerGlyphOf(row.path);
      if (viewer) return viewer.draw(document);
      const kind = iconKindOf(row.path);
      return kindIconElement(document, kind, kind === 'code' ? langOfPath(row.path) : undefined);
    }
  }
}

/** One column: This computer (`dir` null) or a folder's listing. */
interface Col {
  readonly dir: string | null;
  readonly el: HTMLElement;
  readonly body: HTMLElement;
  readonly note: HTMLElement;
  readonly abort: AbortController;
  state: 'reading' | 'ready' | 'denied' | 'failed' | 'gone';
  listing: BrowseListing | null;
  /** The listing's rows in folder order under the hidden-names setting: made once per listing or setting, so a sort starts from it. */
  base: readonly Row[];
  rows: readonly Row[];
  win: RowWindow | null;
  /** The key of the row the cursor is on; null before any. */
  cursor: string | null;
  /** Where the keys go on from when the cursor's name has left the listing: the row that stands in its place. */
  gap: number;
  /** Whether the page looks at the folder again by itself (`looksItself`); false until it was listed once. */
  looks: boolean;
  /** The look under way; `more` asks for another after it, for what was written meanwhile. */
  asking: Promise<void> | null;
  more: boolean;
  /** Asked to be listed again while it was not drawn (beside a table, or in a narrow window): done once it is. */
  owed: boolean;
  fit: number;
  manual: number | null;
  /** The small pictures of a folder of images; null for any other column. */
  pictures: ReturnType<typeof columnPictures> | null;
  /** The rows drawn that name a session; null for a folder outside the places, where no file is read for its row. */
  sessions: SessionRows | null;
  /** Whether this column is a folder of images: its image rows carry pictures, served inside a place and read on rest elsewhere. */
  pictured: PictureHow | null;
  /** Drawn as the table (the last column, in table view) rather than as a column. */
  tabular: boolean;
  /** The table's header, above the body; null for a column. */
  thead: HTMLElement | null;
}

export async function mountColumns(column: HTMLElement, kit: KitContext, subject: string | null): Promise<AppPageHandle> {
  let computer: Computer = await kit.files.computer().catch(() => ({ volumes: [] }));
  // Show in columns from an open file names the file: its folder is listed with the cursor on it.
  const named = filesSubjectOf(subject);
  let pick = named.pick;
  subject = named.folder;
  column.replaceChildren();
  const root = el('div', 'marxy-ex');
  const crumbs = el('div', 'marxy-ex-crumbs');
  crumbs.setAttribute('role', 'navigation');
  crumbs.setAttribute('aria-label', 'Path');
  const tools = el('div', 'marxy-ex-tools');
  const head = el('div', 'marxy-ex-head');
  head.append(crumbs, tools);
  const scroller = el('div', 'marxy-ex-cols');
  const factsEl = el('div', 'marxy-ex-facts');
  root.append(head, scroller);
  column.append(root);

  let destroyed = false;
  /** Every listener the page puts on its own elements is removed with this. */
  const pageLife = new AbortController();
  let showHidden = false;
  let active = 0;
  let dirs: string[] = [];
  const cols: Col[] = [];
  /** A column to put the cursor on its first row in, once it has listed (→ into a folder that was still reading). */
  let firstIn: Col | null = null;
  // The view this page was left in, if it was: a table or columns, and the table's sort.
  let saved = viewOf(subject);
  let sort: Sort = saved?.sort ?? DEFAULT_SORT;
  let table = false;
  showHidden = saved?.hidden === true;
  /** Set once the page is drawn for its address: before that nothing the page does is the reader's to keep. */
  let settled = false;
  /** The addresses this page gave the tab itself, not yet answered. */
  const announced: { readonly folder: string | null }[] = [];
  /** The index of the column that lists the address's folder (0 for This computer). */
  let addr = 0;
  /** The column whose row for `pick`, or the kept cursor, takes the cursor once it has listed. */
  let landIn: Col | null = null;

  // ---- the head ----
  const hiddenTool = el('button', 'marxy-btn', 'Hidden names');
  hiddenTool.type = 'button';
  hiddenTool.setAttribute('aria-pressed', String(showHidden));
  hiddenTool.title = 'Show or hide hidden names (.)';
  hiddenTool.addEventListener('click', () => toggleHidden());
  const placeTool = el('button', 'marxy-btn', 'Add as a place');
  placeTool.type = 'button';
  placeTool.title = 'Add this folder to Places (+)';
  placeTool.addEventListener('click', () => addHere());
  const tableTool = el('button', 'marxy-btn', 'Table');
  tableTool.type = 'button';
  tableTool.setAttribute('aria-pressed', 'false');
  tableTool.title = 'Columns or a table (v)';
  tableTool.addEventListener('click', () => setTable(!table));
  tools.append(hiddenTool, tableTool, placeTool);

  /** The path as a field: *Go to folder*, `/` and a click on the path (path-field.ts); set up once the columns exist. */
  let goto: GoTo | null = null;

  function drawCrumbs(): void {
    // The field holds the head while it is open; the crumbs come back when it closes.
    if (goto?.isOpen()) return;
    const list = crumbsOf(dirs, computer.volumes);
    crumbs.replaceChildren();
    list.forEach((c, i) => {
      if (i > 0) crumbs.append(el('span', 'marxy-ex-sep', '›'));
      if (i === list.length - 1) {
        const here = el('span', 'marxy-ex-crumb marxy-ex-here', c.label);
        here.setAttribute('aria-current', 'page');
        crumbs.append(here);
        return;
      }
      const b = el('button', 'marxy-ex-crumb', c.label);
      b.type = 'button';
      b.addEventListener('click', () => void kit.open(c.address, { here: true }));
      crumbs.append(b);
    });
  }

  // A click on the path itself (the folder the page is on, or the room beside the crumbs) edits it; a crumb is a step.
  crumbs.addEventListener(
    'click',
    (e) => {
      const hit = e.target instanceof Element ? e.target : null;
      if (hit && (hit.closest('button.marxy-ex-crumb') || hit.closest('input'))) return;
      goto?.open();
    },
    { signal: pageLife.signal },
  );

  // ---- a narrow window ----
  /** The window has no room for a Side: one column shows at a time, in tall rows, and the glance is a sheet over the page. */
  let narrow = false;
  function fitNarrow(): void {
    const now = !kit.glance.room();
    if (now === narrow) return;
    narrow = now;
    root.classList.toggle('marxy-ex-narrow', narrow);
    for (const c of cols) setWidth(c);
    // The sheet belongs to the narrow window: once there is room the glance is asked for again, in the Side.
    if (!narrow && sheetPath !== null) closeGlance();
    if (narrow) reveal();
  }

  /** The glance's sheet: the glance page drawn over the columns; Esc or Space lowers it. */
  const sheetEl = el('div', 'marxy-ex-sheet');
  let sheetHandle: AppPageHandle | null = null;
  let sheetPath: string | null = null;
  function raiseSheet(path: string): void {
    if (sheetPath === path) return;
    sheetHandle?.destroy();
    sheetPath = path;
    sheetHandle = null;
    if (sheetEl.parentElement !== scroller) scroller.append(sheetEl);
    void mountGlance(sheetEl, kit, path).then((h) => {
      if (destroyed || sheetPath !== path) h.destroy();
      else sheetHandle = h;
    });
  }
  function lowerSheet(): void {
    sheetHandle?.destroy();
    sheetHandle = null;
    sheetPath = null;
    sheetEl.remove();
  }
  /** The glance is given up, wherever it is drawn: the Side is given back, or the sheet lowered. */
  function closeGlance(): Promise<void> {
    lowerSheet();
    return kit.glance.close();
  }

  // ---- columns ----
  const widthOf = (c: Col): number => c.manual ?? c.fit;
  const setWidth = (c: Col): void => {
    c.el.style.width = c.tabular || narrow ? '' : `${widthOf(c)}px`;
  };

  /** The column's width for its longest name, measured once on that one name. */
  function fit(c: Col): void {
    if (!c.rows.length) {
      c.fit = COLUMN_MIN;
      return;
    }
    const probe = el('span', 'marxy-ex-measure', longestName(c.rows));
    c.el.append(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    // A column that is not drawn measures nothing: it keeps the width it had.
    if (width > 0) c.fit = fitWidth(width);
  }

  function say(c: Col, text: string, why?: string): void {
    c.body.replaceChildren(el('p', 'marxy-ex-say', text));
    if (why) c.body.append(el('p', 'marxy-ex-why', why));
  }

  /** A row's words for a screen reader, as a list's option or a table's row. */
  function describe(c: Col, node: HTMLElement, nests: boolean): void {
    describeRow(node, nests);
    if (c.tabular) node.setAttribute('role', 'row');
  }

  /** The title each row was drawn with, undefined for one that goes by its file's name. */
  const drawnAs = new WeakMap<HTMLElement, string | undefined>();

  /** What a row is called: a session by its own title with its file's name after it, faint, and any other by its name. */
  function nameParts(c: Col, r: Row): { nm: Node | string; small?: string; title?: string } {
    const title = r.kind === 'file' ? kit.names.titleOf(r.path) : undefined;
    if (title !== undefined) return { nm: markedNode(title), small: r.name, title: `${spokenText(title)}\n${r.name}` };
    return c.tabular ? { nm: r.name, title: r.name } : { nm: r.name };
  }

  function rowEl(c: Col, r: Row): HTMLElement {
    const post = el('span', 'marxy-ex-post');
    if (r.entry?.link) {
      const arrow = el('span', 'marxy-ex-link', '→');
      arrow.title = 'a link';
      post.append(arrow);
    }
    if (opensColumn(r)) {
      const chev = el('span', 'marxy-ex-chev');
      chev.setAttribute('aria-hidden', 'true');
      chev.append(icon('chevron'));
      post.append(chev);
    }
    const pre = c.pictures && r.entry && isImage(r.entry) && !r.entry.onlineOnly ? c.pictures.box(r.entry) : iconOf(r);
    const node = drawRow({ ...nameParts(c, r), pre, post, cls: r.dim ? 'dim' : '' });
    node.classList.add('marxy-l-prow', 'marxy-ex-row');
    drawnAs.set(node, kit.names.titleOf(r.path));
    const { entry } = r;
    if (c.sessions && entry && !entry.isDir && !entry.onlineOnly) c.sessions.watch(node, r.path, () => kit.names.ask(r.path, entry));
    if (c.tabular) {
      node.classList.add('marxy-ex-trow');
      node.querySelector('.marxy-l-nm')?.setAttribute('role', 'gridcell');
      for (const [cls, text] of [['kind', kindCell(r)], ['size', sizeCell(r)], ['changed', changedCell(r)]] as const) {
        const cell = el('span', `marxy-ex-tc marxy-ex-tc-${cls}`, text);
        cell.setAttribute('role', 'gridcell');
        node.append(cell);
      }
    }
    node.dataset.marxyExRow = r.key;
    node.addEventListener('click', () => {
      choose(cols.indexOf(c), r);
      c.body.focus({ preventScroll: true });
      // One column shows at a time: a folder opens as it is chosen, and its column is the one in view.
      if (narrow && opensColumn(r) && !c.tabular) into(cols.indexOf(c));
    });
    node.addEventListener('dblclick', () => activate(cols.indexOf(c), r));
    return node;
  }

  /** A session's title was learned: each row drawn that now goes by another name says it. */
  function rename(c: Col): void {
    for (const node of c.body.querySelectorAll<HTMLElement>('.marxy-ex-row[data-marxy-ex-row]')) {
      if (!derivesTranscript(node.dataset.marxyExRow)) continue;
      const r = c.rows[c.win?.indexOf(node.dataset.marxyExRow!) ?? -1];
      if (!r || kit.names.titleOf(r.path) === drawnAs.get(node)) continue;
      // The name alone changes: the row keeps its place in the list, its cursor and what is said of it.
      const fresh = drawRow(nameParts(c, r));
      // scale: one for each session among the rows drawn, and each query walks only that row
      node.querySelector('.marxy-l-nm')?.replaceChildren(...fresh.querySelector('.marxy-l-nm')!.childNodes);
      node.title = fresh.title;
      describe(c, node, false);
      drawnAs.set(node, kit.names.titleOf(r.path));
    }
  }

  /** Whether `c` is drawn as the table: table view, and the column that lists the folder the page is on. */
  const isTable = (c: Col): boolean => table && cols.length > 1 && c === cols[cols.length - 1];

  /** A column's rows in folder order, or in the table's order when it is the table. A header click or the view's switch sorts
   * the kept folder order; only a new listing or the hidden-names setting makes it again (`rebase`). */
  const rowsOf = (c: Col): readonly Row[] => (isTable(c) ? sortRows(c.base, sort) : c.base);
  const rebase = (c: Col): void => {
    c.base = listingRows(c.listing!, showHidden);
  };

  let headSerial = 0;
  function headOfTable(c: Col): HTMLElement {
    const bar = el('div', 'marxy-ex-thead');
    bar.id = `marxy-ex-th-${++headSerial}`;
    bar.setAttribute('role', 'row');
    for (const hd of HEADERS) {
      const b = el('button', `marxy-ex-th marxy-ex-th-${hd.key}`, hd.label);
      b.type = 'button';
      b.setAttribute('role', 'columnheader');
      const on = sort.key === hd.key;
      b.setAttribute('aria-sort', on ? (sort.desc ? 'descending' : 'ascending') : 'none');
      if (on) b.append(el('span', 'marxy-ex-arrow', sort.desc ? '\u25BE' : '\u25B4'));
      b.addEventListener('click', () => sortBy(c, hd.key));
      bar.append(b);
    }
    return bar;
  }

  function sortBy(c: Col, key: SortKey): void {
    sort = nextSort(sort, key);
    remember();
    c.rows = rowsOf(c);
    paint(c);
    bringCursor(c);
    c.body.focus({ preventScroll: true });
  }

  function paint(c: Col): void {
    c.tabular = isTable(c);
    c.thead?.remove();
    c.thead = null;
    c.body.setAttribute('role', c.tabular ? 'grid' : 'listbox');
    c.body.removeAttribute('aria-owns');
    c.win = null;
    c.pictures?.dispose();
    c.pictures = null;
    c.sessions?.stop();
    c.sessions = c.dir !== null && inPlace(c.dir, kit.places()) ? sessionRows() : null;
    c.body.replaceChildren();
    c.body.removeAttribute('aria-activedescendant');
    c.el.dataset.marxyExState = c.state;
    if (c.state === 'reading') say(c, 'Reading…');
    else if (c.state === 'denied') say(c, 'No access', c.note.dataset.why);
    else if (c.state === 'failed') say(c, 'Could not be read', c.note.dataset.why);
    else if (c.state === 'gone') say(c, 'No longer here');
    else if (c.rows.length === 0) say(c, 'Empty');
    else {
      const rows = c.rows;
      // A folder of images starts each image's row with its picture, drawn small and only near the view.
      if (c.pictured) c.pictures = columnPictures(kit.files, c.body, c.pictured);
      if (c.tabular) {
        c.thead = headOfTable(c);
        c.el.insertBefore(c.thead, c.body);
        c.body.setAttribute('aria-owns', c.thead.id);
      }
      c.win = windowRows(c.body, {
        keys: rows.map((r) => r.key),
        depths: rows.map(() => 0),
        make: (i) => rowEl(c, rows[i]!),
        describe: (node, nests) => describe(c, node, nests),
      });
      if (c.cursor !== null) c.win.mark('marxy-l-cur', c.cursor, true);
    }
    if (!c.tabular) fit(c);
    setWidth(c);
  }

  function noteOf(c: Col): void {
    const parts: string[] = [];
    const volume = c.dir === null ? undefined : computer.volumes.find((v) => plainPath(v.path) === c.dir);
    if (volume) parts.push(`${volume.label || c.dir} · ${volumeWords(volume)}`);
    const cut = c.listing ? cutWords(c.listing) : null;
    if (cut) parts.push(cut);
    if (c.listing && !c.looks) parts.push('r lists it again');
    c.note.textContent = parts.join(' · ');
    c.note.hidden = parts.length === 0;
  }

  const codeOf = (e: unknown): unknown => (e as { code?: unknown } | null)?.code;

  /** Whether a listing is a folder of images, and how its pictures are had. */
  async function howPictured(c: Col, listing: BrowseListing): Promise<PictureHow | null> {
    if (!isImageFolder(showHidden ? listing.entries : listing.entries.filter((e) => !e.hidden))) return null;
    if (!inPlace(c.dir!, kit.places())) return 'rest';
    // The shell serves a picture only from a folder it was told of: tell it before any is asked for. A folder outside the
    // places is never told of: its pictures are read on rest, a file at a time.
    return kit.files.allowPictures(c.dir!).then(() => 'served' as const, () => null);
  }

  async function load(c: Col): Promise<void> {
    const dir = c.dir!;
    try {
      await kit.files.mark(dir);
      const listing = await kit.files.list(dir, c.abort.signal);
      if (destroyed || c.abort.signal.aborted) return;
      c.listing = listing;
      c.looks = looksItself(dir, listing, computer.volumes);
      rebase(c);
      c.rows = rowsOf(c);
      c.pictured = await howPictured(c, listing);
      if (destroyed || c.abort.signal.aborted) return;
      c.state = 'ready';
    } catch (e) {
      if (destroyed || c.abort.signal.aborted) return;
      c.state = codeOf(e) === 'permission' ? 'denied' : 'failed';
      c.note.dataset.why = e instanceof Error ? e.message : String(e);
    }
    noteOf(c);
    paint(c);
    listCursors();
    if (landIn === c) landCursor(c);
    if (firstIn === c) {
      firstIn = null;
      const first = c.rows[0];
      if (first) {
        choose(cols.indexOf(c), first);
        focusCol(cols.indexOf(c));
      }
    }
    drawFacts();
    reveal();
  }

  // ---- the disk changes ----
  /**
   * The folder of `c` is looked at again: `look` on the beat (listed only when a name in it changed), `front` as the window
   * comes back (a small folder is listed whole), `now` for the reader's key and for a file Marxy itself wrote there.
   */
  function refresh(c: Col, how: 'look' | 'front' | 'now'): Promise<void> {
    if (c.dir === null) return Promise.resolve();
    if (c.state === 'reading' || c.el.getBoundingClientRect().width === 0) {
      if (how === 'now') c.owed = true;
      return Promise.resolve();
    }
    if (c.asking) {
      if (how === 'now') c.more = true;
      return c.asking;
    }
    if (c.owed) how = 'now';
    c.owed = false;
    c.asking = listOver(c, c.dir, how);
    return c.asking;
  }

  /** The body of `refresh`: asks until nothing more was asked for meanwhile. */
  async function listOver(c: Col, dir: string, how: 'look' | 'front' | 'now'): Promise<void> {
    try {
      do {
        c.more = false;
        const whole = how === 'now' || (how === 'front' && c.rows.length <= SMALL_FOLDER);
        // No stamp, no short answer: a folder just changed, or on a disk that keeps no times for its folders, is listed.
        const known = whole ? undefined : c.listing?.stamp;
        const signal = c.abort.signal;
        try {
          // A folder that could not be listed, or is gone, may not be marked browsed (or is another folder now).
          if (how === 'now' && !c.listing) await kit.files.mark(dir);
          const listing = known === undefined ? await kit.files.list(dir, signal) : await kit.files.again(dir, known, signal);
          if (listing) {
            const same = c.state === 'ready' && c.listing !== null && sameListing(c.listing, listing);
            const pictured = same ? c.pictured : await howPictured(c, listing);
            if (destroyed || signal.aborted) return;
            if (same) c.listing = listing;
            else takeListing(c, listing, pictured);
          }
        } catch (e) {
          if (destroyed || signal.aborted) return;
          const code = codeOf(e);
          c.note.dataset.why = e instanceof Error ? e.message : String(e);
          takeListing(c, null, null, code === 'not-found' ? 'gone' : code === 'permission' ? 'denied' : 'failed');
        }
        how = 'now';
      } while (c.more);
    } finally {
      c.asking = null;
    }
  }

  /** The row at the top of the view stays there by name, how far it was scrolled past too; a list at its top stays at its top. */
  function keepPlace(c: Col, before: readonly Row[], was: RowWindow, scrolled: number): void {
    if (!c.win || scrolled <= 0 || before.length === 0) return;
    const rowH = Math.max(1, was.top(1) - was.top(0));
    const at = Math.min(before.length - 1, Math.floor(scrolled / rowH));
    c.body.scrollTop = c.win.top(placeIn(before, c.rows, at)) + (scrolled - was.top(at));
    c.win.fill();
  }

  /**
   * What a look found takes the place of the listing drawn: the cursor and the scroll stay on their names. A cursor whose
   * name is gone is on no row, so Enter opens nothing the reader did not choose, and the arrows go on from where it stood.
   */
  function takeListing(c: Col, listing: BrowseListing | null, pictured: PictureHow | null, state: Col['state'] = 'ready'): void {
    if (!listing && c.state === state) return;
    const before = c.rows;
    const was = c.win;
    const at = was && c.cursor !== null ? was.indexOf(c.cursor) : -1;
    const seen = at >= 0 && was!.inView(at);
    const scrolled = c.body.scrollTop;
    c.state = state;
    c.listing = listing;
    c.pictured = pictured;
    if (listing) {
      c.looks = looksItself(c.dir!, listing, computer.volumes);
      rebase(c);
    } else c.base = [];
    c.rows = rowsOf(c);
    c.gap = placeIn(before, c.rows, at >= 0 ? at : c.gap);
    noteOf(c);
    paint(c);
    if (was) keepPlace(c, before, was, scrolled);
    const to = c.win && c.cursor !== null ? c.win.indexOf(c.cursor) : -1;
    // The cursor's row, in view before, stays in view; one the reader had scrolled away from is only named again.
    const node = to < 0 ? null : seen ? c.win!.bring(to) : c.win!.drawn(to);
    if (node) c.body.setAttribute('aria-activedescendant', node.id);
    listCursors();
    if (!sameEntry(before[at]?.entry, c.rows[to]?.entry)) {
      if (c === cols[cols.length - 1] && !glancing()) drawFacts();
      aboutMoved();
    }
    // The folder the next column lists left this one: it says so now, not at its own next look.
    const next = cols[cols.indexOf(c) + 1];
    if (next && at >= 0 && to < 0) void refresh(next, 'now');
  }

  /** Whether any of the column is in the page's view: one scrolled aside, or not drawn beside a table, waits until it is. */
  function onScreen(c: Col): boolean {
    const box = c.el.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    return box.width > 0 && box.right > view.left && box.left < view.right;
  }

  /** The columns drawn again are listed now, when that was asked for while they were not. */
  function listOwed(): void {
    for (const c of cols) if (c.owed) void refresh(c, 'now');
  }

  /** The columns in view that the page may look at by itself, one after another. */
  async function look(front: boolean): Promise<void> {
    for (const c of cols.filter((k) => (k.looks || k.owed) && onScreen(k))) await refresh(c, front ? 'front' : 'look');
  }

  /** `r`: every folder drawn is listed again whatever its disk, and This computer's volumes are asked for again. */
  async function listAgain(): Promise<void> {
    const now = await kit.files.computer().catch(() => computer);
    if (destroyed) return;
    computer = now;
    const c = cols[0]!;
    const scrolled = c.body.scrollTop;
    c.rows = computerRows(computer);
    c.base = c.rows;
    paint(c);
    c.body.scrollTop = scrolled;
    if (active === 0) bringCursor(c);
    await Promise.all(cols.map((k) => refresh(k, 'now')));
    if (!destroyed) kit.say('Listed again');
  }

  function makeCol(dir: string | null): Col {
    const colEl = el('div', 'marxy-ex-col');
    const note = el('div', 'marxy-ex-note');
    note.hidden = true;
    const body = el('div', 'marxy-ex-body');
    body.tabIndex = 0;
    body.setAttribute('role', 'listbox');
    body.setAttribute('aria-label', dir === null ? 'This computer' : `Contents of ${basename(dir) || dir}`);
    const div = el('div', 'marxy-ex-div');
    div.setAttribute('role', 'separator');
    div.setAttribute('aria-orientation', 'vertical');
    colEl.dataset.marxyExCol = dir ?? '';
    colEl.append(note, body, div);
    const c: Col = { dir, el: colEl, body, note, abort: new AbortController(), state: 'reading', listing: null, base: [], rows: [], win: null, cursor: null, gap: 0, looks: false, asking: null, more: false, owed: false, fit: COLUMN_MIN, manual: null, pictures: null, sessions: null, pictured: null, tabular: false, thead: null };
    div.addEventListener('dblclick', () => {
      c.manual = null;
      setWidth(c);
      reveal();
    });
    div.addEventListener('pointerdown', (e) => {
      div.setPointerCapture(e.pointerId);
      const from = e.clientX;
      const start = c.el.getBoundingClientRect().width;
      const move = (m: PointerEvent): void => {
        c.manual = Math.round(Math.max(100, Math.min(900, start + m.clientX - from)));
        setWidth(c);
      };
      const up = (): void => {
        div.removeEventListener('pointermove', move);
        div.removeEventListener('pointerup', up);
        div.removeEventListener('pointercancel', up);
      };
      div.addEventListener('pointermove', move);
      div.addEventListener('pointerup', up);
      div.addEventListener('pointercancel', up);
    });
    setWidth(c);
    return c;
  }

  /** Draws the columns for `next` folders after This computer: the ones already drawn for the same folders stay. */
  function sync(next: string[]): void {
    let keep = 1;
    while (keep <= next.length && cols[keep] && cols[keep]!.dir === next[keep - 1]) keep++;
    for (const gone of cols.splice(keep)) {
      gone.abort.abort();
      gone.win?.stop();
      gone.pictures?.dispose();
      gone.sessions?.stop();
      gone.el.remove();
    }
    if (firstIn && !cols.includes(firstIn)) firstIn = null;
    dirs = next;
    for (let i = keep; i <= next.length; i++) {
      const c = makeCol(next[i - 1]!);
      cols.push(c);
      scroller.insertBefore(c.el, factsEl.parentElement ? factsEl : null);
      paint(c);
      void load(c);
    }
    // Each column's cursor is on the folder the next column lists.
    for (let i = 1; i < cols.length; i++) {
      const c = cols[i]!;
      const chosen = dirs[i] ?? null;
      if (i < cols.length - 1 || chosen !== null) setCursor(c, chosen);
    }
    if (active >= cols.length) active = cols.length - 1;
    applyMode();
    drawCrumbs();
  }

  /** Draws each column as a column or as the table, as the view says: only a column whose form changed is drawn again. */
  function applyMode(): void {
    if (cols.length < 2) table = false;
    root.classList.toggle('marxy-ex-tabular', table);
    tableTool.setAttribute('aria-pressed', String(table));
    for (const c of cols) {
      const want = isTable(c);
      c.el.classList.toggle('marxy-ex-tcol', want);
      if (c.tabular === want) continue;
      c.tabular = want;
      if (c.state === 'ready' && c.listing) c.rows = rowsOf(c);
      paint(c);
    }
    listOwed();
  }

  /** The cursor goes where the address says: the picked name, else the row the view was left on; a column not listed yet waits for `load`. */
  function landCursor(c: Col): void {
    landIn = null;
    const want = pick ? pickedEntry(c.listing?.entries ?? [], pick)?.path : saved?.cursor;
    if (!want) return;
    if (!showHidden && hiddenIn(c, want)) applyHidden(true);
    const r = c.rows.find((row) => row.key === want);
    if (!r) return;
    choose(cols.indexOf(c), r);
    focusCol(cols.indexOf(c));
  }

  /** The view kept for this address: the table, its sort, hidden names and the cursor of the address's own column. */
  function remember(): void {
    if (!settled) return;
    const at = cols[addr];
    keepView(subject, { table, sort, hidden: showHidden, cursor: at?.cursor ?? null });
  }

  /** The folder of column `idx` is now the tab's address: a move into or out of a folder is a step of Back, as Go to folder is. The page stays as it is; the tab is only told. */
  function moveAddress(idx: number): void {
    const folder = cols[idx]?.dir ?? null;
    if (destroyed || folder === subject || idx === addr) return;
    remember();
    subject = folder;
    addr = idx;
    saved = undefined;
    remember();
    const step = { folder };
    announced.push(step);
    // Answered or refused, the step is no longer waiting for an answer.
    const done = (): void => {
      const at = announced.indexOf(step);
      if (at >= 0) announced.splice(at, 1);
    };
    void kit.open(filesPageOf(folder), { here: true }).then(done, done);
  }

  /** The tab was taken to another address (Back, Forward): the columns, view and cursor are made right for it, the columns already drawn for the same folders kept. */
  function retarget(next: string | null): void {
    const named = filesSubjectOf(next);
    // The tab answering a move this page made itself: the page is already there, and an answer to an older step never undoes a newer one.
    if (announced.some((a) => a.folder === named.folder)) return;
    if (destroyed || named.folder === subject) return;
    remember();
    subject = named.folder;
    pick = named.pick;
    saved = viewOf(subject);
    sort = saved?.sort ?? DEFAULT_SORT;
    const hidden = saved?.hidden === true;
    const chain = subject ? chainOf(subject, computer.volumes) : [];
    const to = chain ?? [];
    first.note.hidden = chain !== null;
    if (chain === null) {
      first.note.textContent = `${subject} is not a folder on this computer, so nothing is listed for it.`;
    }
    setCursor(first, to[0] ?? null);
    if (hidden !== showHidden) applyHidden(hidden);
    table = saved?.table === true && to.length > 0;
    sync(to);
    addr = to.length;
    active = cols.length - 1;
    cols.forEach((k, at) => k.el.classList.toggle('marxy-ex-active', at === active));
    landIn = null;
    const c = cols[addr];
    if (c && addr > 0 && (pick || saved?.cursor)) {
      if (c.state === 'ready') landCursor(c);
      else landIn = c;
    }
    listCursors();
    cols[active]!.body.focus({ preventScroll: true });
    drawFacts();
    reveal();
  }

  /** `v` and the head's switch: the folder under the cursor as a table, or back to columns, the cursor kept. */
  function setTable(next: boolean): void {
    if (next && cols.length < 2) {
      kit.say('The table lists a folder; open one first.');
      return;
    }
    table = next;
    remember();
    applyMode();
    const last = cols.length - 1;
    drawFacts();
    focusCol(last);
    bringCursor(cols[last]!);
  }

  /** Table view: into the folder `r` on its first entry (its listing may still be reading; the cursor goes there once it has listed). */
  function enterFolder(r: Row): void {
    sync([...dirs, r.path]);
    firstIn = cols[cols.length - 1]!;
    moveAddress(cols.length - 1);
    focusCol(cols.length - 1);
  }

  /** Table view: up to the folder that holds this one, the cursor on the folder left; from a root, back to columns. */
  function goUp(): void {
    if (dirs.length <= 1) {
      setTable(false);
      return;
    }
    sync(dirs.slice(0, -1));
    const last = cols.length - 1;
    moveAddress(last);
    drawFacts();
    focusCol(last);
    bringCursor(cols[last]!);
  }

  /** Metadata follows the cursor: told once a turn however many columns moved, never reading a file. */
  let aboutQueued = false;
  function aboutMoved(): void {
    if (aboutQueued || destroyed) return;
    aboutQueued = true;
    queueMicrotask(() => {
      aboutQueued = false;
      if (!destroyed) viewerChanged();
    });
  }

  function setCursor(c: Col, key: string | null): void {
    c.cursor = key;
    c.win?.mark('marxy-l-cur', key, true);
    if (c === cols[addr]) remember();
    aboutMoved();
  }

  // ---- the facts column ----
  /** The rest timer and the read it starts: one at a time, both dropped the moment the cursor moves. */
  let restTimer: ReturnType<typeof setTimeout> | null = null;
  let restRead: AbortController | null = null;
  /** The first lines already read, for the file they came from. */
  let shown: { readonly path: string; readonly stamp: string; readonly text: string } | null = null;

  function dropRest(): void {
    if (restTimer !== null) clearTimeout(restTimer);
    restTimer = null;
    restRead?.abort();
    restRead = null;
  }

  function showHead(text: string): void {
    const old = factsEl.querySelector('.marxy-ex-head-lines');
    const pre = old ?? el('pre', 'marxy-ex-head-lines');
    pre.textContent = text;
    if (!old) factsEl.prepend(pre);
  }

  /** The file has no lines to show any more: the ones it had go. */
  function dropHead(): void {
    shown = null;
    factsEl.querySelector('.marxy-ex-head-lines')?.remove();
  }

  /** After the cursor has rested on a file, reads its first lines; moving on aborts the read. */
  function restOn(row: Row): void {
    dropRest();
    if (!readsHead(row)) return;
    const path = row.path;
    // A file that changed since it was read is read again.
    const stamp = `${path}|${row.entry?.size}|${row.entry?.mtimeMs}`;
    if (shown?.path === path) {
      // The lines it had stay until the new ones are here.
      showHead(shown.text);
      if (shown.stamp === stamp) return;
    }
    restTimer = setTimeout(() => {
      restTimer = null;
      const read = new AbortController();
      restRead = read;
      kit.files.rest(path, HEAD_BYTES, read.signal).then(
        (bytes) => {
          if (destroyed || read.signal.aborted) return;
          restRead = null;
          const text = headOf(path, bytes);
          if (text === null) {
            dropHead();
            return;
          }
          shown = { path, stamp, text };
          showHead(text);
        },
        () => {
          if (restRead !== read) return;
          restRead = null;
          dropHead();
        },
      );
    }, REST_MS);
  }

  // ---- the glance ----
  /** The reader asked for the glance and it has not been given up: Space opened it and nothing has closed it since. */
  let glanceWanted = false;
  /** The first show is under way: the Side is not yet the glance's. */
  let glanceOpening = false;

  /** Whether the glance is up (or being raised): the facts column then gives its room to the columns. */
  function glancing(): boolean {
    if (glanceWanted && !glanceOpening && !kit.glance.isOpen()) {
      glanceWanted = false;
      lowerSheet();
    }
    return glanceWanted;
  }

  /** The glance goes to the file under the cursor; asked while it is up, the Side's page is replaced (the newest wins). */
  async function glanceOn(row: Row): Promise<void> {
    const e = row.entry;
    if (!e || kit.glance.about(row.path) !== null) {
      // The rest that follows Space finds its own file still opening: the show under way says when that is over, or a key
      // pressed meanwhile would find no glance to give back.
      if (kit.glance.isOpen()) glanceOpening = false;
      return;
    }
    const first = !kit.glance.isOpen();
    const shown = await kit.glance.show(row.path, { line: glanceLine(row), onlineOnly: e.onlineOnly === true, size: e.size });
    glanceOpening = false;
    if (destroyed) return;
    if (shown && kit.glance.sheeted()) raiseSheet(row.path);
    if (!shown && first) {
      glanceWanted = false;
      drawFacts();
    }
  }

  /** Space: the glance on the file under the cursor, or given back when it is up. */
  function toggleGlance(row: Row | undefined, c: Col): void {
    if (glancing()) {
      glanceWanted = false;
      void closeGlance().then(() => {
        if (!destroyed) c.body.focus({ preventScroll: true });
      });
      drawFacts();
      return;
    }
    if (!row || !glances(row)) {
      kit.say('Space glances at a file; this is not one.');
      return;
    }
    glanceWanted = true;
    glanceOpening = true;
    drawFacts();
    void glanceOn(row);
  }

  function drawFacts(): void {
    dropRest();
    const last = cols[cols.length - 1]!;
    const row = last.cursor !== null && last.win ? last.rows[last.win.indexOf(last.cursor)] : undefined;
    if (!row || (opensColumn(row) && !last.tabular)) {
      factsEl.remove();
      return;
    }
    // The glance is up: it follows the cursor once it rests on a file, and the facts are its head's line.
    if (glancing()) {
      factsEl.remove();
      if (glances(row)) restTimer = setTimeout(() => { restTimer = null; void glanceOn(row); }, REST_MS);
      return;
    }
    const { title, facts } = factsOf(row, kit.places());
    factsEl.replaceChildren(el('h2', 'marxy-ex-ft', title));
    for (const f of facts) {
      const line = el('div', 'marxy-ex-fact');
      line.append(el('span', 'marxy-ex-fl', f.label), el('span', 'marxy-ex-fv', f.value));
      factsEl.append(line);
    }
    if (factsEl.parentElement !== scroller) scroller.append(factsEl);
    restOn(row);
  }

  /** Scrolls sideways so the active column and the one after it (or its facts) are in view, its left edge whole. */
  function reveal(): void {
    const c = cols[active];
    if (!c || table) return;
    const next = cols[active + 1]?.el ?? (active === cols.length - 1 && factsEl.parentElement === scroller ? factsEl : null);
    const right = (next ?? c.el).offsetLeft + (next ?? c.el).offsetWidth;
    if (right > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = right - scroller.clientWidth;
    if (c.el.offsetLeft < scroller.scrollLeft) scroller.scrollLeft = c.el.offsetLeft;
  }

  // ---- moving and acting ----
  function bringCursor(c: Col): void {
    if (!c.win || c.cursor === null) return;
    const i = c.win.indexOf(c.cursor);
    const node = c.win.bring(i);
    if (node) c.body.setAttribute('aria-activedescendant', node.id);
  }

  /** The cursor goes to `r` in column `i`; a folder opens in the next column at once, anything else leaves the facts. */
  function choose(i: number, r: Row): void {
    if (i < 0) return;
    const c = cols[i]!;
    setCursor(c, r.key);
    bringCursor(c);
    // In the table a folder is only a row: it opens when asked (→, Enter), not when the cursor reaches it.
    if (c.tabular) {
      drawFacts();
      return;
    }
    if (opensColumn(r)) {
      if (r.kind === 'home') sync(chainOf(r.path, computer.volumes) ?? dirs.slice(0, i));
      else sync([...dirs.slice(0, i), r.path]);
    } else {
      sync(dirs.slice(0, i));
    }
    if (r.kind === 'home') setCursor(cols[0]!, r.key);
    drawFacts();
    reveal();
  }

  function focusCol(i: number): void {
    const c = cols[i];
    if (!c) return;
    active = i;
    aboutMoved();
    // The active column is the one drawn in a narrow window, and a column that is not drawn cannot take the focus.
    cols.forEach((k, at) => k.el.classList.toggle('marxy-ex-active', at === i));
    c.body.focus({ preventScroll: true });
    listOwed();
    reveal();
  }

  /** Into the folder under the cursor, on its first entry; the next column may still be reading, then it is put there once listed. */
  function into(i: number): void {
    if (cols[i]!.tabular) {
      const r = rowUnder(i);
      if (r?.kind === 'folder') enterFolder(r);
      return;
    }
    const next = cols[i + 1];
    if (!next) return;
    const homeRow = cols[i]!.cursor?.startsWith('home:') === true;
    if (!homeRow) moveAddress(i + 1);
    if (next.state === 'ready' && next.rows[0]) {
      choose(i + 1, next.rows[0]);
      focusCol(i + 1);
    } else if (next.state === 'reading') {
      firstIn = next;
    }
  }

  function rowUnder(i: number): Row | undefined {
    const c = cols[i];
    return c?.win && c.cursor !== null ? c.rows[c.win.indexOf(c.cursor)] : undefined;
  }

  function activate(i: number, r: Row): void {
    if (opensColumn(r)) {
      if (cols[i]!.cursor !== r.key) choose(i, r);
      into(i);
    } else if (r.kind === 'file') {
      // A real tab in this pane, read whole; the glance has done its looking, so the Side is given back first.
      if (glancing()) {
        glanceWanted = false;
        void closeGlance().then(() => kit.open(r.path));
      } else void kit.open(r.path);
    }
  }

  // ---- getting there ----
  /** A name typed in the field: the cursor goes to that row of the active column (a jump, not a step of Back). */
  function jumpName(name: string): boolean {
    const c = cols[active];
    const r = c && c.state === 'ready' ? jumpTo(c.rows, name) : undefined;
    if (!c || !r) return false;
    choose(active, r);
    focusCol(active);
    return true;
  }

  /** `+`: the folder the head names becomes a place. A drive's root never does (the add itself refuses a whole disk). */
  function addHere(): void {
    const folder = dirs[dirs.length - 1];
    if (folder === undefined) {
      kit.say('Open a folder first: + adds the folder the path names');
      return;
    }
    if (dirs.length <= 1) {
      kit.say('A whole drive is never a place · open a folder in it and press +');
      return;
    }
    void kit.folder.addPlace(folder);
  }

  /** `c`: the path of the row under the cursor in this column, else of the column's own folder. */
  function copyHere(i: number): void {
    const text = rowUnder(i)?.path ?? cols[i]?.dir ?? null;
    if (text === null) kit.say('There is no path to copy here');
    else void kit.copy(text, 'Copied its path');
  }

  /** Hidden names on or off: every column that has its listing is made again from it, its pictures still on the way or not. */
  function applyHidden(on: boolean): void {
    showHidden = on;
    hiddenTool.setAttribute('aria-pressed', String(showHidden));
    for (const c of cols) {
      if (!c.listing) continue;
      rebase(c);
      c.rows = rowsOf(c);
      paint(c);
      bringCursor(c);
    }
  }

  /** Whether `path` is one of the hidden names of `c`'s listing. */
  const hiddenIn = (c: Col, path: string | null): boolean => c.listing?.entries.some((e) => e.hidden === true && e.path === path) === true;

  /** A cursor is never on a name that is not listed: a hidden one (a folder of the path, the row left on) turns hidden names on. */
  function listCursors(): void {
    if (showHidden || !cols.some((c) => hiddenIn(c, c.cursor))) return;
    applyHidden(true);
    remember();
  }

  /**
   * Hidden names just went off: the first column whose cursor was on one gets the nearest listed row, and the columns past
   * it follow from that row. The address moves there if its own column closed, and the keyboard if its own did. A folder
   * unlisted for another reason (made since, past a cut, spelt otherwise) is not a hidden name and stays.
   */
  function leaveHidden(before: readonly (readonly Row[])[]): void {
    const i = cols.findIndex((c) => c.state === 'ready' && hiddenIn(c, c.cursor));
    const c = cols[i];
    if (!c) return;
    const to = nearestListed(before[i]!, c.rows, c.cursor!);
    const keys = active > i;
    // Before the columns close, so Back keeps the cursor of the address left.
    if (addr > i) moveAddress(i);
    // In the table nothing opens: this column becomes the table.
    if (table || !to) sync(dirs.slice(0, i));
    if (to) choose(i, to);
    else setCursor(c, null);
    if (keys) focusCol(i);
  }

  function toggleHidden(): void {
    const before = cols.map((c) => c.rows);
    applyHidden(!showHidden);
    remember();
    if (!showHidden) leaveHidden(before);
    drawFacts();
    reveal();
  }

  const keys = new AbortController();
  root.addEventListener(
    'keydown',
    (e) => {
      const target = e.target;
      if (!(target instanceof HTMLElement) || !target.classList.contains('marxy-ex-body')) return;
      if (e.ctrlKey || e.metaKey || e.altKey || composing(e)) return;
      // Held, a key that acts once (open, the glance, hidden names, the table, copy) runs once; the keys that only
      // move repeat.
      if (!mayAct(e, { repeats: !ONCE_KEYS.has(e.key) })) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const i = cols.findIndex((c) => c.body === target);
      const c = cols[i];
      if (!c) return;
      const n = c.rows.length;
      const at = c.win && c.cursor !== null ? c.win.indexOf(c.cursor) : -1;
      const step = (to: number): void => {
        if (n === 0) return;
        choose(i, c.rows[Math.max(0, Math.min(n - 1, to))]!);
      };
      const rowH = c.win ? Math.max(1, c.win.top(1) - c.win.top(0)) : 1;
      const page = Math.max(1, Math.floor(target.clientHeight / rowH) - 1);
      let handled = true;
      switch (e.key) {
        case 'ArrowDown': step(at < 0 ? c.gap : at + 1); break;
        case 'ArrowUp': step((at < 0 ? c.gap : at) - 1); break;
        case 'Home': step(0); break;
        case 'End': step(n - 1); break;
        case 'PageDown': step(at < 0 ? c.gap : at + page); break;
        case 'PageUp': step((at < 0 ? c.gap : at) - page); break;
        case 'ArrowRight': {
          const r = rowUnder(i);
          if (!r) step(c.gap);
          else if (opensColumn(r)) into(i);
          break;
        }
        case 'ArrowLeft':
          if (c.tabular) goUp();
          else if (i > 0) {
            focusCol(i - 1);
            moveAddress(i - 1);
          }
          break;
        case 'Enter':
        case 'o': {
          const r = rowUnder(i);
          // The open takes a held key with it: its repeats must not land on the file that takes focus.
          if (r) carryHold(e);
          if (r) activate(i, r);
          break;
        }
        case 'O': {
          const r = rowUnder(i);
          if (r?.kind === 'file') {
            carryHold(e);
            void kit.open(r.path, { beside: true });
          } else if (r) kit.say('O opens a file beside; this is not a file.');
          break;
        }
        case ' ': toggleGlance(rowUnder(i), c); break;
        case 'Escape':
          if (glancing()) toggleGlance(undefined, c);
          else handled = false;
          break;
        case '.': toggleHidden(); break;
        case 'v': setTable(!table); break;
        case '/': goto?.open(); break;
        case '+': addHere(); break;
        case 'c': copyHere(i); break;
        case 'r': void listAgain(); break;
        case 'f':
          if (c.dir === null) kit.say('Find looks in a folder: open one first');
          else kit.folder.findIn(c.dir);
          break;
        case '~': {
          const r = rowUnder(i);
          if (r?.kind === 'file') void kit.folder.compareBeside(r.path);
          else kit.say('~ compares a file with the one beside; this is not a file.');
          break;
        }
        default: handled = false;
      }
      if (handled) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    { signal: keys.signal },
  );
  root.addEventListener(
    'focusin',
    (e) => {
      const at = cols.findIndex((c) => c.el.contains(e.target as Node));
      if (at < 0) return;
      active = at;
      aboutMoved();
      cols.forEach((c, k) => c.el.classList.toggle('marxy-ex-active', k === at));
    },
    { signal: keys.signal },
  );

  goto = createGoTo({
    crumbs,
    kit,
    home: computer.home,
    current: () => dirs[dirs.length - 1] ?? '',
    jumpName,
    restore: drawCrumbs,
    focusColumns: () => cols[active]?.body.focus({ preventScroll: true }),
    destroyed: () => destroyed,
  });

  // A right-click on a row makes it the cursor row and opens the file menu for it: a file's, with Glance where Space would
  // glance; a folder's, a drive's or Home's, the folder menu. Nothing opens: the next column and the facts wait for the
  // next key or click, as their drawing scrolls the page sideways and a scroll closes a menu. The menu key opens the
  // cursor row's.
  const offMenu = kit.fileMenu(root, (target) => {
    const node = target.closest<HTMLElement>('.marxy-ex-row');
    const c = cols.find((x) => (node ? x.body.contains(node) : x.body === target));
    if (!c?.win) return null;
    const key = node ? (node.dataset.marxyExRow ?? null) : c.cursor;
    const r = key === null ? undefined : c.rows[c.win.indexOf(key)];
    if (!r) return null;
    if (node && c.cursor !== r.key) {
      setCursor(c, r.key);
      bringCursor(c);
      c.body.focus({ preventScroll: true });
    }
    if (opensColumn(r)) return { path: r.path, folder: true };
    if (r.kind !== 'file') return null;
    return {
      path: r.path,
      online: r.entry?.onlineOnly === true,
      ...(glances(r) ? { own: [{ title: glancing() ? 'Close the glance' : 'Glance', bind: 'Space', run: () => toggleGlance(r, c) }] } : {}),
    };
  });

  // ---- start: This computer, then the columns down to the address ----
  fitNarrow();
  const sizes = new ResizeObserver(() => {
    fitNarrow();
    listOwed();
  });
  sizes.observe(root);
  const first = makeCol(null);
  first.state = 'ready';
  first.rows = computerRows(computer);
  first.base = first.rows;
  cols.push(first);
  scroller.append(first.el);
  paint(first);
  const chain = subject ? chainOf(subject, computer.volumes) : [];
  const start = chain ?? [];
  if (chain === null) {
    first.note.textContent = `${subject} is not a folder on this computer, so nothing is listed for it.`;
    first.note.hidden = false;
  }
  setCursor(first, start[0] ?? null);
  table = saved?.table === true && start.length > 0;
  sync(start);
  active = cols.length - 1;
  cols[active]!.el.classList.add('marxy-ex-active');
  addr = start.length;
  if (start.length > 0 && (pick || saved?.cursor)) landIn = cols[active]!;
  settled = true;
  lookAgain(window, look, pageLife.signal);
  // A file Marxy wrote itself (Save as, Fork, an export) is shown at once.
  const offWritten = kit.files.onWritten((path) => {
    const folder = parentOf(path);
    for (const c of cols) if (folder !== null && c.dir !== null && sameFilePath(c.dir, folder)) void refresh(c, 'now');
  });
  if (start.length === 0) cols[0]!.body.focus({ preventScroll: true });
  else cols[active]!.body.focus({ preventScroll: true });
  reveal();

  const offNames = kit.names.onChange(() => cols.forEach(rename));

  const destroy = (): void => {
    destroyed = true;
    offMenu();
    offWritten();
    offNames();
    if (glanceWanted) void closeGlance();
    sizes.disconnect();
    dropRest();
    keys.abort();
    pageLife.abort();
    goto?.dispose();
    for (const c of cols) {
      c.abort.abort();
      c.win?.stop();
      c.pictures?.dispose();
      c.sessions?.stop();
    }
  };
  return {
    destroy,
    goTo: () => goto?.open(),
    retarget,
    subject: () => {
      const c = cols[active];
      return explorerSubject(c && c.win && c.cursor !== null ? c.rows[c.win.indexOf(c.cursor)] : undefined, c?.dir ?? null, kit.places());
    },
  };
}
