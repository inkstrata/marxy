// Where bytes of a file are after it was edited, told only where it is certain: a place that is guessed sends the reader wrong.
import { latin1Text } from '../buffer/latin1.ts';
import { diffLinesDetailed, type LineUpOptions } from './lines.ts';

const LF = 10;
const MAX_LINES = 200_000;
const MAX_MS = 400;

/** What `a` and `b` share at their start and at their end, the two never over each other. */
function shared(a: Uint8Array, b: Uint8Array): { readonly start: number; readonly end: number } {
  const limit = Math.min(a.length, b.length);
  let start = 0;
  while (start < limit && a[start] === b[start]) start++;
  let end = 0;
  while (end < limit - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return { start, end };
}

/**
 * Where `before[start, end)`, a piece of one line, begins in `after`: null when an edit went through it, or when the two
 * are too far apart to be lined up. Lines that both sides have are paired first; in a run of lines that was changed, only
 * what stands before all of the change or after all of it is known.
 */
export function carriedThrough(before: Uint8Array, after: Uint8Array, start: number, end: number, opts: LineUpOptions = {}): number | null {
  const by = after.length - before.length;
  const ends = shared(before, after);
  if (end <= ends.start) return start;
  if (start >= before.length - ends.end) return start + by;
  let head = ends.start;
  while (head > 0 && before[head - 1] !== LF) head--;
  let tail = ends.end;
  while (tail > 0 && !(before[before.length - tail - 1] === LF && after[after.length - tail - 1] === LF)) tail--;
  // A character for a byte, so the lines' lengths are bytes whatever the file holds. A last line with no ending is given one,
  // to be the same line as one with it.
  const lines = (of: Uint8Array): string => {
    const text = latin1Text(of, head, of.length - tail);
    return text === '' || text.endsWith('\n') ? text : `${text}\n`;
  };
  const diff = diffLinesDetailed(lines(before), lines(after), 'lf', { maxLines: MAX_LINES, maxMs: MAX_MS, ...opts });
  if (!diff) return null;
  let a = head;
  let b = head;
  let changedA = head;
  let changedB = head;
  /** The answer when the place is in the changed run that ends at `a` and `b`. */
  const inChanged = (): number | null => {
    const was = before.subarray(changedA, a);
    const now = after.subarray(changedB, b);
    const same = shared(was, now);
    if (end <= changedA + same.start) return changedB + start - changedA;
    const last = changedA + was.length;
    return start >= last - same.end ? changedB + now.length - (last - start) : null;
  };
  for (const op of diff.ops) {
    let wide = 0;
    for (let i = op.aStart; i < op.aEnd; i++) wide += diff.aLines[i]!.length;
    if (op.kind === 'equal') {
      if (start < a) return inChanged();
      if (start < a + wide) return b + start - a;
      a += wide;
      b += wide;
      changedA = a;
      changedB = b;
      continue;
    }
    a += wide;
    for (let i = op.bStart; i < op.bEnd; i++) b += diff.bLines[i]!.length;
  }
  return inChanged();
}
