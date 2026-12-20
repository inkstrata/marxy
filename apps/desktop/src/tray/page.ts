// The tray's page and a file's reply page, pages of the app's own (`marxy:tray`, `marxy:reply:<path>`, viewers/app-pages.ts):
// a tab each, with Back, and given the kit context and nothing else. The tray lists what `y`
// collected, in order, each with its source and its exact text and a line of note: reorder, remove, copy all as Markdown,
// write it to a new file, clear. A reply lays a file's margin notes out the same way, each under the lines it is on. On
// either page `j` and `k` move between pieces; on the tray `Alt+↑`/`Alt+↓` reorder, `d` removes and `n` goes to the note.
import { basename, dirname } from '@marxy/core/src/index-model/paths.ts';
import { composing, mayAct } from '../keys/event.ts';
import { isUntitled } from '../document/untitled.ts';
import type { KitContext } from '../kits/context.ts';
import { notify } from '../notices/index.ts';
import { notesFor, onNotes } from '../notes/store.ts';
import { pieceRef, piecesAsMarkdown, replyPieces, type Piece } from './markdown.ts';
import { clearTray, dropPiece, movePiece, noteHeld, onTray, trayPieces } from './tray.ts';

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(label: string, act: string, run: () => void, primary = false): HTMLButtonElement {
  const b = el('button', 'marxy-btn', label);
  b.type = 'button';
  b.toggleAttribute('data-marxy-primary', primary);
  b.setAttribute('data-marxy-page-act', act);
  b.addEventListener('click', run);
  return b;
}

const rowIndex = (row: HTMLElement): number => Number(row.getAttribute('data-marxy-piece'));

/** The note field the reader is typing in, if it is one of `list`'s. */
const typingIn = (list: HTMLElement): HTMLInputElement | null => {
  const a = document.activeElement;
  return a instanceof HTMLInputElement && a.classList.contains('marxy-piece-note') && list.contains(a) ? a : null;
};

/** The piece a row's field was typed for, held as the object itself, to find it again when the rows are drawn anew. */
const fieldFor = new WeakMap<HTMLElement, Piece>();

function rowFor(p: Piece, i: number, editable: boolean, kit: KitContext, commit: (field: HTMLInputElement) => void): HTMLElement {
  const row = el('div', 'marxy-piece');
  row.setAttribute('data-marxy-piece', String(i));
  row.tabIndex = -1;
  const src = el('button', 'marxy-piece-src', pieceRef(p));
  src.type = 'button';
  src.title = 'Go to where this came from, in the Side';
  src.addEventListener('click', () => void goTo(kit, p));
  const text = el('pre', 'marxy-piece-text', p.text);
  row.append(src, text);
  if (editable) {
    const note = el('input', 'marxy-piece-note');
    note.type = 'text';
    note.placeholder = 'A line of note';
    note.value = p.note;
    note.setAttribute('aria-label', `Note on ${pieceRef(p)}`);
    fieldFor.set(note, p);
    // The note is kept as the field is left, without the rows being drawn again, so the click that left it still lands.
    note.addEventListener('blur', () => commit(note));
    note.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (composing(e)) return;
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        if (e.key === 'Enter') commit(note);
        row.focus();
      }
    });
    const acts = el('div', 'marxy-piece-acts');
    acts.append(
      button('Up', 'up', () => movePiece(rowIndex(row), -1)),
      button('Down', 'down', () => movePiece(rowIndex(row), 1)),
      button('Remove', 'remove', () => dropPiece(rowIndex(row))),
    );
    row.append(note, acts);
  } else if (p.note) {
    row.append(el('p', 'marxy-piece-said', p.note));
  }
  return row;
}

/** Draws `pieces` as rows into `list`; `editable` adds the tray's reorder, remove and note. A field being typed in keeps its row, and focus, where it is. */
function rows(list: HTMLElement, pieces: readonly Piece[], editable: boolean, kit: KitContext, commit: (field: HTMLInputElement) => void = () => {}): void {
  const field = editable ? typingIn(list) : null;
  const keptRow = field?.closest<HTMLElement>('[data-marxy-piece]') ?? null;
  const was = field ? fieldFor.get(field) : undefined;
  const at = keptRow && was ? pieces.indexOf(was) : -1;
  if (!keptRow || at < 0) {
    const all = document.createDocumentFragment();
    pieces.forEach((p, i) => all.append(rowFor(p, i, editable, kit, commit)));
    list.replaceChildren(all);
    return;
  }
  for (const c of [...list.children]) if (c !== keptRow) c.remove();
  keptRow.setAttribute('data-marxy-piece', String(at));
  // Rows go in before and after the kept one; it is never moved, which would take focus from the field.
  const before = document.createDocumentFragment();
  const after = document.createDocumentFragment();
  pieces.forEach((p, i) => {
    if (i !== at) (i < at ? before : after).append(rowFor(p, i, editable, kit, commit));
  });
  list.prepend(before);
  list.append(after);
}

