// Notes (a kit, behind the proposal `notes`): every margin note the reader wrote, grouped by file (this file, then this
// place, then the rest), and after them the tray's pieces. `o` goes to a note (a note of another file opens it beside, at
// the note's lines), `e` edits it, `d` removes it, `y` collects its part in the tray, `/` filters. Nothing new is kept:
// the notes are notes/store.ts's, the tray tray/tray.ts's; this panel reads them and changes them through their owners.
// It is a kit's panel, so it is handed the kit context and nothing more: no app handle.
import { basename, dirname } from '@marxy/core/src/index-model/paths.ts';
import { documentName, isUntitled } from '../../document/untitled.ts';
import type { Note } from '../../notes/anchor.ts';
import { remap, type PathMove } from '../../files/moved.ts';
import { allNotes, notesFor, onNotes, onNotesMoved, setNotes } from '../../notes/store.ts';
import { proposalOn } from '../../proposals/state.ts';
import { byteOfLine } from '../../line/refs.ts';
import { partPiece, pieceOf, pieceRef, type Piece } from '../../tray/markdown.ts';
import { collect, dropPiece, notePiece, onTray, trayPieces } from '../../tray/tray.ts';
import { refindNote, refindPiece } from './notes-keep.ts';
import type { KitPanelContext, KitPanelDef, RailBadge, RowEvent } from '../types.ts';
import { empty, fld, gh, hint, row, sec } from '../ui.ts';
import { composing } from '../../keys/event.ts';

/**
 * What `e` is editing: a note (in its file) or a tray piece, held as the note or the piece itself and refound when the notes
 * or the tray change (notes-keep.ts), never by a line number or a place in the tray, which move while the field is open.
 */
type Editing = { kind: 'note'; path: string; note: Note; prev: readonly Note[] } | { kind: 'piece'; piece: Piece; i: number };

export interface NotesState {
  /** The filter `/` writes. */
  q: string;
  editing: Editing | null;
  draft: string;
  /** The edit field takes the keys on the next draw. */
  focusEdit: boolean;
  offs?: readonly (() => void)[];
}

type Ctx = KitPanelContext<NotesState>;

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const nameOf = (path: string): string => (isUntitled(path) ? documentName(path) : basename(path));
const linesOf = (n: Note): string => (n.address !== undefined ? n.address : n.l1 - n.l0 > 1 ? `${n.l0 + 1}–${n.l1}` : String(n.l0 + 1));
const noteKey = (path: string, n: Note): string => `n|${path}|${n.address ?? n.l0}`;

/** The notes and the tray tell the panel when they change: it draws again, or its badge does when it is not shown. */
function follow(ctx: Ctx): void {
  const changed = (): void => {
    track(ctx.st);
    ctx.redraw();
  };
  const moved = (move: PathMove): void => {
    const e = ctx.st.editing;
    if (e?.kind === 'note') e.path = remap(move, e.path) ?? e.path;
  };
  ctx.st.offs ??= [onNotes(changed), onNotesMoved(moved), onTray(changed)];
}

/** The edit's note or piece after a change: held where it went; when it is gone the edit stays as it was, and Enter says so. */
function track(st: NotesState): void {
  const e = st.editing;
  if (e?.kind === 'note') {
    const list = notesFor(e.path);
    const at = refindNote(list, e.note, e.prev);
    if (at !== undefined) {
      e.note = at;
      e.prev = list;
    }
  }
  else if (e?.kind === 'piece') {
    const at = refindPiece(trayPieces(), e.piece, e.i);
    if (at >= 0) {
      e.i = at;
      e.piece = trayPieces()[at]!;
    }
  }
}

/** The Places folder `path` is in (the longest that holds it), or null. */
function placeOf(path: string, places: readonly string[]): string | null {
  let best: string | null = null;
  for (const root of places) {
    const r = root.replace(/[\\/]+$/, '');
    if ((path === r || path.startsWith(`${r}/`)) && (best === null || r.length > best.length)) best = r;
  }
  return best;
}

interface Groups {
  readonly here: readonly string[];
  readonly place: readonly string[];
  readonly rest: readonly string[];
  readonly placeName: string | null;
}

/** The files with notes, in the panel's order: the focused file, the other files of its place, then the rest, each by path. */
export function groupFiles(paths: readonly string[], focused: string | null, places: readonly string[]): Groups {
  const root = focused === null ? null : placeOf(focused, places);
  const here: string[] = [];
  const place: string[] = [];
  const rest: string[] = [];
  for (const p of paths) {
    if (p === focused) here.push(p);
    else if (root !== null && placeOf(p, places) === root) place.push(p);
    else rest.push(p);
  }
  place.sort((a, b) => a.localeCompare(b)); // scale: one entry per file the reader noted
  rest.sort((a, b) => a.localeCompare(b)); // scale: one entry per file the reader noted
  return { here, place, rest, placeName: root === null ? null : basename(root) };
}

