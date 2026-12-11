// A JSON file as a typed-array node index: one pass over the bytes, no value built. Every node (a map, a list, a
// string, a number, `true`, `false`, `null`) is a row in a few parallel typed arrays, in file order, holding the byte
// range of its value, the byte range of its key, how many entries it has and where the node after its subtree is. A
// container's children are found by walking `next`, so a tree draws only the rows the reader has opened, and a leaf is
// decoded from its bytes only when it is drawn (and a long string only when asked for). Nothing is normalised: the
// ranges are byte offsets into the file, a leading BOM included. Pure.
//
// Cost: about 25 bytes a node and one pass, with no recursion (the depth is bounded by TREE_MAX_DEPTH, as for the
// whole-text parse). A malformed file throws a TreeError whose `at` is a byte offset.
import { TREE_MAX_DEPTH, TreeError } from './tree.ts';

export const JSON_MAP = 0;
export const JSON_LIST = 1;
export const JSON_STRING = 2;
export const JSON_NUMBER = 3;
export const JSON_TRUE = 4;
export const JSON_FALSE = 5;
export const JSON_NULL = 6;

export type JsonKind = typeof JSON_MAP | typeof JSON_LIST | typeof JSON_STRING | typeof JSON_NUMBER | typeof JSON_TRUE | typeof JSON_FALSE | typeof JSON_NULL;

/** A leaf of more bytes than this is not decoded when a container is expanded; its value is asked for by itself. */
export const JSON_LEAF_DECODE_MAX = 512;

export interface JsonIndex {
  readonly bytes: Uint8Array;
  /** Nodes in the file, the root first, in the order the file writes them. */
  readonly count: number;
  readonly kind: Uint8Array;
  /** The value's byte range: a string's includes its quotes, a container's its brackets. */
  readonly start: Uint32Array;
  readonly end: Uint32Array;
  /** A map entry's key token (quotes included); `keyEnd` is 0 for a node that has no key. */
  readonly keyStart: Uint32Array;
  readonly keyEnd: Uint32Array;
  /** A container's entries; 0 for a leaf. */
  readonly size: Uint32Array;
  /** The node after this one's subtree: the next sibling, or what follows its parent. */
  readonly next: Uint32Array;
  /** For a container of more than SKIP_EVERY entries: the node of entry SKIP_EVERY, 2 * SKIP_EVERY and so on. */
  readonly skips: ReadonlyMap<number, readonly number[]>;
}

/** Every this many entries of a long container, its index keeps the entry's node, so a window far in costs the window. */
export const SKIP_EVERY = 64;

const QUOTE = 0x22;
const BACKSLASH = 0x5c;
const COMMA = 0x2c;
const COLON = 0x3a;
const OPEN_MAP = 0x7b;
const CLOSE_MAP = 0x7d;
const OPEN_LIST = 0x5b;
const CLOSE_LIST = 0x5d;

const isWs = (c: number | undefined): boolean => c === 0x20 || c === 0x0a || c === 0x0d || c === 0x09;
const isDigit = (c: number | undefined): boolean => c !== undefined && c >= 0x30 && c <= 0x39;
const isHex = (c: number | undefined): boolean => c !== undefined && ((c >= 0x30 && c <= 0x39) || (c >= 0x61 && c <= 0x66) || (c >= 0x41 && c <= 0x46));
// Characters a string may escape: " \ / b f n r t (u is handled with its four digits).
const isEscape = (c: number | undefined): boolean =>
  c === QUOTE || c === BACKSLASH || c === 0x2f || c === 0x62 || c === 0x66 || c === 0x6e || c === 0x72 || c === 0x74;

const fail = (what: string, at: number): never => {
  throw new TreeError(`expected ${what}`, at);
};

/** The bytes of a BOM at the start, or 0. */
const bomOf = (b: Uint8Array): number => (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? 3 : 0);

function skipWs(b: Uint8Array, i: number): number {
  while (isWs(b[i])) i++;
  return i;
}

/** Just past the string whose opening quote is at `i`; throws when an escape is wrong or it never closes. */
function stringEnd(b: Uint8Array, i: number): number {
  let k = i + 1;
  for (;;) {
    const c = b[k];
    if (c === QUOTE) return k + 1;
    if (c === undefined) return fail('a closing quote', k);
    // Only a line break ends a string early: a raw tab or other control byte is read as written, as the whole-text parse does.
    if (c === 0x0a) return fail('the string to close before the line ends', k);
    if (c === BACKSLASH) {
      const e = b[k + 1];
      if (e === 0x75) {
        if (!isHex(b[k + 2]) || !isHex(b[k + 3]) || !isHex(b[k + 4]) || !isHex(b[k + 5])) return fail('four hex digits after \\u', k);
        k += 6;
      } else if (isEscape(e)) k += 2;
      else return fail('an escape', k);
    } else k++;
  }
}

