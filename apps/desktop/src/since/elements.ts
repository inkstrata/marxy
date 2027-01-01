// The elements on the page that stand for a stretch of the file, for a bar beside each: found by halving down the page's
// own byte ranges, so a place in a long page costs a few dozen attribute reads and never a walk of it.
import { rangeAttr } from '../depths/dress.ts';
import type { Range } from '../depths/depth-maths.ts';
import { pendingBlocks, stillArriving } from '../render/progressive.ts';

const BLOCKS = 'p,h1,h2,h3,h4,h5,h6,ul,ol,li,blockquote,pre,table,thead,tbody,tr,dl,dt,dd,hr,div,figure,section,details,summary,aside,.marxy-tree-leaf,.marxy-tree-branch,.marxy-written-line,.marxy-lines-row';
/** The most elements one place is read as; a longer one ends with its last. */
const MOST = 200;
const NOTES = 'marxy-footnotes';

/** Where `el` starts in the file: its own range, or its first carrier's. Null for one with none (a note in the margin). */
function startOf(el: Element): number | null {
  // The notes are drawn after the page, wherever in the file each is written: they are asked by themselves.
  if (el.classList.contains(NOTES)) return null;
  const own = el.getAttribute('data-marxy-s') ?? el.querySelector('[data-marxy-s]')?.getAttribute('data-marxy-s') ?? null;
  return own === null ? null : Number(own);
}

/** The index of the last child that starts at or before `byte`, or of the first that starts anywhere; -1 when none does. */
function childAt(kids: HTMLCollection, byte: number): number {
  let lo = 0;
  let hi = kids.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    let probe = mid;
    let start = startOf(kids[probe]!);
    while (start === null && probe > lo) start = startOf(kids[--probe]!);
    if (start === null) {
      lo = mid + 1;
      continue;
    }
    if (start <= byte) {
      found = mid;
      lo = mid + 1;
    } else hi = probe - 1;
  }
  while (found > 0 && startOf(kids[found]!) === null) found--;
  return Math.max(found, kids.length > 0 ? 0 : -1);
}

/** Where the last line asked for in a block starts from: places come in the file's order, and each counts on from the one before. */
const counted = new WeakMap<HTMLElement, { readonly bytes: Uint8Array; readonly byte: number; readonly line: number }>();

/** The lines of a code block that hold `range`: its lines carry no ranges, and are counted from the block's first byte. */
function codeLines(code: HTMLElement, range: Range, bytes: Uint8Array): HTMLElement[] {
  const own = rangeAttr(code);
  const lines = code.getElementsByClassName('marxy-line');
  if (!own || lines.length === 0) return [];
  const lineOf = (byte: number, from: number, line: number): number => {
    let n = line;
    // scale: from one place in the block to the next, natively, one hit a line
    for (let i = bytes.indexOf(0x0a, from); i !== -1 && i < byte; i = bytes.indexOf(0x0a, i + 1)) n++;
    return n;
  };
  const start = Math.max(range.start, own.start);
  const was = counted.get(code);
  const on = was && was.bytes === bytes && was.byte >= own.start && was.byte <= start ? was : { byte: own.start, line: 0 };
  const first = lineOf(start, on.byte, on.line);
  counted.set(code, { bytes, byte: start, line: first });
  const last = Math.min(lineOf(Math.min(range.end, own.end) - 1, start, first), first + MOST);
  const out: HTMLElement[] = [];
  for (let i = first; i <= last && i < lines.length; i++) out.push(lines[i] as HTMLElement);
  return out;
}

/**
 * The elements under `root` that hold `range` (an empty one stands before the part that starts there), in the page's order:
 * a block, or the items, rows or lines of one that is changed only in part. Empty when that part of the file is not on the
 * page yet.
 */