const matches = (q: string, ...words: string[]): boolean => q === '' || words.some((w) => w.toLowerCase().includes(q));

/** Opens a note's file at its lines: in place when it is the focused file, beside otherwise or when asked. */
async function goTo(ctx: Ctx, path: string, line: number, e?: RowEvent, address?: string): Promise<void> {
  const beside = e?.beside === true || ctx.doc()?.path !== path;
  if (address === undefined) return ctx.open(path, { line, beside });
  // A note by address stands on a part, not on a line: the file opens, then the cursor goes to the part once it is drawn.
  await ctx.open(path, { beside });
  const { partsSeek } = await import('../../parts/cursor.ts');
  for (let i = 0; i < 30 && !partsSeek(address); i++) await new Promise((r) => requestAnimationFrame(r));
}

/** A note by address as a tray piece: the part's address as written, with no lines of the text to quote. */
export function pieceOfAddress(path: string, address: string): Piece {
  return partPiece(path, '', address);
}

/** The part a note is on, as a tray piece: its whole lines when its file is the one shown, else its first line. */
export function pieceOfNote(ctx: Ctx, path: string, n: Note): Piece {
  if (n.address !== undefined) return pieceOfAddress(path, n.address);
  const bytes = ctx.doc()?.path === path ? ctx.doc()!.store.snapshot().buffer.bytes : null;
  if (bytes) {
    const start = byteOfLine(bytes, n.l0 + 1);
    if (start !== null) return pieceOf(path, bytes, start, byteOfLine(bytes, n.l1 + 1) ?? bytes.length);
  }
  return { path, first: n.l0 + 1, last: n.l0 + 1, text: n.key, note: '' };
}

function edit(ctx: Ctx, editing: Editing, text: string): void {
  ctx.st.editing = editing;
  ctx.st.draft = text;
  ctx.st.focusEdit = true;
  ctx.redraw();
}

function keepEdit(ctx: Ctx, text: string): void {
  const e = ctx.st.editing;
  ctx.st.editing = null;
  if (e?.kind === 'piece') {
    const at = refindPiece(trayPieces(), e.piece, e.i);
    if (at < 0) ctx.say('That piece has left the tray, so its note was not kept');
    else notePiece(at, text.trim());
  } else if (e?.kind === 'note') {
    const list = notesFor(e.path);
    const held = refindNote(list, e.note, e.prev);
    const kept = text.trim();
    if (held === undefined) ctx.say('That note is gone, so the change was not kept');
    else {
      // A note emptied is taken off, as the margin's is.
      setNotes(e.path, kept === '' ? list.filter((n) => n !== held) : list.map((n) => (n === held ? { ...n, text: kept } : n)));
      ctx.say(kept === '' ? 'Removed the note' : 'Kept the note');
    }
  }
  ctx.redraw();
}

function noteRows(ctx: Ctx, body: HTMLElement, path: string, q: string): number {
  const list = notesFor(path).filter((n) => matches(q, n.text, n.key, path));
  if (list.length === 0) return 0;
  const shown = ctx.doc()?.path === path;
  body.append(
    gh('', nameOf(path), isUntitled(path) ? 'not saved yet' : dirname(path), list.length, {
      k: `f|${path}`,
      go: shown ? 'go to the first' : 'open beside',
      run: (e) => void goTo(ctx, path, (list[0]?.l0 ?? 0) + 1, e, list[0]?.address),
    }),
  );
  for (const n of list) {
    const go = (e?: RowEvent): void => void goTo(ctx, path, n.l0 + 1, e, n.address);
    body.append(
      row({
        k: noteKey(path, n),
        d: 1,
        nm: n.text.split(/\r\n|\r|\n/, 1)[0] ?? '',
        as: linesOf(n),
        title: n.text,
        what: `the note at ${nameOf(path)}:${linesOf(n)}`,
        go: shown ? 'go to it' : 'open beside',
        run: go,
        enter: () => go(),
        verbs: () => [
          ['e', 'edit', () => edit(ctx, { kind: 'note', path, note: n, prev: notesFor(path) }, n.text)],
          ['d', 'remove', () => {
            setNotes(path, notesFor(path).filter((x) => x !== n));
            ctx.say(`Removed the note at ${nameOf(path)}:${linesOf(n)}`);
          }],
          ['y', 'collect', () => {
            const piece = pieceOfNote(ctx, path, n);
            const count = collect(piece);
            ctx.say(`Collected ${pieceRef(piece)} · ${count} in the tray`);
          }],
        ],
      }),
    );
  }
  return list.length;
}

