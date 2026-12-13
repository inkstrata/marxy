// Converts micromark's UTF-16 code-unit offsets to UTF-8 byte offsets, once per document.
// The AST contract counts bytes, because operations splice the file's bytes; micromark
// counts code units, because it works on a JavaScript string. One table bridges the two.

/** Number of tables built in this process. Exported so a test can assert "once per document". */
let builds = 0;
export const byteOffsetTableBuilds = (): number => builds;

/** A decode of bytes and its table, as `decodeWithOffsets` gives it. */
export interface Decoded {
  readonly text: string;
  readonly offsets: ByteOffsets;
}

export interface ByteOffsets {
  /** Byte offset of the code unit at `utf16Offset`; defined for 0..length inclusive. */
  readonly at: (utf16Offset: number) => number;
  /** Total bytes of the string this table was built from, plus `base`. */
  readonly byteLength: number;
  /**
   * The last code unit whose byte offset is at most `byte` (0 below the table, the length past it): the inverse of `at`,
   * made without a table of its own. Absent on a table that cannot do better than a binary search over `at`.
   */
  readonly unitAt?: (byte: number) => number;
}

/** Code units between two checkpoints of a table: a lookup walks at most this many units, and the table holds a word per this many. */
export const CHECKPOINT_UNITS = 1024;
const CHECKPOINT_SHIFT = 10;

/** What a table holds, in bytes, for the tables made from a decode (not for the pieces of a splice, which hold lists of pieces). */
const heldBytes = new WeakMap<ByteOffsets, number>();
export const tableBytes = (offsets: ByteOffsets): number => heldBytes.get(offsets) ?? 0;

/**
 * Build the conversion for one document. `base` is added to every result, so a caller that stripped
 * a byte-order mark before parsing still reports offsets into the original file.
 */
export function byteOffsets(text: string, base = 0): ByteOffsets {
  builds++;
  if (isAscii(text)) {
    // One byte per code unit: the table would be the identity, so skip the allocation.
    return {
      at: (offset: number) => base + offset,
      byteLength: base + text.length,
      unitAt: (byte: number) => (byte <= base ? 0 : Math.min(text.length, byte - base)),
    };
  }
  return checkpointTable(text, base, null, -1);
}

/**
 * The table over `text`: a checkpoint per CHECKPOINT_UNITS units and a short walk. A unit's bytes come from the text itself
 * (`utf8Length`) unless `exceptions` says otherwise: two bits a unit, 0 for "from the text", 1 or 2 for a U+FFFD that stood
 * for that many bytes of invalid input (the text cannot say; it would charge 3). `exceptions` is null for valid UTF-8.
 * `total` is the byte length when known, or -1 to count it.
 */
function checkpointTable(text: string, base: number, exceptions: Uint8Array | null, total: number): ByteOffsets {
  const length = text.length;
  const unitBytes = (i: number): number => {
    if (exceptions !== null) {
      const code = (exceptions[i >> 2]! >> ((i & 3) << 1)) & 3;
      if (code !== 0) return code;
    }
    return utf8Length(text, i);
  };
  const checkpoints = new Uint32Array((length >> CHECKPOINT_SHIFT) + 1);
  let sum = 0;
  // scale: one pass over the text, once per decode; it keeps a word per CHECKPOINT_UNITS units, never one per unit
  for (let i = 0; i < length; i++) {
    if ((i & (CHECKPOINT_UNITS - 1)) === 0) checkpoints[i >> CHECKPOINT_SHIFT] = sum;
    sum += unitBytes(i);
  }
  if ((length & (CHECKPOINT_UNITS - 1)) === 0) checkpoints[length >> CHECKPOINT_SHIFT] = sum;
  if (total < 0) total = sum;
  // Lookups in a run (a parse asks in order) continue from the last answer instead of from the checkpoint.
  let lastUnit = 0;
  let lastByte = 0;
  const table: ByteOffsets = {
    at: (offset: number) => {
      const unit = offset < 0 ? 0 : offset > length ? length : offset;
      let i = (unit >> CHECKPOINT_SHIFT) << CHECKPOINT_SHIFT;
      let bytes = checkpoints[unit >> CHECKPOINT_SHIFT]!;
      if (lastUnit >= i && lastUnit <= unit) {
        i = lastUnit;
        bytes = lastByte;
      }
      // scale: at most CHECKPOINT_UNITS steps, from the checkpoint at or before the unit
      while (i < unit) bytes += unitBytes(i++);
      lastUnit = unit;
      lastByte = bytes;
      return base + bytes;
    },
    byteLength: base + total,
    unitAt: (byte: number) => {
      const target = byte - base;
      if (target < 0) return 0;
      if (target >= total) return length;
      let lo = 0;
      let hi = checkpoints.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (checkpoints[mid]! <= target) lo = mid;
        else hi = mid - 1;
      }
      let i = lo << CHECKPOINT_SHIFT;
      let bytes = checkpoints[lo]!;
      // scale: at most CHECKPOINT_UNITS steps, from the last checkpoint at or before the byte
      while (i < length) {
        const next = bytes + unitBytes(i);
        if (next > target) break;
        bytes = next;
        i++;
      }
      return i;
    },
  };
  heldBytes.set(table, checkpoints.byteLength + (exceptions?.byteLength ?? 0));
  return table;
}