/** Opens where a piece came from beside the page, at its lines: the file in the Side, the page kept as it is. */
async function goTo(kit: KitContext, p: Piece): Promise<void> {
  if (p.address === undefined) return kit.open(p.path, { beside: true, line: p.first });
  await kit.open(p.path, { beside: true });
  // A part of a page of the app's own: found by its address once the page is drawn.
  const { partsSeek } = await import('../parts/cursor.ts');
  for (let i = 0; i < 30 && !partsSeek(p.address); i++) await new Promise((r) => requestAnimationFrame(r));
}

/** j, k between rows; the tray's d, n and Alt+arrows. Focus is kept on a row so the keys stay the page's. */
function pageKeys(column: HTMLElement, listOf: () => HTMLElement, editable: boolean): void {
  column.tabIndex = -1;
  const current = (): number => Number((document.activeElement as HTMLElement | null)?.closest?.('[data-marxy-piece]')?.getAttribute('data-marxy-piece') ?? -1);
  const focusRow = (i: number): void => {
    const all = listOf().querySelectorAll<HTMLElement>('[data-marxy-piece]');
    const row = all[Math.max(0, Math.min(i, all.length - 1))];
    row?.focus();
    row?.scrollIntoView({ block: 'nearest' });
  };
  column.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey) return;
    const list = listOf();
    const i = current();
    let handled = true;
    if (e.key === 'j' && !e.altKey) focusRow(i + 1);
    else if (e.key === 'k' && !e.altKey) focusRow(i - 1);
    else if (editable && e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && i >= 0) {
      const dir = e.key === 'ArrowUp' ? -1 : 1;
      if (movePiece(i, dir)) queueMicrotask(() => focusRow(i + dir));
    } else if (editable && e.key === 'd' && !e.altKey && i >= 0) {
      // Held, `d` would take piece after piece: it runs once.
      if (mayAct(e)) {
        dropPiece(i);
        queueMicrotask(() => focusRow(i));
      }
    } else if (editable && e.key === 'n' && !e.altKey && i >= 0) list.querySelector<HTMLInputElement>(`[data-marxy-piece="${i}"] .marxy-piece-note`)?.focus();
    else handled = false;
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  });
}

/** The folder new files from the tray go in: the place the first piece's file is in, else its folder. */
function workspaceOf(kit: KitContext, pieces: readonly Piece[]): string | null {
  const path = pieces[0]?.path ?? kit.doc()?.path;
  if (!path || !path.includes('/')) return null;
  let best: string | null = null;
  for (const root of kit.places()) {
    const r = root.replace(/[\\/]+$/, '');
    if ((path === r || path.startsWith(`${r}/`)) && (best === null || r.length > best.length)) best = r;
  }
  return best ?? dirname(path);
}

