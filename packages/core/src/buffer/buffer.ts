// The document as bytes, and the only way those bytes change.
// Splice concatenates; nothing here re-serialises or normalises the file.

import type { Source } from '../contracts/ast.ts';
import { decodeWithOffsets, splicedOffsets, unitAtByte, type ByteOffsets } from '../parse/byte-offsets.ts';
import { encodeSourceText, sourceTextOf } from './source-text.ts';

export { byteToUtf16 } from '../parse/byte-offsets.ts';

const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
const encoder = new TextEncoder();

/** One operation's bytes, so undoing it is a splice of `after` back to `before`. */
export interface Edit {
  readonly range: Source;
  readonly before: Uint8Array;
  readonly after: Uint8Array;
  readonly label: string;
}

/** A document's bytes and the tables derived from them. One buffer is one file. */
export interface Buffer {
  readonly path: string;
  readonly bytes: Uint8Array;
  readonly text: string;
  readonly bom: boolean;
  readonly eol: 'lf' | 'crlf' | 'cr' | 'mixed' | 'none';
  readonly version: number;
  readonly offsets: ByteOffsets;
}

/** Decode `bytes` as-is: no BOM strip, no line-ending conversion, no trailing newline. */
export function createBuffer(path: string, bytes: Uint8Array): Buffer {
  return makeBuffer(path, new Uint8Array(bytes), 0);
}

/** A view of `buffer.bytes` over `range`, not a copy. */
export function bytesOf(buffer: Buffer, range: Source): Uint8Array {
  return buffer.bytes.subarray(range.start, range.end);
}

/**
 * Decode the bytes in `range`. Throws if `start` or `end` is a UTF-8 continuation byte inside a
 * character, so a caller cannot cut a code point in half and write the fragments back.
 */
export function textOf(buffer: Buffer, range: Source): string {
  assertUtf8Boundary(buffer.bytes, range.start);
  assertUtf8Boundary(buffer.bytes, range.end);
  return decoder.decode(buffer.bytes.subarray(range.start, range.end));
}

/**
 * Replace `[range.start, range.end)` by concatenating. Pure: a new buffer, `version + 1`.
 * The only function that produces new document bytes.
 * `anyByte` lets the range start or end inside a character: undo and redo put back the exact bytes of an earlier
 * edit, and a change before it may have joined stray bytes into a character that the range now cuts.
 */
export function splice(
  buffer: Buffer,
  range: Source,
  replacement: string | Uint8Array,
  opts?: { readonly anyByte?: boolean },
): Buffer {
  if (opts?.anyByte === true) {
    if (range.start > range.end || range.start < 0 || range.end > buffer.bytes.length) {
      throw new RangeError(`splice range [${range.start}, ${range.end}) is outside 0..${buffer.bytes.length}`);
    }
  } else validateSpliceRange(buffer.bytes, range);
  const encoded = typeof replacement === 'string' ? encoder.encode(replacement) : replacement;
  const { bytes } = buffer;
  const next = new Uint8Array(range.start + encoded.length + (bytes.length - range.end));
  next.set(bytes.subarray(0, range.start), 0);
  next.set(encoded, range.start);
  next.set(bytes.subarray(range.end), range.start + encoded.length);
  return spliced(buffer, range, encoded.length, next, buffer.path, buffer.version + 1);
}

/**
 * Encode `text` (a Source text, `sourceTextOf`) using `like`'s line endings and BOM. Used when Source mode
 * folds back into the buffer — the file's convention, not the editor's, wins.
 */
export function fromText(path: string, text: string, like: Buffer): Buffer {
  const fold = foldText(like, text);
  const { bytes } = like;
  if (fold === null) return spliced(like, { file: like.path, start: 0, end: 0 }, 0, new Uint8Array(bytes), path, 0);
  const { range, replacement } = fold;
  const next = new Uint8Array(range.start + replacement.length + (bytes.length - range.end));
  next.set(bytes.subarray(0, range.start), 0);
  next.set(replacement, range.start);
  next.set(bytes.subarray(range.end), range.start + replacement.length);
  return spliced(like, range, replacement.length, next, path, 0);
}

