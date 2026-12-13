// The change verbs on the cursor's part as pure splices: `d` removes the part, `Alt+↑`/`Alt+↓`
// trade it with the sibling before or after. Each is one range and its replacement bytes, so it lands as one `apply` and
// one undo step. A block's bytes end before its line ending, so a trade moves only the two parts' own bytes and the gap
// between them stays where it was: the trade and its inverse give back the file byte for byte, CRLF and all. Ordered list
// items keep their numbers in place, so a list never starts at a different number.
import { lastReparse, reparseMarkdown, type Block, type Document, type Source } from '@marxy/core';
import { isBlock } from '../selection/selection.ts';

export interface Splice {
  readonly range: { readonly start: number; readonly end: number };
  readonly replacement: Uint8Array;
  /** Where the moved part begins once the splice is made (a removal: where the part was). */
  readonly landed: number;
}

/** The outermost block whose bytes are exactly `start`..`start + length`: the part a splice landed, not the list it opens. */
export function blockSpanning(doc: Document, start: number, length: number): Block | null {
  const walk = (children: readonly Block[]): Block | null => {
    for (const c of children) {
      if (!c.src || c.src.start > start) continue;
      if (c.src.start === start && c.src.end - c.src.start === length) return c;
      if (c.src.end >= start) {
        const inner = walk((c.children ?? []) as Block[]);
        if (inner) return inner;
      }
    }
    return null;
  };
  return walk(doc.children as Block[]);
}

/** A refusal: the edit would change what the page's blocks are, so nothing is written. */
export interface Refusal {
  readonly refused: string;
}

export const SHAPE_REFUSAL = 'Not changed · the file is unchanged · this would change what the neighbouring parts are (joined, split or unmade)';
export const CELL_REFUSAL = 'Not changed · a table cell cannot be moved or removed on its own';

/**
 * One block's kind, as the page tells it apart: its type, a heading's level, a task's state, a list's order, a row's header.
 * A list's tightness and start number and all inline content are left out on purpose: loosening a list by taking its first
 * item out, or taking the lone paragraph of a footnote (which leaves its `[^1]` reference as plain text), are
 * allowed edits, not a change of what the blocks are.
 */
function kindOf(b: Block): string {
  const x = b as unknown as { level?: number; task?: string; ordered?: boolean; header?: boolean };
  return `${b.type}${x.level ?? ''}${x.task ?? ''}${x.ordered ? 'o' : ''}${x.header ? 'h' : ''}`;
}

type Parent = Document | Block;

function blocksOf(n: Parent): Block[] {
  const all = (n.children ?? []) as Block[];
  const out: Block[] = [];
  for (let x = 0; x < all.length; x++) if (isBlock(all[x]!)) out.push(all[x]!);
  return out;
}

/** A block's holder, the holder's blocks, and the index of each ancestor on the way down from the document. */
interface Located {
  readonly holder: Parent;
  readonly kids: Block[];
  readonly path: number[];
}

function locate(doc: Document, target: Block): Located | null {
  const path: number[] = [];
  let node: Parent = doc;
  for (;;) {
    const kids = blocksOf(node);
    if (kids.includes(target)) return { holder: node, kids, path };
    const at = target.src.start;
    const k = kids.findIndex((c) => c.src && c.src.start <= at && at < c.src.end);
    if (k < 0) return null;
    path.push(k);
    node = kids[k]!;
  }
}

/** A block and everything under it, as nested kinds. */
function shapeOf(b: Block): string {
  return `(${kindOf(b)}${blocksOf(b).map(shapeOf).join(',')})`;
}

/** Every block under `node` as nested kinds, with the run `edit` names moved or taken from the blocks of `holder`. */
function wholeShape(node: Parent, holder: Parent, edit: { i: number; j: number; how: 'remove' | -1 | 1 } | null): string {
  let kids = blocksOf(node).map((c) => `(${kindOf(c)}${wholeShape(c, holder, edit)})`);
  if (edit && node === holder) {
    const { i, j, how } = edit;
    const run = kids.slice(i, j + 1);
    if (how === 'remove') kids = [...kids.slice(0, i), ...kids.slice(j + 1)];
    else if (how === 1) kids = [...kids.slice(0, i), kids[j + 1]!, ...run, ...kids.slice(j + 2)];
    else kids = [...kids.slice(0, i - 1), ...run, kids[i - 1]!, ...kids.slice(j + 1)];
  }
  return kids.join(',');
}