export function elementsAt(root: HTMLElement, range: Range, bytes: Uint8Array): HTMLElement[] {
  const wide = range.end > range.start ? range : { start: range.start, end: range.start + 1 };
  const out: HTMLElement[] = [];
  const visit = (el: HTMLElement): void => {
    if (out.length >= MOST) return;
    if (el.localName === 'pre') {
      const code = el.querySelector<HTMLElement>('code');
      const lines = code ? codeLines(code, wide, bytes) : [];
      for (const line of lines.length === 0 ? [el] : lines) out.push(line);
      return;
    }
    const own = el === root ? null : rangeAttr(el);
    if (own && own.start >= wide.start && own.end <= wide.end && el.localName !== 'table') return void out.push(el);
    if (el !== root && (el.localName === 'tr' || el.querySelector(`:scope > :is(${BLOCKS})`) === null)) return void out.push(el);
    // Rows in an order of the reader's own do not run as the file does: each is asked.
    const kids = el.children;
    const sorted = el.closest('[data-marxy-sorted]') !== null;
    const had = out.length;
    for (let i = sorted ? 0 : childAt(kids, wide.start); i >= 0 && i < kids.length && out.length < MOST; i++) {
      const kid = kids[i] as HTMLElement;
      const start = startOf(kid);
      if (start === null) continue;
      if (start >= wide.end) {
        if (sorted) continue;
        break;
      }
      const end = rangeAttr(kid)?.end;
      // A part that ends before the place: the place is in what its holder has after it, or in the next part.
      if (end !== undefined && end <= wide.start) continue;
      if (kid.matches(BLOCKS)) visit(kid);
    }
    if (out.length === had && own && own.start < wide.end && own.end > wide.start) out.push(el);
  };
  visit(root);
  if (out.length === 0) {
    // scale: one look at each note, for a place the page itself does not hold
    for (const note of root.getElementsByClassName(NOTES)[0]?.children ?? []) {
      const own = rangeAttr(note);
      if (own && own.start < wide.end && own.end > wide.start) out.push(note as HTMLElement);
    }
  }
  if (out.length >= MOST && wide.end - wide.start > 1) {
    const last = elementsAt(root, { start: wide.end - 1, end: wide.end }, bytes).at(-1);
    if (last && !out.includes(last)) out.push(last);
  }
  return out;
}

/** Where what was taken out stood: under `part`, the last drawn before it, or else above `part`, the first after it. */
export interface Gone {
  readonly part: HTMLElement;
  readonly under: boolean;
}

/** The most of a line's indent and quote marks read to reach its text. */
const LEAD = 400;

/**
 * Where on the page the lines taken out at `byte` stood (`ChangedPlace.start`, the line that followed them): above the part
 * that line begins, else under the last part drawn before it, in the quote, the item or the note that holds the place.
 * Null when the page draws nothing there.
 */
export function goneAt(root: HTMLElement, byte: number, bytes: Uint8Array): Gone | null {
  // In a quote or an item the line begins before the part on it does: `> `, or the indent.
  let text = byte;
  while (text < byte + LEAD && (bytes[text] === 0x20 || bytes[text] === 0x09 || bytes[text] === 0x3e)) text++;
  const before = (): Gone | null => {
    const part = drawnBefore(root, byte);
    return part && { part, under: true };
  };
  const part = elementsAt(root, { start: text, end: text }, bytes)[0];
  if (part === undefined) return before();
  const own = rangeAttr(part);
  if (own === null) return { part, under: false };
  if (own.start < byte) {
    // Nothing is drawn where the line is (a comment, a definition): what came back is the quote, the item or the note round it.
    const inner = part.localName !== 'table' && part.querySelector(`:scope > :is(${BLOCKS})`) ? drawnBefore(part, byte) : null;
    return inner ? { part: inner, under: true } : { part, under: false };
  }
  if (part.parentElement?.classList.contains(NOTES)) {
    // A note is drawn at the page's foot, wherever it is written, and what stood before it in the file is on the page above.
    // Between two notes with nothing on the page between them it was a note that was taken out.
    const above = before();
    const last = part.previousElementSibling && rangeAttr(part.previousElementSibling);
    if (!last || !above || last.start < (startOf(above.part) ?? 0)) return above;
  }
  return { part, under: false };
}

/**
 * The last part drawn before `byte`, for a place the page draws nothing at (`elementsAt` finds none): text it does not show
 * (a link's definition, a comment) or the file's end. Null when nothing is drawn before it, when that part is not on the
 * screen's page (front matter, a folded section), and while more of the page is still to come and none of it past the place is in: the last part so far
 * need not be the last before it.
 */
function drawnBefore(root: HTMLElement, byte: number): HTMLElement | null {
  let past = pendingBlocks(root) === null && !stillArriving(root);
  let holder: Element = root;
  for (;;) {
    // A big file's lines: only the ones near the screen are here, and each of them is drawn.
    if (holder.hasAttribute('data-marxy-lines')) return null;
    const kids = holder.children;
    const at = childAt(kids, byte - 1);
    const start = at < 0 ? null : startOf(kids[at]!);
    if (start === null || start >= byte) return null;
    // scale: the first child past it with bytes of its own is the next one or the one after
    for (let i = at + 1; i < kids.length && !past; i++) past = startOf(kids[i]!) !== null;
    const last = kids[at] as HTMLElement;
    if (rangeAttr(last)) return past && last.getClientRects().length > 0 ? last : null; // scale: one read, the walk ends here
    // A box round the part that has the bytes (a table's, a code block's), or round every part of the page.
    holder = last;
  }
}

/** The foot of `part`, as `goneAt` gives it: a code block's is its box's, which stands round the code. */
export const footOf = (part: HTMLElement): number => (part.localName === 'code' ? (part.closest('pre') ?? part) : part).getBoundingClientRect().bottom;