/**
 * The one splice that turns `like` into the editor's `text`: the bytes of the part that differs, and nothing else.
 * `text` is a Source text (`sourceTextOf`, without the BOM), in which each byte that is not UTF-8 is its own code
 * unit, so equal text is equal bytes: everything before and after the edit keeps its bytes, and the part that
 * differs is written as the bytes the text names (a stray byte typed nowhere but moved, copied or left inside the
 * edit is still its own byte; a U+FFFD is EF BF BD). The result is the bytes `text` stands for, exactly.
 * Inside the edit, line endings follow the file (CRLF for a CRLF file). `null` when no byte differs.
 */
export function foldText(like: Buffer, text: string): { range: Source; replacement: Uint8Array } | null {
  const skip = like.bom ? 1 : 0;
  const { text: old, offsets } = sourceTextOf(like);
  const oldLength = old.length - skip;
  const limit = Math.min(oldLength, text.length);
  let prefix = commonPrefix(old, skip, text, limit);
  if (prefix === oldLength && prefix === text.length) return null;
  let suffix = commonSuffix(old, text, limit - prefix);
  // Never cut a surrogate pair or a CRLF, in the editor's text or the file's: the edit widens to take the whole.
  const cuts = (s: string, at: number): boolean =>
    at > 0 &&
    at < s.length &&
    ((isHigh(s.charCodeAt(at - 1)) && isLow(s.charCodeAt(at))) || (s[at - 1] === '\r' && s[at] === '\n'));
  while (prefix > 0 && (cuts(text, prefix) || cuts(old, skip + prefix))) prefix--;
  while (suffix > 0 && (cuts(text, text.length - suffix) || cuts(old, old.length - suffix))) suffix--;
  const middle = text.slice(prefix, text.length - suffix);
  const converted = like.eol === 'crlf' ? middle.replace(/\r\n|\n/g, '\r\n') : middle;
  const replacement = encodeSourceText(converted);
  const start = offsets.at(skip + prefix);
  const end = offsets.at(old.length - suffix);
  // Different text can name the same bytes (two stray bytes made adjacent spell a character): nothing to write.
  if (sameBytes(like.bytes, start, end, replacement)) return null;
  return { range: { file: like.path, start, end }, replacement };
}

/** How many units at `a[aFrom..]` and `b[0..]` agree, up to `limit`: native compares of a chunk, then unit by unit in the chunk that differs. */
function commonPrefix(a: string, aFrom: number, b: string, limit: number): number {
  let n = 0;
  while (n < limit) {
    const step = Math.min(CHUNK, limit - n);
    if (!a.startsWith(b.slice(n, n + step), aFrom + n)) {
      while (n < limit && a.charCodeAt(aFrom + n) === b.charCodeAt(n)) n++;
      return n;
    }
    n += step;
  }
  return n;
}

/** How many units at the ends of `a` and `b` agree, up to `limit`, the same way. */
function commonSuffix(a: string, b: string, limit: number): number {
  let n = 0;
  while (n < limit) {
    const step = Math.min(CHUNK, limit - n);
    if (!a.endsWith(b.slice(b.length - n - step, b.length - n), a.length - n)) {
      while (n < limit && a.charCodeAt(a.length - 1 - n) === b.charCodeAt(b.length - 1 - n)) n++;
      return n;
    }
    n += step;
  }
  return n;
}

/** Units compared by one native call; a differing chunk is then walked, so a miss costs the chunk. */
const CHUNK = 2048;

function sameBytes(bytes: Uint8Array, start: number, end: number, replacement: Uint8Array): boolean {
  if (end - start !== replacement.length) return false;
  for (let i = 0; i < replacement.length; i++) if (bytes[start + i] !== replacement[i]) return false;
  return true;
}