function trayRows(ctx: Ctx, body: HTMLElement, q: string): number {
  const pieces = trayPieces();
  let shown = 0;
  pieces.forEach((p, i) => {
    if (!matches(q, p.text, p.note, p.path)) return;
    shown++;
    const go = (e?: RowEvent): void => void goTo(ctx, p.path, p.first, e, p.address);
    body.append(
      row({
        k: `t|${i}`,
        nm: p.note || (p.text.split(/\r\n|\r|\n/, 1)[0] ?? ''),
        small: p.note ? p.text.split(/\r\n|\r|\n/, 1)[0] : undefined,
        as: `${nameOf(p.path)}${p.address ?? `:${p.first}${p.last > p.first ? `–${p.last}` : ''}`}`,
        title: pieceRef(p),
        what: `the piece from ${pieceRef(p)}`,
        go: ctx.doc()?.path === p.path ? 'go to it' : 'open beside',
        run: go,
        enter: () => go(),
        verbs: () => [
          ['e', 'note', () => edit(ctx, { kind: 'piece', piece: p, i }, p.note)],
          ['d', 'remove', () => dropPiece(i)],
        ],
      }),
    );
  });
  return shown;
}

function drawTop(ctx: Ctx, top: HTMLElement): void {
  const st = ctx.st;
  top.append(
    fld({
      name: 'filter',
      placeholder: 'Filter notes and pieces',
      value: st.q,
      oninput(v) {
        st.q = v;
        ctx.redraw();
      },
    }),
  );
  const e = st.editing;
  if (!e) return;
  track(st);
  const what = e.kind === 'note' ? `Note on ${nameOf(e.path)}:${linesOf(e.note)}` : `Note on piece ${e.i + 1}`;
  const field = fld({
    name: 'edit',
    lb: what,
    value: st.draft,
    oninput(v) {
      st.draft = v;
    },
    onenter(v) {
      keepEdit(ctx, v);
    },
  });
  const input = field.querySelector('input');
  input?.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || composing(ev)) return;
    // Escape leaves the note as it was.
    ev.preventDefault();
    ev.stopPropagation();
    st.editing = null;
    ctx.redraw();
  });
  top.append(field, hint('Enter keeps it, Escape leaves it as it was; emptied, the note is removed.'));
  if (st.focusEdit && input) {
    st.focusEdit = false;
    queueMicrotask(() => input.focus());
  }
}

const panel: KitPanelDef<NotesState> = {
  id: 'notes',
  kit: true,
  field: true,
  rest: 'Tab comes here. O goes to a note, E edits it, D removes it, Y collects its part, / filters.',
  init: () => ({ q: '', editing: null, draft: '', focusEdit: false }),
  subject(ctx) {
    let n = 0;
    for (const list of allNotes().values()) n += list.length;
    return n === 0 ? '' : plural(n, 'note', 'notes');
  },
  take(ctx, arg) {
    if (typeof arg === 'string') ctx.st.q = arg;
  },
  badge(ctx): RailBadge | null {
    follow(ctx);
    const path = ctx.doc()?.path;
    const n = path === undefined || !proposalOn('notes') ? 0 : notesFor(path).length;
    return n === 0 ? null : { text: String(n), tone: 'faint', say: `${n} in this file` };
  },
  render(ctx, body, top) {
    follow(ctx);
    if (!proposalOn('notes')) {
      body.append(empty('Notes is switched off. Kits turns it on: s on its row.'));
      return;
    }
    drawTop(ctx, top);
    const q = ctx.st.q.trim().toLowerCase();
    const groups = groupFiles([...allNotes().keys()], ctx.doc()?.path ?? null, ctx.places());
    let notes = 0;
    if (groups.here.length > 0) {
      body.append(sec('This file'));
      for (const p of groups.here) notes += noteRows(ctx, body, p, q);
    }
    if (groups.place.length > 0) {
      body.append(sec(groups.placeName ? `In ${groups.placeName}` : 'This place'));
      for (const p of groups.place) notes += noteRows(ctx, body, p, q);
    }
    if (groups.rest.length > 0) {
      body.append(sec(groups.here.length + groups.place.length > 0 ? 'Elsewhere' : 'Your notes'));
      for (const p of groups.rest) notes += noteRows(ctx, body, p, q);
    }
    // Section heads with nothing under them (all filtered out) go.
    for (const s of [...body.querySelectorAll(':scope > .marxy-l-sec')]) if (!s.nextElementSibling || s.nextElementSibling.classList.contains('marxy-l-sec')) s.remove(); // scale: at most four heads
    if (notes === 0) body.append(empty(q ? 'No note matches.' : 'No notes yet. Press n on any part of a file to write one beside it.'));
    body.append(sec('Tray', 'kept until Marxy closes'));
    if (trayRows(ctx, body, q) === 0) body.append(empty(q ? 'No piece matches.' : 'Nothing collected. Press y on any part of a file, or on a note here.'));
  },
};

export default panel;