const strict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/**
 * Decode `bytes[from..]` and build its table from the bytes themselves. Valid UTF-8 takes the same
 * path as `byteOffsets`. Invalid UTF-8 decodes exactly as a non-fatal `TextDecoder` does (WHATWG
 * replacement, one U+FFFD per maximal invalid subpart), but each U+FFFD is charged the bytes it
 * replaced, not the three bytes U+FFFD would encode to — otherwise every offset after a stray
 * Latin-1 byte points past the bytes it names, and a splice there writes into the wrong place.
 */
export function decodeWithOffsets(bytes: Uint8Array, from = 0): { text: string; offsets: ByteOffsets } {
  const view = from === 0 ? bytes : bytes.subarray(from);
  let text: string | undefined;
  try {
    text = strict.decode(view);
  } catch {
    text = undefined;
  }
  if (text !== undefined) return { text, offsets: byteOffsets(text, from) };
  builds++;
  // Typed and sized once (a byte gives at most one code unit), not number[] (35 bytes were held per byte decoded).
  const units = new Uint16Array(view.length);
  const widths = new Uint8Array(view.length);
  let length = 0;
  const emit = (codePoint: number, start: number, end: number): void => {
    if (codePoint > 0xffff) {
      const v = codePoint - 0x10000;
      units[length] = 0xd800 + (v >> 10);
      units[length + 1] = 0xdc00 + (v & 0x3ff);
      // As in `byteOffsets`: the high surrogate owns the pair's bytes, the low one none.
      widths[length] = end - start;
      length += 2;
    } else {
      units[length] = codePoint;
      widths[length++] = end - start;
    }
  };
  let needed = 0;
  let seen = 0;
  let codePoint = 0;
  let lower = 0x80;
  let upper = 0xbf;
  let start = 0;
  for (let i = 0; i < view.length; i++) {
    const byte = view[i]!;
    if (needed === 0) {
      start = i;
      if (byte <= 0x7f) {
        emit(byte, i, i + 1);
      } else if (byte >= 0xc2 && byte <= 0xdf) {
        needed = 1;
        codePoint = byte & 0x1f;
      } else if (byte >= 0xe0 && byte <= 0xef) {
        if (byte === 0xe0) lower = 0xa0;
        if (byte === 0xed) upper = 0x9f;
        needed = 2;
        codePoint = byte & 0x0f;
      } else if (byte >= 0xf0 && byte <= 0xf4) {
        if (byte === 0xf0) lower = 0x90;
        if (byte === 0xf4) upper = 0x8f;
        needed = 3;
        codePoint = byte & 0x07;
      } else {
        emit(0xfffd, i, i + 1);
      }
      continue;
    }
    if (byte < lower || byte > upper) {
      // The sequence so far is one replacement, and this byte starts over (WHATWG "prepend").
      emit(0xfffd, start, i);
      needed = 0;
      seen = 0;
      codePoint = 0;
      lower = 0x80;
      upper = 0xbf;
      i--;
      continue;
    }
    lower = 0x80;
    upper = 0xbf;
    codePoint = (codePoint << 6) | (byte & 0x3f);
    seen++;
    if (seen === needed) {
      emit(codePoint, start, i + 1);
      needed = 0;
      seen = 0;
      codePoint = 0;
    }
  }
  if (needed !== 0) emit(0xfffd, start, view.length);
  let decoded = '';
  for (let i = 0; i < length; i += 8192) decoded += String.fromCharCode(...units.subarray(i, Math.min(i + 8192, length)));
  // Only a U+FFFD can stand for other than the bytes its text implies (1 or 2 where the text says 3); keep those, two bits a unit.
  let exceptions: Uint8Array | null = null;
  for (let i = 0; i < length; i++) {
    if (widths[i] === utf8Length(decoded, i)) continue;
    exceptions ??= new Uint8Array((length + 3) >> 2);
    exceptions[i >> 2]! |= widths[i]! << ((i & 3) << 1);
  }
  return { text: decoded, offsets: checkpointTable(decoded, from, exceptions, view.length) };
}