const isHigh = (code: number): boolean => code >= 0xd800 && code < 0xdc00;
const isLow = (code: number): boolean => code >= 0xdc00 && code < 0xe000;

/** Byte offset of UTF-16 code unit `cu`. The table from `byte-offsets.ts`, not a second scan. */
export function utf16ToByte(buffer: Buffer, cu: number): number {
  return buffer.offsets.at(cu);
}

/** FNV-1a 64 of `bytes` as 16 lowercase hex chars. Empty input is the offset basis. */
export function contentHash(bytes: Uint8Array): string {
  // The 64-bit state in four 16-bit limbs, so the loop does small-integer arithmetic and allocates
  // nothing (a BigInt per byte cost ~24 ms a megabyte). The prime is 2^40 + 0x1b3.
  let h0 = 0x2325;
  let h1 = 0x8422;
  let h2 = 0x9ce4;
  let h3 = 0xcbf2;
  for (let i = 0; i < bytes.length; i++) {
    h0 ^= bytes[i]!;
    const t0 = h0 * 0x1b3;
    const t1 = h1 * 0x1b3 + (t0 >>> 16);
    // h << 40 lands h0 eight bits into the third limb and h1 eight bits into the fourth; h2 and h3
    // shift past bit 64 and drop.
    const t2 = h2 * 0x1b3 + (t1 >>> 16) + (h0 << 8);
    const t3 = h3 * 0x1b3 + (t2 >>> 16) + (h1 << 8);
    h0 = t0 & 0xffff;
    h1 = t1 & 0xffff;
    h2 = t2 & 0xffff;
    h3 = t3 & 0xffff;
  }
  return [h3, h2, h1, h0].map((limb) => limb.toString(16).padStart(4, '0')).join('');
}

/**
 * Line ending to write. `crlf` → CRLF; `lf` and `none` → LF; `mixed` → the ending of
 * the line that contains `atByte`, or LF when `atByte` is omitted (fromText).
 */
export function eolString(buffer: Buffer, atByte?: number): '\n' | '\r\n' | '\r' {
  if (buffer.eol === 'crlf') return '\r\n';
  if (buffer.eol === 'cr') return '\r';
  if (buffer.eol === 'mixed' && atByte !== undefined) return endingAt(buffer.bytes, atByte);
  return '\n';
}

/** 1-based line number of `byte`. CRLF is one ending, not two. */
export function lineOf(buffer: Buffer, byte: number): number {
  const { bytes } = buffer;
  const limit = byte < 0 ? 0 : byte > bytes.length ? bytes.length : byte;
  let line = 1;
  for (let i = 0; i < limit; i++) {
    if (bytes[i] === 0x0d && bytes[i + 1] === 0x0a) {
      i += 1;
      if (i < limit) line += 1;
    } else if (bytes[i] === 0x0a || bytes[i] === 0x0d) {
      line += 1;
    }
  }
  return line;
}

function makeBuffer(path: string, bytes: Uint8Array, version: number): Buffer {
  // Offsets from the bytes: a file that is not valid UTF-8 still maps every code unit to its own bytes.
  const { text, offsets } = decodeWithOffsets(bytes);
  return withEndings(
    { path, bytes, text, bom: hasBom(bytes), eol: 'none', version, offsets },
    countEndings(bytes, 0, bytes.length),
  );
}

/**
 * The buffer of `next`, the bytes `old` becomes when `range` is replaced by `inserted` bytes, made from `old`'s text, table
 * and line-ending counts rather than from the whole of `next`: only the bytes of the edit, widened to where a decode can stop
 * and start again, are decoded, and only the bytes beside it are counted for endings. The text is the old text's two sides
 * around the new middle, and the table answers each side from the old one, so the cost is the edit and one copy of the bytes
 * (made by the caller), not a decode of the file, which a file with one byte that is not UTF-8 makes byte by byte. The
 * result is what `makeBuffer(next)` gives, unit for unit and offset for offset.
 */
