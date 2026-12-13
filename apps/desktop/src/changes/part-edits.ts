// The change verbs on the cursor's part as pure splices: `d` removes the part, `Alt+↑`/`Alt+↓`
// trade it with the sibling before or after. Each is one range and its replacement bytes, so it lands as one `apply` and
// one undo step. A block's bytes end before its line ending, so a trade moves only the two parts' own bytes and the gap
// between them stays where it was: the trade and its inverse give back the file byte for byte, CRLF and all. Ordered list
// items keep their numbers in place, so a list never starts at a different number, and an item that lands on a number of
// another width takes its continuation lines with it (`9.` and `10.`). When an edit would join neighbours into one block,
// a blank line is kept between them instead.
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
export const FOOTNOTE_REFUSAL = 'Not changed · the footnote is still cited · remove the definition itself, or its references first';
export const CELL_REFUSAL = 'Not changed · a table cell cannot be moved or removed on its own';

/**
 * One block's kind, as the page tells it apart: its type, a heading's level, a task's state, a list's order, a row's header.
 * A list's tightness and start number and all inline content are left out on purpose: loosening a list by taking its first
 * item out is an allowed edit, not a change of what the blocks are.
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
    // The definition would go and leave its `[^1]` references as plain text: say so rather than do it.
    if (at.holder.type === 'footnoteDefinition') return { refused: FOOTNOTE_REFUSAL };
    first = last = at.holder;
    at = locate(doc, first);
  }
  if (!at) return null;
  const s = removeRaw(bytes, at.kids, first, last, false);
  if (!s) return null;
  if (keepsShape(doc, bytes, s, at, first, last, 'remove')) return s;
  // Neighbours that would join: keep a blank line between them.
  const parted = removeRaw(bytes, at.kids, first, last, true);
  return parted && keepsShape(doc, bytes, parted, at, first, last, 'remove') ? parted : { refused: SHAPE_REFUSAL };
}

/**
 * `gap` (the bytes between two sibling blocks) with a blank line in it: a line ending, then the holder's line prefix
 * with its trailing blanks cut (`>` in a quote), so the blank line stays inside the holder. A gap that already holds one is as it was.
 */
function blankGap(gap: Uint8Array): Uint8Array {
  let nl = -1;
  for (let k = 0; k < gap.length; k++) {
    if (gap[k] !== 0x0a) continue;
    if (nl >= 0) return gap;
    nl = k;
  }
  if (nl < 0) return gap;
  const eol = nl > 0 && gap[nl - 1] === 0x0d ? [0x0d, 0x0a] : [0x0a];
  const prefix = gap.subarray(nl + 1);
  let cut = prefix.length;
  while (cut > 0 && (prefix[cut - 1] === 0x20 || prefix[cut - 1] === 0x09)) cut--;
  return Uint8Array.from([...gap.subarray(0, nl + 1), ...prefix.subarray(0, cut), ...eol, ...prefix]);
}

function removeRaw(bytes: Uint8Array, kids: readonly Block[], first: Block, last: Block, parted: boolean): Splice | null {
  const n = around(kids, first, last);
  if (!n) return null;
  // The first item of an ordered list sets its start number: the next item takes over that number, not its own.
  const keep = !n.before && n.after ? markerDigits(bytes, first) : 0;
  const next = keep ? markerDigits(bytes, n.after!) : 0;
  if (keep && next) return { range: { start: first.src.start + keep, end: n.after!.src.start + next }, replacement: new Uint8Array(0), landed: first.src.start };
  // Parted: the gap before the run and the one after it become one blank-line gap.
  if (parted && n.before && n.after) {
    const range = { start: n.before.src.end, end: n.after.src.start };
    return { range, replacement: blankGap(bytes.subarray(n.before.src.end, first.src.start)), landed: range.start };
  }
  const range = n.after ? { start: first.src.start, end: n.after.src.start } : n.before ? { start: n.before.src.end, end: last.src.end } : { start: first.src.start, end: last.src.end };
  return { range, replacement: new Uint8Array(0), landed: range.start };
}

/** Removes the bytes of a section (`sectionRange`), as far as the next heading that ends it. */
export function removeRange(range: Source): Splice {
  return { range: { start: range.start, end: range.end }, replacement: new Uint8Array(0), landed: range.start };
}