/** Draws the tray into `column` and keeps it true as the tray changes; the function returned lets go of what it listens to. */
export function mountTray(column: HTMLElement, kit: KitContext): () => void {
  let quiet = false;
  // A note kept as its field is left tells the tray, which need not draw the page again: only the note changed.
  // It goes to the piece the field was typed for, never to a row number; a piece that is gone gets nothing.
  const commit = (field: HTMLInputElement): void => {
    const held = fieldFor.get(field);
    if (!held || field.value === held.note) return;
    quiet = true;
    try {
      const now = noteHeld(held, field.value);
      if (now) fieldFor.set(field, now);
      else notify({ kind: 'refused', text: 'That piece is gone · its note was not kept' });
    } finally {
      quiet = false;
    }
  };
  const lead = (n: number): string => `${plural(n, 'piece', 'pieces')}, in the order you took them, each with its source. j and k move between them, Alt+↑ and Alt+↓ reorder, d removes, n writes a line of note. Kept until Marxy closes.`;
  const draw = (): void => {
    if (quiet) return;
    const pieces = trayPieces();
    const held = column.querySelector<HTMLElement>('.marxy-pieces');
    // A field being typed in stays: the rest of the page is drawn around it.
    if (held && pieces.length > 0 && typingIn(held)) {
      column.querySelector('.marxy-apppage-lead')!.textContent = lead(pieces.length);
      rows(held, pieces, true, kit, commit);
      return;
    }
    const keep = Number((document.activeElement as HTMLElement | null)?.closest?.('[data-marxy-piece]')?.getAttribute('data-marxy-piece') ?? -1);
    column.replaceChildren(el('h1', 'marxy-apppage-title', 'Tray'));
    if (pieces.length === 0) {
      column.append(el('p', 'marxy-apppage-lead', 'Nothing collected yet. Put the cursor on any part of any document and press y. Each piece keeps the file and lines it came from, so what you gather can be checked. The tray lasts until Marxy closes.'));
      return;
    }
    column.append(el('p', 'marxy-apppage-lead', lead(pieces.length)));
    const bar = el('div', 'marxy-page-bar');
    bar.append(
      button('Copy all as Markdown', 'copy', () => void kit.copy(piecesAsMarkdown(trayPieces()), `Copied ${plural(trayPieces().length, 'piece', 'pieces')} as Markdown, each with its source`), true),
      button('Write to a new file', 'file', () => void writeTray(kit)),
      button('Clear', 'clear', () => clearTray()),
    );
    const list = el('div', 'marxy-pieces');
    column.append(bar, list);
    rows(list, pieces, true, kit, commit);
    if (keep >= 0) (list.querySelector<HTMLElement>(`[data-marxy-piece="${Math.min(keep, pieces.length - 1)}"]`))?.focus();
  };
  const off = onTray(draw);
  draw();
  pageKeys(column, () => column.querySelector<HTMLElement>('.marxy-pieces') ?? column, true);
  column.focus();
  return off;
}

async function writeTray(kit: KitContext): Promise<void> {
  const pieces = trayPieces();
  const dir = workspaceOf(kit, pieces);
  if (!dir) {
    notify({ kind: 'refused', text: 'No folder to write in · nothing was written · open a file first' });
    return;
  }
  const path = await kit.writeNew(dir, 'gathered', `# Gathered\n\n${piecesAsMarkdown(pieces)}`);
  if (!path) return;
  await kit.open(path);
  notify({ kind: 'done', text: `Wrote ${basename(path)} with ${plural(pieces.length, 'piece', 'pieces')}` });
}

/** Draws `path`'s notes as a reply into `column`; the function returned lets go of what it listens to. */
export function mountReply(column: HTMLElement, kit: KitContext, path: string): () => void {
  const name = basename(path);
  let text = '';
  let gone = false;
  const draw = (): void => {
    const pieces = replyPieces(path, text, notesFor(path));
    column.replaceChildren(el('h1', 'marxy-apppage-title', `Reply to ${name}`));
    if (pieces.length === 0) {
      column.append(el('p', 'marxy-apppage-lead', `No notes on ${name} yet. Press n on any part of it; a reply is your notes, each beside the lines it answers.`));
      return;
    }
    column.append(el('p', 'marxy-apppage-lead', `Your ${plural(pieces.length, 'note', 'notes')}, each under the opening of the part it answers and where that is. Paste it back to whoever, or whatever, wrote the file.`));
    const bar = el('div', 'marxy-page-bar');
    bar.append(
      button('Copy as Markdown', 'copy', () => void kit.copy(piecesAsMarkdown(pieces), 'Copied the reply as Markdown'), true),
      button('Write to a file', 'file', () => void writeReply(kit, path, pieces)),
    );
    const list = el('div', 'marxy-pieces');
    column.append(bar, list);
    rows(list, pieces, false, kit);
  };
  // The file's text is what its notes quote: read as a pane holds it, again whenever its notes change.
  const refresh = async (): Promise<void> => {
    const now = await kit.textOf(path);
    if (gone) return;
    text = now ?? '';
    draw();
  };
  const off = onNotes((p) => {
    if (p === path) void refresh();
  });
  void refresh();
  pageKeys(column, () => column, false);
  column.focus();
  return () => {
    gone = true;
    off();
  };
}

async function writeReply(kit: KitContext, path: string, pieces: readonly Piece[]): Promise<void> {
  if (isUntitled(path)) {
    notify({ kind: 'refused', text: 'This document is not saved yet, so it has no folder · nothing was written · Save it first, or copy the reply' });
    return;
  }
  const stem = basename(path).replace(/\.[^.]+$/, '');
  const written = await kit.writeNew(dirname(path), `${stem}.reply`, `# Reply to ${basename(path)}\n\n${piecesAsMarkdown(pieces)}`);
  if (!written) return;
  await kit.open(written);
  notify({ kind: 'done', text: `Wrote ${basename(written)}` });
}