function spliced(old: Buffer, range: Source, inserted: number, next: Uint8Array, path: string, version: number): Buffer {
  const before = old.bytes;
  const byteDelta = next.length - before.length;
  const start = resumeBefore(before, range.start);
  const end = resumeAfter(before, range.end);
  const middle = decodeWithOffsets(next.subarray(0, end + byteDelta), start);
  const length = old.text.length;
  const from = unitAtByte(old.offsets, length, start);
  const to = unitAtByte(old.offsets, length, end);
  const offsets = splicedOffsets(old.offsets, length, from, to, middle.offsets, middle.text.length, byteDelta);
  // Past the cap on pieces, one whole decode starts the table over.
  if (offsets === null) return makeBuffer(path, next, version);
  const text = old.text.slice(0, from) + middle.text + old.text.slice(to);
  // An ending's kind depends on the bytes on either side of it, so the counts change only one byte around the edit.
  const was = endingsOf(old);
  const lo = Math.max(0, range.start - 1);
  const gone = countEndings(before, lo, Math.min(before.length, range.end + 1));
  const come = countEndings(next, lo, Math.min(next.length, range.start + inserted + 1));
  const endings: Endings = {
    crlf: was.crlf - gone.crlf + come.crlf,
    lf: was.lf - gone.lf + come.lf,
    cr: was.cr - gone.cr + come.cr,
  };
  return withEndings({ path, bytes: next, text, bom: hasBom(next), eol: 'none', version, offsets }, endings);
}

const isContinuation = (byte: number): boolean => (byte & 0xc0) === 0x80;

/**
 * A byte at or before `at` where a decode of the file can be cut with no change to the text: one whose byte is not a
 * continuation (any sequence still open fails on it, whether the decode began before it or not), or one after three
 * continuation bytes (no sequence can still be open there). Only bytes before `at` decide, since those are the bytes the
 * file keeps through an edit there. At most four steps back.
 */
function resumeBefore(bytes: Uint8Array, at: number): number {
  for (let q = at; q > 0; q--) {
    if (q < at && !isContinuation(bytes[q]!)) return q;
    if (q >= 3 && isContinuation(bytes[q - 1]!) && isContinuation(bytes[q - 2]!) && isContinuation(bytes[q - 3]!)) return q;
  }
  return 0;
}

/** The same at or after `at`, decided only by bytes from `at` on, which an edit ending there keeps. At most four steps on. */
function resumeAfter(bytes: Uint8Array, at: number): number {
  for (let p = at; p < bytes.length; p++) {
    if (!isContinuation(bytes[p]!)) return p;
    if (p - 3 >= at && isContinuation(bytes[p - 1]!) && isContinuation(bytes[p - 2]!) && isContinuation(bytes[p - 3]!)) return p;
  }
  return bytes.length;
}

const hasBom = (bytes: Uint8Array): boolean => bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;

/** How many line endings of each kind a buffer's bytes hold: kept beside it so a splice recounts only around the edit. */
interface Endings {
  readonly crlf: number;
  readonly lf: number;
  readonly cr: number;
}

const endingCounts = new WeakMap<Buffer, Endings>();

function withEndings(draft: Buffer, endings: Endings): Buffer {
  const buffer: Buffer = { ...draft, eol: eolOf(endings) };
  endingCounts.set(buffer, endings);
  return buffer;
}

/** A buffer copied with a spread (`{ ...buffer }`) has no counts kept: they are counted once from its bytes. */
function endingsOf(buffer: Buffer): Endings {
  let endings = endingCounts.get(buffer);
  if (!endings) {
    endings = countEndings(buffer.bytes, 0, buffer.bytes.length);
    endingCounts.set(buffer, endings);
  }
  return endings;
}

/**
 * The endings that begin at bytes `[from, to)`, each byte read with its neighbours: a CR before an LF is one CRLF, an LF
 * after a CR is part of it, any other CR or LF is its own ending. Counting a range this way and the whole file this way agree.
 */