/**
 * `decoded`, the decode of a whole file (`decodeWithOffsets(bytes)`), from its code unit `from` on: what decoding the bytes
 * after that unit would give, made without decoding again. For a parse handed the text a store already holds.
 */
export function decodedFrom(decoded: Decoded, from: number): { text: string; offsets: ByteOffsets } {
  if (from === 0) return { text: decoded.text, offsets: decoded.offsets };
  const { text, offsets } = decoded;
  const length = text.length - from;
  return {
    text: text.slice(from),
    offsets: { at: (offset: number) => offsets.at(from + (offset < 0 ? 0 : offset > length ? length : offset)), byteLength: offsets.byteLength },
  };
}

/**
 * The code unit that starts at byte `byte` of a text of `length` units: the last unit whose offset is at most `byte`. A binary
 * search over `at`, so it asks the table about forty times and walks nothing. `byte` should start a unit; one inside a unit's
 * bytes gives that unit.
 */
export function unitAtByte(offsets: ByteOffsets, length: number, byte: number): number {
  if (offsets.unitAt) return Math.min(length, offsets.unitAt(byte));
  return searchUnit(offsets, 0, length, byte);
}

/** The last unit in `[lo, hi]` whose offset is at most `byte`, by binary search over `at`; `lo` when none is. */
function searchUnit(offsets: ByteOffsets, lo: number, hi: number, byte: number): number {
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (offsets.at(mid) <= byte) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Past this many pieces a spliced table is not made: the caller decodes the whole file once, and the count starts over. */
export const MAX_PIECES = 256;

/** The pieces a spliced table is made of, by the table: kept beside it so the next splice cuts them instead of nesting. */
const piecesOf = new WeakMap<ByteOffsets, Pieces>();

/**
 * Runs of code units, each answered by an older table. Piece `i` covers this text's units from `starts[i]` to the next piece's
 * start (the last to `length`) and answers unit `u` with `sources[i].at(froms[i] + u - starts[i]) + shifts[i]`.
 */
interface Pieces {
  readonly starts: readonly number[];
  readonly sources: readonly ByteOffsets[];
  readonly froms: readonly number[];
  readonly shifts: readonly number[];
  readonly length: number;
}

/**
 * The table of a text made from `old`'s text (`oldLength` units) by replacing its units `[from, to)` with a decode whose table
 * is `middle` (`middleLength` units, already based at the bytes it starts at), the file growing by `byteDelta` bytes. Units
 * before `from` keep their bytes, those from `to` on move by `byteDelta`; nothing is copied or walked but the list of pieces,
 * so the cost is the pieces, not the file. `from` and `to` must be where a decode can stop and start again with the same
 * result (`decodeWithOffsets` of the parts gives the decode of the whole). `null` past `MAX_PIECES`.
 */
export function splicedOffsets(
  old: ByteOffsets,
  oldLength: number,
  from: number,
  to: number,
  middle: ByteOffsets,
  middleLength: number,
  byteDelta: number,
): ByteOffsets | null {
  const was = piecesOf.get(old) ?? { starts: [0], sources: [old], froms: [0], shifts: [0], length: oldLength };
  const unitDelta = middleLength - (to - from);
  const starts: number[] = [];
  const sources: ByteOffsets[] = [];
  const froms: number[] = [];
  const shifts: number[] = [];
  const add = (start: number, source: ByteOffsets, at: number, shift: number): void => {
    starts.push(start);
    sources.push(source);
    froms.push(at);
    shifts.push(shift);
  };
  const count = was.starts.length;
  const endOf = (i: number): number => (i + 1 < count ? was.starts[i + 1]! : was.length);
  for (let i = 0; i < count && was.starts[i]! < from; i++) add(was.starts[i]!, was.sources[i]!, was.froms[i]!, was.shifts[i]!);
  if (middleLength > 0) add(from, middle, 0, 0);
  for (let i = 0; i < count; i++) {
    const start = was.starts[i]!;
    if (endOf(i) <= to) continue;
    const cut = Math.max(start, to);
    add(cut + unitDelta, was.sources[i]!, was.froms[i]! + (cut - start), was.shifts[i]! + byteDelta);
  }
  // A piece also answers the unit just past its end (its bytes end there), so the end of the text needs no piece of its
  // own: the last one answers it. Only a splice that empties the text leaves none.
  if (starts.length === 0) add(0, middle, 0, 0);
  if (starts.length > MAX_PIECES) return null;
  const length = oldLength + unitDelta;
  const pieces: Pieces = { starts, sources, froms, shifts, length };
  let last = 0;
  const pieceOf = (u: number): number => {
    if (starts[last]! <= u && (last + 1 === starts.length || u < starts[last + 1]!)) return last;
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid]! <= u) lo = mid;
      else hi = mid - 1;
    }
    last = lo;
    return lo;
  };
  const table: ByteOffsets = {
    at: (offset: number) => {
      const u = offset < 0 ? 0 : offset > length ? length : offset;
      const i = pieceOf(u);
      return sources[i]!.at(froms[i]! + (u - starts[i]!)) + shifts[i]!;
    },
    byteLength: old.byteLength + byteDelta,
    unitAt: (byte: number) => {
      // The last piece that starts at or before the byte, then that piece's source answers inside it.
      let lo = 0;
      let hi = starts.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (sources[mid]!.at(froms[mid]!) + shifts[mid]! <= byte) lo = mid;
        else hi = mid - 1;
      }
      const source = sources[lo]!;
      const end = lo + 1 < starts.length ? starts[lo + 1]! : length;
      const first = froms[lo]!;
      const last = first + (end - starts[lo]!);
      const local = source.unitAt
        ? Math.min(last, Math.max(first, source.unitAt(byte - shifts[lo]!)))
        : searchUnit(source, first, last, byte - shifts[lo]!);
      return starts[lo]! + (local - first);
    },
  };
  piecesOf.set(table, pieces);
  return table;
}

