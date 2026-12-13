// The scan over an RTF file's bytes: groups opened and closed, control words and symbols, and text. It finds the tokens
// and hands each to the handlers that know what it means; braces among a `\bin` run's raw bytes are data, not groups.
import { addByte, commitFont, commitStyle, emit, flush } from './rtf-emit.ts';
import type { State } from './rtf-state.ts';
import { hexOf, isDigit, isLetter } from './rtf-tables.ts';
import { controlWord } from './rtf-words.ts';

/** Past the raw bytes of a `\binN` whose backslash is at `at`, or -1 when no `\bin` is there. */
function binAt(st: State, at: number): number {
  if (st.bytes[at + 1] !== 0x62 || st.bytes[at + 2] !== 0x69 || st.bytes[at + 3] !== 0x6e) return -1;
  let k = at + 4;
  const from = k;
  while (k < st.n && k - from < 10 && isDigit(st.bytes[k]!)) k++;
  if (k === from || isLetter(st.bytes[k] ?? 0)) return -1;
  const len = Number(String.fromCharCode(...st.bytes.subarray(from, k)));
  if (st.bytes[k] === 0x20) k++;
  return Math.min(st.n, k + len);
}

/** Skips the group whose `{` is at `from - 1`, to just past its `}`; braces in it are counted, escapes stepped over. */
function skipGroup(st: State, from: number): number {
  let level = 1;
  let i = from;
  while (i < st.n && level > 0) {
    const c = st.bytes[i]!;
    if (c === 0x5c) {
      const bin = binAt(st, i);
      i = bin < 0 ? i + 2 : bin;
    } else {
      if (c === 0x7b) level++;
      else if (c === 0x7d) level--;
      i++;
    }
  }
  return Math.min(i, st.n);
}

/** A `{` at `i`: a group opens, or, past the depth cap, is skipped whole. Returns where the scan goes on. */
function openGroup(st: State, i: number): number {
  flush(st);
  st.skipLeft = 0;
  if (!st.depth.take()) return skipGroup(st, i + 1);
  st.stack.push(st.top);
  st.top = { ...st.top, close: null };
  st.groupStart = i;
  st.groupFresh = true;
  // A style is a group directly inside the style sheet; a style that is not committed by its `;` or its close is dropped.
  if (st.top.dest === 'stylesheet' && st.top.name === 'sheet') {
    st.top.name = 'style';
    st.curStyle = { id: 0, name: '', outline: null, done: false };
  }
  if (st.top.dest === 'pict' || st.top.dest === 'object') st.top.dest = st.top.dest === 'object' ? 'object' : 'skip';
  return i + 1;
}

/** A `}` at `i`: the group closes, and what it was collecting is committed. Returns where the scan goes on. */
function closeGroup(st: State, i: number): number {
  flush(st);
  st.skipLeft = 0;
  st.star = false;
  st.groupFresh = false;
  const done = st.top;
  const outer = st.stack.pop();
  if (!outer) return i + 1;
  st.depth.give();
  if (done.dest === 'fonttbl' && outer.dest === 'fonttbl') commitFont(st);
  if (done.dest === 'stylesheet' && done.name === 'style' && outer.name === 'sheet') commitStyle(st);
  st.top = outer;
  done.close?.(outer);
  // The document's group closed: what follows is not the document.
  if (st.stack.length === 0 && st.started) st.stopped = true;
  return i + 1;
}

/** A control word at `i` (its first letter is at `i + 1`): its name, its number if it has one, and the space that ends it. */
function wordAt(st: State, i: number): number {
  let j = i + 1;
  while (j < st.n && isLetter(st.bytes[j]!)) j++;
  // RTF words are at most 32 letters: a longer one is all read, and names nothing.
  const word = j - i - 1 <= 32 ? String.fromCharCode(...st.bytes.subarray(i + 1, j)) : '';
  let param: number | null = null;
  let k = j;
  const neg = st.bytes[k] === 0x2d && isDigit(st.bytes[k + 1] ?? 0);
  if (neg) k++;
  const digitsFrom = k;
  while (k < st.n && k - digitsFrom < 10 && isDigit(st.bytes[k]!)) k++;
  if (k > digitsFrom) param = (neg ? -1 : 1) * Number(String.fromCharCode(...st.bytes.subarray(digitsFrom, k)));
  else if (neg) k--;
  const end = k;
  if (st.bytes[k] === 0x20) k++;
  controlWord(st, word, param, st.tokStart, end);
  return k;
}