/** A block's kind and how many blocks it holds: the cheap read of a neighbour the edit should not touch. */
const shallowOf = (b: Block): string => `(${kindOf(b)}:${blocksOf(b).length})`;

/**
 * Whether the spliced bytes parse to the blocks that were there, less the run (`remove`) or with it past its neighbour
 * (`move`): the types and the nesting, so a quote that swallows a paragraph, a list pulled out of its item, a front matter
 * that stops being one or a table that becomes text all fail. The reparse leaves everything outside the spliced range as
 * it was, so only the holder's run, the sibling it passes and one block either side are compared, and the kinds of the
 * ancestors above: the work follows the edit, not the file. When the reparse had to parse the whole file that no longer
 * holds, and the whole tree is compared.
 */
function keepsShape(doc: Document, bytes: Uint8Array, s: Splice, at: Located, first: Block, last: Block, how: 'remove' | -1 | 1): boolean {
  const i = at.kids.indexOf(first);
  const j = at.kids.indexOf(last);
  const out = new Uint8Array(bytes.length - (s.range.end - s.range.start) + s.replacement.length);
  out.set(bytes.subarray(0, s.range.start), 0);
  out.set(s.replacement, s.range.start);
  out.set(bytes.subarray(s.range.end), s.range.start + s.replacement.length);
  const made = reparseMarkdown(doc, bytes, out, { file: doc.path });
  // A reparse that parsed the whole file (a `---` first line read as unclosed front matter, say) can change blocks anywhere: read them all.
  if (lastReparse().kind === 'whole') return wholeShape(made, made, null) === wholeShape(doc, at.holder, { i, j, how });
  // The ancestors on the path keep their kind and their number of blocks (a task that stops being one, a quote split in
  // two): the reparse leaves the blocks outside the spliced range alone, so these, the holder's count and the window
  // below are all the edit can have changed. The counts catch neighbours that join when another block follows them.
  let oldNode: Parent = doc;
  let newNode: Parent = made;
  for (const k of at.path) {
    const was = blocksOf(oldNode);
    const now = blocksOf(newNode);
    if (was.length !== now.length || !was[k] || !now[k] || kindOf(was[k]!) !== kindOf(now[k]!)) return false;
    oldNode = was[k]!;
    newNode = now[k]!;
  }
  const n = blocksOf(newNode);
  if (n.length !== at.kids.length - (how === 'remove' ? j - i + 1 : 0)) return false;
  // The blocks the edit moves or takes are read in full, one on either side by kind and size.
  const lo = how === -1 ? i - 1 : i;
  const hi = how === 1 ? j + 1 : j;
  const from = Math.max(0, lo - 1);
  const to = Math.min(at.kids.length - 1, hi + 1);
  const entry = (b: Block, x: number): { s: string; full: boolean } => (x >= lo && x <= hi ? { s: shapeOf(b), full: true } : { s: shallowOf(b), full: false });
  const old = at.kids.slice(from, to + 1).map((b, x) => entry(b, from + x));
  const run = old.slice(i - from, j - from + 1);
  const expected =
    how === 'remove'
      ? [...old.slice(0, i - from), ...old.slice(j - from + 1)]
      : how === 1
        ? [...old.slice(0, i - from), old[j - from + 1]!, ...run, ...old.slice(j - from + 2)]
        : [...old.slice(0, i - 1 - from), ...run, old[i - 1 - from]!, ...old.slice(j - from + 1)];
  if (expected.length > 0 && !n[from + expected.length - 1]) return false;
  return expected.every((e, x) => (e.full ? shapeOf(n[from + x]!) : shallowOf(n[from + x]!)) === e.s);
}

/** The siblings `kids` around the run `first`..`last`. Null when they are not siblings. */
function around(kids: readonly Block[], first: Block, last: Block): { readonly before: Block | null; readonly after: Block | null } | null {
  const i = kids.indexOf(first);
  const j = kids.indexOf(last);
  if (i < 0 || j < i) return null;
  return { before: kids[i - 1] ?? null, after: kids[j + 1] ?? null };
}

/** How many digits the ordered list item `b` opens its marker with (`12.`, `3)`); 0 for any other block. */
function markerDigits(bytes: Uint8Array, b: Block): number {
  if (b.type !== 'listItem') return 0;
  let i = b.src.start;
  while (i < bytes.length && i - b.src.start < 9 && bytes[i]! >= 0x30 && bytes[i]! <= 0x39) i++;
  return i > b.src.start && (bytes[i] === 0x2e || bytes[i] === 0x29) ? i - b.src.start : 0;
}

