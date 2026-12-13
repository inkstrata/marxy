// A part's own bytes, for what `c` copies and `C` quotes: never a cut of the file. A record or a row ends before its line
// end (the CR of a CRLF file is not its text); a block of a transcript that spans records is those records whole.
// Pure, over the buffer's bytes.

import { pushAll } from '@marxy/core/src/util/spread.ts';

export interface ByteRange {
  readonly start: number;
  readonly end: number;
}

const LF = 0x0a;
const CR = 0x0d;

/** `r` without the line end (LF, CRLF or a lone CR) that closes it. */
export function withoutLineEnd(bytes: Uint8Array, r: ByteRange): ByteRange {
  let end = r.end;
  while (end > r.start && (bytes[end - 1] === LF || bytes[end - 1] === CR)) end--;
  return end === r.end ? r : { start: r.start, end };
}

/**
 * The records `r` touches, whole: from the start of the line it begins on to the end of the line it ends on, line end
 * left out. A range inside one record is the record's own to say (a string of it), so it is left as it is.
 */
export function wholeRecords(bytes: Uint8Array, r: ByteRange): ByteRange {
  const last = withoutLineEnd(bytes, r);
  let crosses = false;
  for (let k = last.start; k < last.end; k++) {
    if (bytes[k] === LF) {
      crosses = true;
      break;
    }
  }
  if (!crosses) return last;
  let start = last.start;
  while (start > 0 && bytes[start - 1] !== LF) start--;
  let end = last.end;
  while (end < bytes.length && bytes[end] !== LF) end++;
  return withoutLineEnd(bytes, { start, end });
}

const QUOTE = 0x22;
const BACKSLASH = 0x5c;

/** The end of the JSON value that starts at `at` (whitespace already passed): strings skipped whole, brackets by depth. */
function valueEnd(bytes: Uint8Array, at: number): number {
  let i = at;
  const first = bytes[i];
  if (first === QUOTE) {
    i++;
    while (i < bytes.length && bytes[i] !== QUOTE) i += bytes[i] === BACKSLASH ? 2 : 1;
    return Math.min(i + 1, bytes.length);
  }
  if (first === 0x7b || first === 0x5b) {
    let depth = 0;
    while (i < bytes.length) {
      const c = bytes[i]!;
      if (c === QUOTE) {
        i = valueEnd(bytes, i);
        continue;
      }
      if (c === 0x7b || c === 0x5b) depth++;
      else if ((c === 0x7d || c === 0x5d) && --depth === 0) return i + 1;
      i++;
    }
    return i;
  }
  while (i < bytes.length && !(bytes[i] === 0x2c || bytes[i] === 0x5d || bytes[i] === 0x7d || bytes[i]! <= 0x20)) i++;
  return i;
}

const skipSpace = (bytes: Uint8Array, at: number): number => {
  let i = at;
  while (i < bytes.length && bytes[i]! <= 0x20) i++;
  return i;
};

/** The members of the object at `at`: each key with where its value starts and ends. */
function members(bytes: Uint8Array, at: number): { key: string; start: number; end: number }[] {
  const out: { key: string; start: number; end: number }[] = [];
  let i = skipSpace(bytes, at);
  if (bytes[i] !== 0x7b) return out;
  i = skipSpace(bytes, i + 1);
  while (i < bytes.length && bytes[i] === QUOTE) {
    const keyEnd = valueEnd(bytes, i);
    const key = new TextDecoder().decode(bytes.subarray(i + 1, keyEnd - 1));
    i = skipSpace(bytes, keyEnd);
    i = skipSpace(bytes, i + 1); // the colon
    const end = valueEnd(bytes, i);
    out.push({ key, start: i, end });
    i = skipSpace(bytes, end);
    if (bytes[i] !== 0x2c) break;
    i = skipSpace(bytes, i + 1);
  }
  return out;
}

/** The elements of the array at `at`: where each starts and ends. */
function elements(bytes: Uint8Array, at: number): ByteRange[] {
  const out: ByteRange[] = [];
  let i = skipSpace(bytes, at);
  if (bytes[i] !== 0x5b) return out;
  i = skipSpace(bytes, i + 1);
  while (i < bytes.length && bytes[i] !== 0x5d) {
    const end = valueEnd(bytes, i);
    out.push({ start: i, end });
    i = skipSpace(bytes, end);
    if (bytes[i] !== 0x2c) break;
    i = skipSpace(bytes, i + 1);
  }
  return out;
}

const cellsOf = new WeakMap<Uint8Array, readonly ByteRange[]>();

/**
 * Each cell object of a notebook, in the order its page numbers them: nbformat 4's `cells`, or nbformat 3's worksheets'
 * `cells` one after another. Each is the bytes of the cell's own object, whatever of it the page drew.
 */
export function notebookCells(bytes: Uint8Array): readonly ByteRange[] {
  const kept = cellsOf.get(bytes);
  if (kept) return kept;
  const out: ByteRange[] = [];
  const root = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  for (const m of members(bytes, root)) {
    if (m.key === 'cells') pushAll(out, elements(bytes, m.start));
    else if (m.key === 'worksheets') {
      for (const sheet of elements(bytes, m.start)) for (const w of members(bytes, sheet.start)) if (w.key === 'cells') pushAll(out, elements(bytes, w.start));
    }
  }
  cellsOf.set(bytes, out);
  return out;
}