function countEndings(bytes: Uint8Array, from: number, to: number): Endings {
  let crlf = 0;
  let lf = 0;
  let cr = 0;
  for (let i = from; i < to; i++) {
    const byte = bytes[i];
    if (byte === 0x0d) {
      if (bytes[i + 1] === 0x0a) crlf += 1;
      else cr += 1;
    } else if (byte === 0x0a && (i === 0 || bytes[i - 1] !== 0x0d)) {
      lf += 1;
    }
  }
  return { crlf, lf, cr };
}

function eolOf({ crlf, lf, cr }: Endings): Buffer['eol'] {
  if (crlf === 0 && lf === 0 && cr === 0) return 'none';
  if (crlf > 0 && lf === 0 && cr === 0) return 'crlf';
  if (lf > 0 && crlf === 0 && cr === 0) return 'lf';
  if (cr > 0 && crlf === 0 && lf === 0) return 'cr';
  return 'mixed';
}

function validateSpliceRange(bytes: Uint8Array, range: Source): void {
  if (range.start > range.end) {
    throw new RangeError(`splice range start ${range.start} is after end ${range.end}`);
  }
  if (range.start < 0 || range.end > bytes.length) {
    throw new RangeError(`splice range [${range.start}, ${range.end}) is outside 0..${bytes.length}`);
  }
  assertUtf8Boundary(bytes, range.start);
  assertUtf8Boundary(bytes, range.end);
}

function endingAt(bytes: Uint8Array, atByte: number): '\n' | '\r\n' {
  const start = atByte < 0 ? 0 : atByte > bytes.length ? bytes.length : atByte;
  for (let i = start; i < bytes.length; i++) {
    if (bytes[i] === 0x0d && bytes[i + 1] === 0x0a) return '\r\n';
    if (bytes[i] === 0x0a) return '\n';
  }
  return '\n';
}

function assertUtf8Boundary(bytes: Uint8Array, offset: number): void {
  if (offset < 0 || offset > bytes.length) {
    throw new RangeError(`byte offset ${offset} is outside 0..${bytes.length}`);
  }
  if (insideCharacter(bytes, offset)) {
    throw new RangeError(`byte offset ${offset} is a UTF-8 continuation byte`);
  }
}

/**
 * True when `offset` falls inside a well-formed UTF-8 character. A continuation byte that belongs to no character
 * (a stray 80 to BF, or the tail of a cut-off sequence) is a boundary like any other: the Source text gives it a
 * code unit of its own, so an edit may start or end there.
 */
function insideCharacter(bytes: Uint8Array, offset: number): boolean {
  if (offset <= 0 || offset >= bytes.length || (bytes[offset]! & 0xc0) !== 0x80) return false;
  for (let back = 1; back <= 3 && offset - back >= 0; back++) {
    const lead = bytes[offset - back]!;
    if ((lead & 0xc0) === 0x80) continue;
    const length = lead >= 0xc2 && lead <= 0xdf ? 2 : lead >= 0xe0 && lead <= 0xef ? 3 : lead >= 0xf0 && lead <= 0xf4 ? 4 : 0;
    return length > back && wellFormed(bytes, offset - back, length);
  }
  return false;
}

/** `bytes[at, at + length)` is one well-formed character (the WHATWG decoder's bounds on the second byte). */
function wellFormed(bytes: Uint8Array, at: number, length: number): boolean {
  if (at + length > bytes.length) return false;
  const lead = bytes[at]!;
  const lower = lead === 0xe0 ? 0xa0 : lead === 0xf0 ? 0x90 : 0x80;
  const upper = lead === 0xed ? 0x9f : lead === 0xf4 ? 0x8f : 0xbf;
  const second = bytes[at + 1]!;
  if (second < lower || second > upper) return false;
  for (let i = 2; i < length; i++) if ((bytes[at + i]! & 0xc0) !== 0x80) return false;
  return true;
}