/** Just past the number at `i`: `-? (0 | [1-9]\d*) (. \d+)? ([eE] [+-]? \d+)?`. */
function numberEnd(b: Uint8Array, i: number): number {
  let k = i;
  if (b[k] === 0x2d) k++;
  if (b[k] === 0x30) k++;
  else if (isDigit(b[k])) while (isDigit(b[k])) k++;
  else return fail('a value', i);
  if (b[k] === 0x2e) {
    k++;
    if (!isDigit(b[k])) return fail('digits after the point', k);
    while (isDigit(b[k])) k++;
  }
  if (b[k] === 0x65 || b[k] === 0x45) {
    k++;
    if (b[k] === 0x2b || b[k] === 0x2d) k++;
    if (!isDigit(b[k])) return fail('digits in the exponent', k);
    while (isDigit(b[k])) k++;
  }
  return k;
}

const word = (b: Uint8Array, i: number, w: string): boolean => {
  for (let k = 0; k < w.length; k++) if (b[i + k] !== w.charCodeAt(k)) return false;
  return true;
};

/** Indexes `bytes`, which must hold one JSON value (and nothing else but whitespace after it). */
export function indexJson(bytes: Uint8Array): JsonIndex {
  let cap = Math.min(Math.max(16, bytes.length >> 4), 1 << 20);
  let kind = new Uint8Array(cap);
  let start = new Uint32Array(cap);
  let end = new Uint32Array(cap);
  let keyStart = new Uint32Array(cap);
  let keyEnd = new Uint32Array(cap);
  let size = new Uint32Array(cap);
  let next = new Uint32Array(cap);
  let n = 0;
  const skips = new Map<number, number[]>();
  const stack = new Uint32Array(TREE_MAX_DEPTH + 1);
  let sp = 0;

  const grow = (): void => {
    cap *= 2;
    const widen = <T extends Uint8Array | Uint32Array>(a: T): T => {
      const bigger = new (a.constructor as new (n: number) => T)(cap);
      bigger.set(a);
      return bigger;
    };
    kind = widen(kind);
    start = widen(start);
    end = widen(end);
    keyStart = widen(keyStart);
    keyEnd = widen(keyEnd);
    size = widen(size);
    next = widen(next);
  };
  const add = (k: JsonKind, s: number, e: number, ks: number, ke: number): number => {
    if (n === cap) grow();
    const id = n++;
    kind[id] = k;
    start[id] = s;
    end[id] = e;
    keyStart[id] = ks;
    keyEnd[id] = ke;
    next[id] = id + 1;
    if (sp > 0) {
      const parent = stack[sp - 1]!;
      const entries = ++size[parent]!;
      if (entries > SKIP_EVERY && (entries - 1) % SKIP_EVERY === 0) {
        const held = skips.get(parent);
        if (held) held.push(id);
        else skips.set(parent, [id]);
      }
    }
    return id;
  };

  const b = bytes;
  let i = skipWs(b, bomOf(b));
  // The key of the value about to be read, when it is a map's entry.
  let ks = 0;
  let ke = 0;
  for (;;) {
    // One value, at i.
    const c = b[i];
    if (c === OPEN_MAP || c === OPEN_LIST) {
      if (sp >= TREE_MAX_DEPTH) throw new TreeError(`nesting more than ${TREE_MAX_DEPTH} levels deep, which this view does not draw`, i);
      const isMap = c === OPEN_MAP;
      const id = add(isMap ? JSON_MAP : JSON_LIST, i, i, ks, ke);
      stack[sp++] = id;
      i = skipWs(b, i + 1);
      if (b[i] === (isMap ? CLOSE_MAP : CLOSE_LIST)) {
        i++;
        end[id] = i;
        next[id] = n;
        sp--;
      } else {
        ks = ke = 0;
        if (isMap) {
          ks = i;
          if (b[i] !== QUOTE) fail('a string', i);
          ke = i = stringEnd(b, i);
          i = skipWs(b, i);
          if (b[i] !== COLON) fail('a colon after the key', i);
          i = skipWs(b, i + 1);
        }
        continue;
      }
    } else if (c === QUOTE) {
      const e = stringEnd(b, i);
      add(JSON_STRING, i, e, ks, ke);
      i = e;
    } else if (c === 0x74 && word(b, i, 'true')) {
      add(JSON_TRUE, i, i + 4, ks, ke);
      i += 4;
    } else if (c === 0x66 && word(b, i, 'false')) {
      add(JSON_FALSE, i, i + 5, ks, ke);
      i += 5;
    } else if (c === 0x6e && word(b, i, 'null')) {
      add(JSON_NULL, i, i + 4, ks, ke);
      i += 4;
    } else {
      const e = numberEnd(b, i);
      add(JSON_NUMBER, i, e, ks, ke);
      i = e;
    }
    // A value is complete: close what it ends, or move to the next entry.
    for (;;) {
      if (sp === 0) {
        i = skipWs(b, i);
        if (i < b.length) fail('the end of the file', i);
        // The arrays were sized by a guess; keep only the nodes there are.
        const fit = <T extends Uint8Array | Uint32Array>(a: T): T => (n === cap ? a : (a.slice(0, n) as T));
        return { bytes, count: n, kind: fit(kind), start: fit(start), end: fit(end), keyStart: fit(keyStart), keyEnd: fit(keyEnd), size: fit(size), next: fit(next), skips };
      }
      i = skipWs(b, i);
      const top = stack[sp - 1]!;
      const isMap = kind[top] === JSON_MAP;
      const d = b[i];
      if (d === COMMA) {
        i = skipWs(b, i + 1);
        ks = ke = 0;
        if (isMap) {
          ks = i;
          if (b[i] !== QUOTE) fail('a string', i);
          ke = i = stringEnd(b, i);
          i = skipWs(b, i);
          if (b[i] !== COLON) fail('a colon after the key', i);
          i = skipWs(b, i + 1);
        }
        break;
      }
      if (d === (isMap ? CLOSE_MAP : CLOSE_LIST)) {
        i++;
        end[top] = i;
        next[top] = n;
        sp--;
        continue;
      }
      fail(isMap ? 'a comma or a closing brace' : 'a comma or a closing bracket', i);
    }
  }
}

