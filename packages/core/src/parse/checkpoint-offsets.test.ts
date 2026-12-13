// The offset table keeps a checkpoint about every 1 KB of code units and walks the rest, and byteToUtf16 asks the same table
// instead of keeping an inverse of its own. These tests hold both equal to the plain per-unit table they replace, and hold the
// table's size to a small fraction of a word per unit.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { byteToUtf16, createBuffer, splice } from '../buffer/buffer.ts';
import { byteOffsets, CHECKPOINT_UNITS, decodeWithOffsets, tableBytes } from './byte-offsets.ts';

/** The table as it was: a byte offset for every unit, and for every byte the unit that holds it. */
function reference(text: string): { at: number[]; unit: number[] } {
  const at: number[] = [];
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    at.push(bytes);
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code < 0xdc00) bytes += text.charCodeAt(i + 1) >= 0xdc00 && text.charCodeAt(i + 1) < 0xe000 ? 4 : 3;
    else if (code >= 0xdc00 && code < 0xe000) bytes += text.charCodeAt(i - 1) >= 0xd800 && text.charCodeAt(i - 1) < 0xdc00 ? 0 : 3;
    else bytes += 3;
  }
  at.push(bytes);
  const unit: number[] = [];
  for (let i = 0; i < text.length; i++) for (let b = at[i]!; b < at[i + 1]!; b++) unit[b] = i;
  unit[bytes] = text.length;
  return { at, unit };
}

/** A text of about `units` units that mixes every width, so a checkpoint can land between a surrogate pair. */
function mixed(units: number): string {
  const parts = ['a', 'é', '€', '😀', 'b', 'ß', '漢'];
  let out = '';
  for (let i = 0; out.length < units; i++) out += parts[(i * 7 + (i >> 3)) % parts.length];
  return out;
}

test('a table with checkpoints answers every unit and every byte as the per-unit table did', () => {
  for (const units of [0, 1, CHECKPOINT_UNITS - 1, CHECKPOINT_UNITS, CHECKPOINT_UNITS + 1, 5 * CHECKPOINT_UNITS + 17]) {
    for (const base of [0, 3]) {
      const text = mixed(units);
      const ref = reference(text);
      const offsets = byteOffsets(text, base);
      assert.equal(offsets.byteLength, base + ref.at[text.length]!);
      // Forward, then backward, then scattered: the walk's memory of the last answer must not leak into the next.
      const order = [...Array(text.length + 1).keys()];
      const scattered = order.map((u) => (u * 2654435761) % (text.length + 1));
      for (const u of [...order, ...order.slice().reverse(), ...scattered]) {
        assert.equal(offsets.at(u), base + ref.at[u]!, `at(${u}) of ${units} units, base ${base}`);
      }
      for (let b = 0; b <= ref.at[text.length]!; b++) {
        assert.equal(offsets.unitAt!(base + b), ref.unit[b], `unitAt(${b}) of ${units} units, base ${base}`);
      }
    }
  }
});

test('byteToUtf16 is the inverse of the offsets for a decode, a decode that is not UTF-8, and after splices', () => {
  const text = mixed(3 * CHECKPOINT_UNITS + 5);
  const bytes = new TextEncoder().encode(text);
  const stray = Uint8Array.from([...bytes.subarray(0, 1500), 0xe9, 0xff, ...bytes.subarray(1500)]);
  let spliced = createBuffer('/s.md', bytes);
  for (const at of [0, 700, 2500, 4000]) {
    let start = Math.min(at, spliced.bytes.length);
    while (start > 0 && (spliced.bytes[start]! & 0xc0) === 0x80) start--;
    spliced = splice(spliced, { file: spliced.path, start, end: start }, 'é😀x');
  }
  for (const buffer of [createBuffer('/a.md', bytes), createBuffer('/b.md', stray), spliced]) {
    const whole = decodeWithOffsets(buffer.bytes);
    const ref = reference(whole.text);
    // A decode that is not UTF-8 has its own byte counts, so compare to the table's own offsets there.
    for (let b = 0; b <= buffer.bytes.length; b++) {
      const u = byteToUtf16(buffer, b);
      assert.ok(buffer.offsets.at(u) <= b && (u === buffer.text.length || buffer.offsets.at(u + 1) > b || buffer.offsets.at(u + 1) === buffer.offsets.at(u)), `byte ${b} -> ${u}`);
      if (buffer === spliced || buffer.bytes === bytes) assert.equal(u, ref.unit[b], `byte ${b}`);
    }
  }
});

test('the table of a non-ASCII text holds a small fraction of a byte per unit, not four', () => {
  const text = mixed(4 * 1024 * 1024);
  const offsets = byteOffsets(text);
  const perUnit = tableBytes(offsets) / text.length;
  assert.ok(tableBytes(offsets) > 0, 'a non-ASCII table has checkpoints');
  assert.ok(perUnit < 0.01, `the table holds ${perUnit.toFixed(4)} bytes per unit; one word per unit would be 4`);
});
