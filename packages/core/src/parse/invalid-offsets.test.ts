// A decode that is not valid UTF-8 keeps checkpoints and two bits for each replacement character, not a word per unit. These
// tests hold its answers (byte of a unit, unit of a byte) equal, at every position, to the whole per-unit table it replaced,
// which is kept here as the reference, over random byte strings full of invalid sequences.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { byteToUtf16, createBuffer } from '../buffer/buffer.ts';
import { CHECKPOINT_UNITS, decodeWithOffsets, tableBytes } from './byte-offsets.ts';

/** The decode as it was: a byte offset in a `Uint32Array` for every unit. */
function wholeTable(bytes: Uint8Array): { text: string; at: (u: number) => number; unitAt: (b: number) => number } {
  // Typed and sized once (a byte gives at most one code unit), not number[] (35 bytes were held per byte decoded).
  const units = new Uint16Array(bytes.length);
  const starts = new Uint32Array(bytes.length);
  let length = 0;
  const emit = (codePoint: number, start: number, end: number): void => {
    if (codePoint > 0xffff) {
      const v = codePoint - 0x10000;
      units[length] = 0xd800 + (v >> 10);
      units[length + 1] = 0xdc00 + (v & 0x3ff);
      // As in `byteOffsets`: the high surrogate owns the pair's bytes, the low one sits at their end.
      starts[length] = start;
      starts[length + 1] = end;
      length += 2;
    } else {
      units[length] = codePoint;
      starts[length++] = start;
    }
  };
  let needed = 0;
  let seen = 0;
  let codePoint = 0;
  let lower = 0x80;
  let upper = 0xbf;
  let start = 0;
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i]!;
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
  if (needed !== 0) emit(0xfffd, start, bytes.length);
  let decoded = '';
  for (let i = 0; i < length; i += 8192) decoded += String.fromCharCode(...units.subarray(i, Math.min(i + 8192, length)));
  const at = (u: number): number => (u <= 0 ? (starts[0] ?? 0) : u >= length ? bytes.length : starts[u]!);
  // The last unit whose offset is at most the byte, by binary search, as the table without `unitAt` was asked.
  const unitAt = (byte: number): number => {
    let lo = 0;
    let hi = length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (at(mid) <= byte) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  return { text: decoded, at, unitAt };
}

/** A small seeded generator, so a failure repeats. */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const PIECES: readonly number[][] = [
  [0x61], [0x0a], [0x0d, 0x0a], [0x80], [0xbf], [0xc0, 0x80], [0xc1, 0xbf], [0xc3], [0xc3, 0xa9], [0xe2, 0x82], [0xe2, 0x82, 0xac],
  [0xe0, 0x80, 0x80], [0xe0, 0x9f, 0xbf], [0xed, 0xa0, 0x80], [0xed, 0xbf, 0xbf], [0xf0, 0x80, 0x80, 0x80], [0xf0, 0x9f], [0xf0, 0x9f, 0x98],
  [0xf0, 0x9f, 0x98, 0x80], [0xf4, 0x90, 0x80, 0x80], [0xf5], [0xff], [0xfe], [0xef, 0xbb, 0xbf], [0xef, 0xbf, 0xbd], [0xff, 0xff, 0xff, 0xff],
];

function randomBytes(next: () => number, pieces: number): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < pieces; i++) {
    const r = next();
    if (r < 0.15) out.push(Math.floor(next() * 256));
    else out.push(...PIECES[Math.floor(r * PIECES.length)]!);
  }
  return Uint8Array.from(out);
}

/** Every unit and every byte of `bytes` (decoded from `from`) against the whole table. */
function compare(bytes: Uint8Array, from: number, label: string): void {
  const ref = wholeTable(from === 0 ? bytes : bytes.subarray(from));
  const got = decodeWithOffsets(bytes, from);
  assert.equal(got.text, ref.text, `${label}: text`);
  assert.equal(got.offsets.byteLength, from + (bytes.length - from), `${label}: byteLength`);
  for (let u = 0; u <= ref.text.length; u++) assert.equal(got.offsets.at(u), from + ref.at(u), `${label}: at(${u})`);
  for (let u = ref.text.length; u >= 0; u--) assert.equal(got.offsets.at(u), from + ref.at(u), `${label}: at(${u}) backward`);
  for (let b = from - 1; b <= bytes.length + 1; b++) assert.equal(got.offsets.unitAt!(b), ref.unitAt(b - from), `${label}: unitAt(${b})`);
}

test('the table of a decode that is not UTF-8 answers every unit and byte as the whole per-unit table did', () => {
  const next = random(7);
  for (let n = 0; n < 300; n++) compare(randomBytes(next, 1 + Math.floor(next() * 40)), n % 5 === 0 ? 0 : n % 3, `random ${n}`);
});

test('the same over texts longer than a checkpoint, and runs of invalid bytes', () => {
  const next = random(11);
  for (const pieces of [CHECKPOINT_UNITS - 3, CHECKPOINT_UNITS + 3, 3 * CHECKPOINT_UNITS, 6 * CHECKPOINT_UNITS + 5]) {
    compare(randomBytes(next, pieces), 0, `long ${pieces}`);
    compare(randomBytes(next, pieces), 2, `long ${pieces} from 2`);
  }
  compare(new Uint8Array(3 * CHECKPOINT_UNITS + 1).fill(0xff), 0, 'only invalid');
  compare(new Uint8Array(2 * CHECKPOINT_UNITS).fill(0x80), 0, 'only continuation');
  const crlf = new Uint8Array(CHECKPOINT_UNITS * 2).map((_, i) => (i % 17 === 0 ? 0xe9 : i % 2 ? 0x0a : 0x0d));
  compare(crlf, 0, 'crlf and latin-1');
  compare(Uint8Array.from([0xef, 0xbb, 0xbf, 0x61, 0xe9, 0x62]), 3, 'after a BOM');
});

test('byteToUtf16 over a decode that is not UTF-8 is the whole table, and the table is a small fraction of a word per unit', () => {
  const next = random(23);
  const bytes = randomBytes(next, 4000);
  const buffer = createBuffer('/x.md', bytes);
  const ref = wholeTable(bytes);
  assert.equal(buffer.text, ref.text);
  for (let b = 0; b <= bytes.length; b++) assert.equal(byteToUtf16(buffer, b), ref.unitAt(b), `byte ${b}`);
  const big = new Uint8Array(4 * 1024 * 1024).fill(0xe9);
  const table = decodeWithOffsets(big);
  const perUnit = tableBytes(table.offsets) / table.text.length;
  assert.ok(perUnit <= 0.26, `the table holds ${perUnit.toFixed(4)} bytes per unit; one word per unit would be 4`);
});