/** The bytes of the item `b` with its number replaced by `digits` and its continuation lines moved to the new marker width. */
function renumbered(bytes: Uint8Array, b: Block, digits: Uint8Array): Uint8Array {
  const old = markerDigits(bytes, b);
  const delta = digits.length - old;
  const body = bytes.subarray(b.src.start + old, b.src.end);
  const out: number[] = [...digits];
  let lineStart = true;
  let first = true;
  for (let k = 0; k < body.length; k++) {
    const c = body[k]!;
    if (lineStart && !first && delta !== 0 && c !== 0x0a && c !== 0x0d) {
      // A continuation line: its indent follows the marker. Blank lines stay as they are.
      let m = k;
      while (m < body.length && body[m] === 0x20) m++;
      const blank = m >= body.length || body[m] === 0x0a || body[m] === 0x0d;
      if (!blank && delta > 0) for (let x = 0; x < delta; x++) out.push(0x20);
      if (!blank && delta < 0) k += Math.min(-delta, m - k);
      if (k >= body.length) break;
    }
    if (k < body.length) out.push(body[k]!);
    lineStart = body[k] === 0x0a;
    if (lineStart) first = false;
  }
  return Uint8Array.from(out);
}

/** Moves the run `first`..`last` past the sibling before it (`-1`) or after it (`1`). Null at the edge. */
export function movePart(doc: Document, bytes: Uint8Array, first: Block, last: Block, dir: -1 | 1): Splice | Refusal | null {
  if (first.type === 'tableCell') return { refused: CELL_REFUSAL };
  const at = locate(doc, first);
  if (!at) return null;
  const s = moveRaw(bytes, at.kids, first, last, dir, false);
  if (!s) return null;
  if (keepsShape(doc, bytes, s, at, first, last, dir)) return s;
  // Neighbours that would join: keep a blank line between them.
  const parted = moveRaw(bytes, at.kids, first, last, dir, true);
  return parted && keepsShape(doc, bytes, parted, at, first, last, dir) ? parted : { refused: SHAPE_REFUSAL };
}

/**
 * Trades the run with its neighbour, each as its own bytes and the gap between them kept. Ordered items keep their numbers
 * where they are, every one of them, and take their continuation lines to a marker of another width. `parted` also puts a
 * blank line in the gaps on either side and between.
 */
function moveRaw(bytes: Uint8Array, kids: readonly Block[], first: Block, last: Block, dir: -1 | 1, parted: boolean): Splice | null {
  const n = around(kids, first, last);
  if (!n) return null;
  const i = kids.indexOf(first);
  const j = kids.indexOf(last);
  if (!(dir === 1 ? n.after : n.before)) return null;
  // `a` is the unit that comes first in the file, `b` the one after it.
  const aFrom = dir === 1 ? i : i - 1;
  const aTo = dir === 1 ? j : i - 1;
  const bFrom = dir === 1 ? j + 1 : i;
  const bTo = dir === 1 ? j + 1 : j;
  const a = kids.slice(aFrom, aTo + 1);
  const b = kids.slice(bFrom, bTo + 1);
  const before = kids[aFrom - 1] ?? null;
  const next = kids[bTo + 1] ?? null;
  const gapOf = (x: number, y: number): Uint8Array => {
    const g = bytes.subarray(x, y);
    return parted ? blankGap(g) : g;
  };
  const old = [...a, ...b];
  const digits = old.map((x) => markerDigits(bytes, x));
  const numbered = digits.every((d) => d > 0);
  // The new order's k-th place takes the number the old k-th place had.
  const unit = (blocks: readonly Block[], slot: number): Uint8Array => {
    const out: number[] = [];
    blocks.forEach((x, k) => {
      const piece = numbered ? renumbered(bytes, x, bytes.subarray(old[slot + k]!.src.start, old[slot + k]!.src.start + digits[slot + k]!)) : bytes.subarray(x.src.start, x.src.end);
      for (const c of piece) out.push(c);
      const y = blocks[k + 1];
      if (y) for (const c of bytes.subarray(x.src.end, y.src.start)) out.push(c);
    });
    return Uint8Array.from(out);
  };
  const lead = parted && before ? gapOf(before.src.end, a[0]!.src.start) : new Uint8Array(0);
  const mid = gapOf(a.at(-1)!.src.end, b[0]!.src.start);
  const tail = parted && next ? gapOf(b.at(-1)!.src.end, next.src.start) : new Uint8Array(0);
  const start = parted && before ? before.src.end : a[0]!.src.start;
  const end = parted && next ? next.src.start : b.at(-1)!.src.end;
  const front = unit(b, 0);
  const back = unit(a, b.length);
  const out = new Uint8Array(lead.length + front.length + mid.length + back.length + tail.length);
  out.set(lead, 0);
  out.set(front, lead.length);
  out.set(mid, lead.length + front.length);
  out.set(back, lead.length + front.length + mid.length);
  out.set(tail, lead.length + front.length + mid.length + back.length);
  // The run moves down: it now starts after the neighbour and the gap. Moving up, it starts first.
  const landed = start + lead.length + (dir === 1 ? front.length + mid.length : 0);
  return { range: { start, end }, replacement: out, landed };
}
