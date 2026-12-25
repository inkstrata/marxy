// What the Line reads out of a query: a line or a range (`:40-52`), a find pattern (`/re/flags`, a capital letter making a
// plain query exact case), and the lines of a file's bytes. A written reference (`docs/plan.md:12-18`) is names/leads-to.ts's.
// Pure.
import { compileQuery } from '../find/query.ts';

/** `40` or `40-52` (spaces around the dash allowed; written either way round); null for anything else. Lines are 1-based. */
export function lineQuery(q: string): { readonly from: number; readonly to: number | null } | null {
  const m = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(q.trim());
  if (!m) return null;
  const one = Number(m[1]);
  const other = m[2] === undefined ? one : Number(m[2]);
  const from = Math.min(one, other);
  if (from < 1) return null;
  return { from, to: other === one ? null : Math.max(one, other) };
}

/** A find query compiled: `/re/flags` as a regular expression, else literal text, exact case when it holds a capital. */
export function findPattern(q: string): { readonly re: RegExp | null; readonly error?: string } {
  if (q === '') return { re: null };
  const m = /^\/(.+)\/([a-z]*)$/.exec(q);
  if (m) {
    try {
      const flags = [...new Set(`g${m[2]!.replace(/[gy]/g, '')}`)].join('');
      return { re: new RegExp(m[1]!, flags.includes('u') || flags.includes('v') ? flags : `${flags}u`) };
    } catch (e) {
      return { re: null, error: e instanceof Error ? e.message : String(e) };
    }
  }
  const plain = compileQuery(q);
  if (plain === null) return { re: null };
  return { re: /\p{Lu}/u.test(q) ? new RegExp(plain.source, 'gu') : plain };
}

const starts = new WeakMap<Uint8Array, Uint32Array>();

/** Where each line starts: after an LF, or a CR not followed by one (the cursor's own count, `lineSpan`). */
export function lineStarts(bytes: Uint8Array): Uint32Array {
  const kept = starts.get(bytes);
  if (kept) return kept;
  const out: number[] = [0];
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0x0a || (b === 0x0d && bytes[i + 1] !== 0x0a)) out.push(i + 1);
  }
  // A final line break opens no line of its own.
  if (out.length > 1 && out[out.length - 1] === bytes.length) out.pop();
  const made = Uint32Array.from(out);
  starts.set(bytes, made);
  return made;
}

/** How many lines `bytes` holds (an empty file has none). */
export function lineCount(bytes: Uint8Array): number {
  return bytes.length === 0 ? 0 : lineStarts(bytes).length;
}

/** The byte line `line` (1-based) starts at; null past the end. */
export function byteOfLine(bytes: Uint8Array, line: number): number | null {
  const s = lineStarts(bytes);
  return line >= 1 && line <= s.length && bytes.length > 0 ? s[line - 1]! : null;
}

/** The 1-based line holding byte `at`. */
export function lineOfByte(bytes: Uint8Array, at: number): number {
  const s = lineStarts(bytes);
  let lo = 0;
  let hi = s.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s[mid]! <= at) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/** The text of each line, endings off (CR LF, LF, a lone CR). */
export function linesOf(text: string): string[] {
  const out = text.split(/\r\n|\n|\r/);
  if (out.length > 1 && out[out.length - 1] === '') out.pop();
  return out;
}

export interface LineHit {
  /** 0-based line. */
  readonly line: number;
  /** UTF-16 offset in the line, and the match's length. */
  readonly at: number;
  readonly len: number;
}

/** Every match of `re` line by line, at most `cap`. */
export function lineHits(lines: readonly string[], re: RegExp, cap = 500): LineHit[] {
  const out: LineHit[] = [];
  const g = re.global ? re : new RegExp(re.source, `${re.flags}g`);
  for (let l = 0; l < lines.length && out.length < cap; l++) {
    g.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = g.exec(lines[l]!)) !== null && out.length < cap) {
      out.push({ line: l, at: m.index, len: m[0].length });
      if (m[0].length === 0) g.lastIndex++;
    }
  }
  return out;
}

/** A line cut around a match: some words before it, the match, and what follows. */
export function excerpt(text: string, at: number, len: number, before = 28, after = 80): { readonly before: string; readonly match: string; readonly after: string } {
  const from = Math.max(0, at - before);
  return { before: (from > 0 ? '…' : '') + text.slice(from, at), match: text.slice(at, at + len), after: text.slice(at + len, at + len + after) };
}

/** Fuzzy match of `q`'s words in `s`: the score and the matched indices, or null. */
export function fuzzy(q: string, s: string): { readonly score: number; readonly idx: readonly number[] } | null {
  const t = s.toLowerCase();
  let score = 0;
  const idx: number[] = [];
  for (const term of q.toLowerCase().split(/\s+/).filter(Boolean)) {
    const at = t.indexOf(term);
    if (at >= 0) {
      score += 30 + term.length * 2 + (at === 0 || /[/\-_. ›]/.test(t[at - 1]!) ? 12 : 0) - at * 0.05;
      for (let i = 0; i < term.length; i++) idx.push(at + i);
      continue;
    }
    let qi = 0;
    let last = -2;
    for (let i = 0; i < t.length && qi < term.length; i++) {
      if (t[i] !== term[qi]) continue;
      score += 1 + (i === last + 1 ? 3 : 0) + (i === 0 || /[/\-_. ]/.test(t[i - 1]!) ? 5 : 0);
      idx.push(i);
      last = i;
      qi++;
    }
    if (qi < term.length) return null;
  }
  return { score: score - t.length * 0.03, idx };
}