/** A control symbol (`\'hh`, `\*`, `\~`, an escaped brace) at `i`, whose character is `d`. Returns where the scan goes on. */
function symbolAt(st: State, i: number, d: number): number {
  st.groupFresh = false;
  if (d === 0x27) {
    const h = hexOf(st.bytes[i + 2] ?? 0);
    const l = hexOf(st.bytes[i + 3] ?? 0);
    if (st.skipLeft > 0) {
      st.skipLeft--;
      return i + 4;
    }
    if (h >= 0 && l >= 0) {
      if (st.top.dest === 'pict' && st.currentPict) st.currentPict.bytes += 0.5;
      else addByte(st, h * 16 + l, true, st.tokStart);
    }
    return i + 4;
  }
  const next = i + 2;
  if (d === 0x2a) {
    flush(st);
    st.star = true;
    return next;
  }
  if (st.skipLeft > 0) {
    st.skipLeft--;
    return next;
  }
  if (d === 0x5c || d === 0x7b || d === 0x7d) addByte(st, d, false, st.tokStart);
  else if (d === 0x7e) {
    flush(st);
    emit(st, ' ', st.tokStart);
  } else if (d === 0x2d) {
    flush(st);
    emit(st, '­', st.tokStart);
  } else if (d === 0x5f) {
    flush(st);
    emit(st, '‑', st.tokStart);
  } else if (d === 0x0a || d === 0x0d) controlWord(st, 'par', null, st.tokStart, next);
  return next;
}

/** A backslash at `i`. Returns where the scan goes on. */
function escapeAt(st: State, i: number): number {
  st.tokStart = i;
  const d = st.bytes[i + 1];
  if (d === undefined) {
    st.stopped = true;
    return i;
  }
  return isLetter(d) ? wordAt(st, i) : symbolAt(st, i, d);
}

/** A byte of text at `i`: stepped over where its group holds none, and otherwise one more byte to decode. */
function textAt(st: State, c: number, i: number): number {
  st.groupFresh = false;
  // Picture data and skipped groups are only stepped over.
  if (st.top.dest === 'pict' || st.top.dest === 'skip' || st.top.dest === 'object' || st.top.dest === 'info' || st.top.dest === 'time' || st.top.dest === 'pn') {
    let j = i;
    let hex = 0;
    while (j < st.n) {
      const b = st.bytes[j]!;
      if (b === 0x5c || b === 0x7b || b === 0x7d) break;
      if (hexOf(b) >= 0) hex++;
      j++;
    }
    if (st.top.dest === 'pict' && st.currentPict) st.currentPict.bytes += hex / 2;
    st.skipLeft = 0;
    return j;
  }
  if (st.skipLeft > 0) {
    st.skipLeft--;
    return i + 1;
  }
  st.tokStart = i;
  addByte(st, c, false, i);
  return i + 1;
}

/** Reads every token of the file into `st`; returns where reading stopped. */
export function scan(st: State): number {
  let i = 0;
  while (i < st.n && !st.chars.hit) {
    const c = st.bytes[i]!;
    if (st.binSkip > 0) {
      i += st.binSkip;
      st.binSkip = 0;
      continue;
    }
    if (c === 0x7b) i = openGroup(st, i);
    else if (c === 0x7d) i = closeGroup(st, i);
    else if (c === 0x5c) i = escapeAt(st, i);
    else if (c === 0x0a || c === 0x0d) i++;
    else i = textAt(st, c, i);
    if (st.stopped) break;
  }
  flush(st);
  return i;
}