/** Bytes contributed by the code unit at `i`; a high surrogate carries all four of its pair's bytes. */
function utf8Length(text: string, i: number): number {
  const code = text.charCodeAt(i);
  if (code < 0x80) return 1;
  if (code < 0x800) return 2;
  if (code >= 0xd800 && code < 0xdc00) {
    const next = text.charCodeAt(i + 1);
    // A high surrogate followed by a low one is one 4-byte character; the low surrogate adds none.
    return next >= 0xdc00 && next < 0xe000 ? 4 : 3;
  }
  if (code >= 0xdc00 && code < 0xe000) {
    const previous = text.charCodeAt(i - 1);
    return previous >= 0xd800 && previous < 0xdc00 ? 0 : 3;
  }
  return 3;
}

function isAscii(text: string): boolean {
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) > 0x7f) return false;
  return true;
}

/**
 * CodeMirror's UTF-16 offset for `byte`: the unit that holds that byte, found in the offset table (checkpoints and a short walk),
 * with no table of its own. ASCII is identity. A byte inside a character gives the character's first unit.
 */
export function byteToUtf16(buffer: { readonly text: string; readonly offsets: ByteOffsets }, byte: number): number {
  const { text, offsets } = buffer;
  const clamped = byte < 0 ? 0 : byte > offsets.byteLength ? offsets.byteLength : byte;
  if (offsets.byteLength === text.length) return clamped;
  return unitAtByte(offsets, text.length, clamped);
}