/**
 * Removes the run `first`..`last` with the gap that parted it from the next sibling (or, for the last, from the one
 * before), so no blank line is left doubled. Alone in its holder, only its own bytes go.
 */
export function removePart(doc: Document, bytes: Uint8Array, first: Block, last: Block): Splice | Refusal | null {
  if (first.type === 'tableCell') return { refused: CELL_REFUSAL };
  let at = locate(doc, first);
  // Alone in a quote, item or footnote, the part takes its holder with it: the holder is not left empty.
  while (at && at.kids.length === 1 && at.holder !== doc && isBlock(at.holder) && at.holder.type !== 'tableRow' && at.holder.type !== 'table') {
    first = last = at.holder;
    at = locate(doc, first);
  }
  if (!at) return null;
  const s = removeRaw(bytes, at.kids, first, last);
  if (!s) return null;
  return keepsShape(doc, bytes, s, at, first, last, 'remove') ? s : { refused: SHAPE_REFUSAL };
}

function removeRaw(bytes: Uint8Array, kids: readonly Block[], first: Block, last: Block): Splice | null {
  const n = around(kids, first, last);
  if (!n) return null;
  // The first item of an ordered list sets its start number: the next item takes over that number, not its own.
  const keep = !n.before && n.after ? markerDigits(bytes, first) : 0;
  const next = keep ? markerDigits(bytes, n.after!) : 0;
  if (keep && next) return { range: { start: first.src.start + keep, end: n.after!.src.start + next }, replacement: new Uint8Array(0), landed: first.src.start };
  const range = n.after ? { start: first.src.start, end: n.after.src.start } : n.before ? { start: n.before.src.end, end: last.src.end } : { start: first.src.start, end: last.src.end };
  return { range, replacement: new Uint8Array(0), landed: range.start };
}

/** Removes the bytes of a section (`sectionRange`), as far as the next heading that ends it. */
export function removeRange(range: Source): Splice {
  return { range: { start: range.start, end: range.end }, replacement: new Uint8Array(0), landed: range.start };
}

/**
 * Trades `a` and `b` (a before b), each its own bytes, the gap between them kept. `digits` keeps the first `da` and `db`
 * bytes of each where they are: the numbers of two ordered list items, so the list starts at the number it did.
 */
export function trade(bytes: Uint8Array, a: { start: number; end: number }, b: { start: number; end: number }, moved: 'a' | 'b', digits: readonly [number, number] = [0, 0]): Splice {
  const [da, db] = digits;
  const left = bytes.subarray(a.start + da, a.end);
  const gap = bytes.subarray(a.end, b.start);
  const right = bytes.subarray(b.start + db, b.end);
  const out = new Uint8Array(b.end - a.start);
  out.set(bytes.subarray(a.start, a.start + da), 0);
  out.set(right, da);
  out.set(gap, da + right.length);
  out.set(bytes.subarray(b.start, b.start + db), da + right.length + gap.length);
  out.set(left, da + right.length + gap.length + db);
  // `a` moves down past `b`: it now starts after b's bytes and the gap. `b` moving up starts where `a` did.
  const landed = moved === 'b' ? a.start : a.start + da + right.length + gap.length;
  return { range: { start: a.start, end: b.end }, replacement: out, landed };
}

/** Moves the run `first`..`last` past the sibling before it (`-1`) or after it (`1`). Null at the edge. */
export function movePart(doc: Document, bytes: Uint8Array, first: Block, last: Block, dir: -1 | 1): Splice | Refusal | null {
  if (first.type === 'tableCell') return { refused: CELL_REFUSAL };
  const at = locate(doc, first);
  if (!at) return null;
  const s = moveRaw(bytes, at.kids, first, last, dir);
  if (!s) return null;
  return keepsShape(doc, bytes, s, at, first, last, dir) ? s : { refused: SHAPE_REFUSAL };
}

function moveRaw(bytes: Uint8Array, kids: readonly Block[], first: Block, last: Block, dir: -1 | 1): Splice | null {
  const n = around(kids, first, last);
  if (!n) return null;
  const run = { start: first.src.start, end: last.src.end };
  const numbers = (x: Block, y: Block): [number, number] => {
    const dx = markerDigits(bytes, x);
    const dy = markerDigits(bytes, y);
    return dx && dy ? [dx, dy] : [0, 0];
  };
  if (dir === 1) return n.after ? trade(bytes, run, n.after.src, 'a', numbers(first, n.after)) : null;
  return n.before ? trade(bytes, n.before.src, run, 'b', numbers(n.before, first)) : null;
}