const decoder = new TextDecoder('utf-8', { ignoreBOM: true });

/** A string token (quotes included) as the text it stands for. */
function decodeString(b: Uint8Array, s: number, e: number): string {
  if (b.subarray(s, e).indexOf(BACKSLASH) < 0) return decoder.decode(b.subarray(s + 1, e - 1));
  return JSON.parse(decoder.decode(b.subarray(s, e))) as string;
}

/** The key of a map entry, decoded now, or null for a node that is not one. */
export function jsonKey(ix: JsonIndex, id: number): string | null {
  const e = ix.keyEnd[id]!;
  return e === 0 ? null : decodeString(ix.bytes, ix.keyStart[id]!, e);
}

/** A leaf's value as the tree shows it: a string's text, a number's, `true`, `false` or `null` as written. */
export function jsonLeafValue(ix: JsonIndex, id: number): string {
  const k = ix.kind[id]!;
  if (k === JSON_STRING) return decodeString(ix.bytes, ix.start[id]!, ix.end[id]!);
  return decoder.decode(ix.bytes.subarray(ix.start[id]!, ix.end[id]!));
}

/** A container's children from entry `from`, at most `limit` of them: walks the siblings, never the grandchildren. */
export function jsonChildren(ix: JsonIndex, id: number, from = 0, limit = Number.POSITIVE_INFINITY): number[] {
  const out: number[] = [];
  const total = ix.size[id]!;
  let child = id + 1;
  let k0 = 0;
  const jump = from >= SKIP_EVERY && from < total ? ix.skips.get(id) : undefined;
  if (jump) {
    const j = Math.min(Math.floor(from / SKIP_EVERY), jump.length);
    child = jump[j - 1]!;
    k0 = j * SKIP_EVERY;
  }
  for (let k = k0; k < from && k < total; k++) child = ix.next[child]!;
  for (let k = from; k < total && out.length < limit; k++) {
    out.push(child);
    child = ix.next[child]!;
  }
  return out;
}

/** One row of an expanded container: what the tree draws for a child before it is opened. */
export interface JsonRow {
  readonly id: number;
  readonly kind: 'map' | 'list' | 'scalar';
  readonly key: string | null;
  /** Byte range of the value in the file. */
  readonly start: number;
  readonly end: number;
  /** A container's entries. */
  readonly size: number;
  readonly type?: 'string' | 'number' | 'bool' | 'null';
  /** A leaf's value; absent for a container and for a long leaf (`long`), which `jsonLeafValue` decodes when asked. */
  readonly value?: string;
  readonly long?: boolean;
}

export interface ExpandOptions {
  readonly from?: number;
  readonly limit?: number;
  /** Leaves of more bytes than this are left undecoded (JSON_LEAF_DECODE_MAX). */
  readonly leafMax?: number;
}

/** The rows of a container's entries `from`..`from + limit`: the keys and small leaves decoded, nothing below them. */
export function jsonExpand(ix: JsonIndex, id: number, options: ExpandOptions = {}): JsonRow[] {
  const leafMax = options.leafMax ?? JSON_LEAF_DECODE_MAX;
  return jsonChildren(ix, id, options.from ?? 0, options.limit).map((c): JsonRow => {
    const k = ix.kind[c]!;
    const base = { id: c, key: jsonKey(ix, c), start: ix.start[c]!, end: ix.end[c]!, size: ix.size[c]! };
    if (k === JSON_MAP) return { ...base, kind: 'map' };
    if (k === JSON_LIST) return { ...base, kind: 'list' };
    const type = k === JSON_STRING ? 'string' : k === JSON_NUMBER ? 'number' : k === JSON_NULL ? 'null' : 'bool';
    if (base.end - base.start > leafMax) return { ...base, kind: 'scalar', type, long: true };
    return { ...base, kind: 'scalar', type, value: jsonLeafValue(ix, c) };
  });
}
