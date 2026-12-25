import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asOne, fits, givesDisk, lengthOver, MAX_PLACES, NOTHING, over, thenAll, thenOne, wholeCharacters, type Patch, type Splice } from './patch.ts';

const enc = new TextEncoder();
const dec = new TextDecoder();
const bytes = (s: string): Uint8Array => enc.encode(s);
const applied = (buf: Uint8Array, s: Splice): Uint8Array => {
  const out = new Uint8Array(buf.length - (s.end - s.start) + s.text.length);
  out.set(buf.subarray(0, s.start));
  out.set(s.text, s.start);
  out.set(buf.subarray(s.end), s.start + s.text.length);
  return out;
};

/** A repeatable source of numbers, so a failure names its seed. */
function rng(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return n === 0 ? 0 : ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

const PIECES = ['a', 'aa', 'b', '\n', '\r\n', '\r', 'é', 'è', '日', '\u{1f600}', ' ', ''];
const stray = (r: (n: number) => number): Uint8Array => new Uint8Array([[0x80], [0xff], [0xc3], [0xe6, 0x97]][r(4)]!);
const someBytes = (r: (n: number) => number, n: number): Uint8Array => {
  const parts: Uint8Array[] = [];
  for (let i = 0; i < n; i++) parts.push(r(12) === 0 ? stray(r) : bytes(PIECES[r(PIECES.length)]!));
  return new Uint8Array(parts.flatMap((p) => [...p]));
};

function checkShape(patch: Patch, disk: Uint8Array): void {
  assert.ok(fits(patch, disk.length), JSON.stringify(patch.map((p) => [p.from, p.to])));
}

test('one word at each end of a file is two places, and undoing one leaves the other', () => {
  const disk = bytes('one two three four');
  let patch = thenOne(NOTHING, disk, { start: 0, end: 3, text: bytes('ONE') });
  patch = thenOne(patch, disk, { start: 14, end: 18, text: bytes('fourth') });
  assert.equal(dec.decode(over(patch, disk)), 'ONE two three fourth');
  assert.deepEqual(patch.map((p) => [p.from, p.to]), [[0, 3], [18, 18]]);
  patch = thenOne(patch, disk, { start: 0, end: 3, text: bytes('one') });
  assert.equal(patch.length, 1);
  patch = thenOne(patch, disk, { start: 18, end: 20, text: bytes('') });
  assert.deepEqual(patch, []);
});

test('typing on inside a place, and across two, keeps one place of the joined text', () => {
  const disk = bytes('abcdef');
  let patch = thenOne(NOTHING, disk, { start: 1, end: 2, text: bytes('XY') });
  patch = thenOne(patch, disk, { start: 2, end: 2, text: bytes('-') });
  assert.equal(dec.decode(over(patch, disk)), 'aX-Ycdef');
  patch = thenOne(patch, disk, { start: 6, end: 7, text: bytes('E') });
  assert.equal(patch.length, 2);
  patch = thenOne(patch, disk, { start: 3, end: 7, text: bytes('?') });
  assert.equal(dec.decode(over(patch, disk)), 'aX-?f');
  assert.equal(patch.length, 1);
});

test('a place keeps whole characters: one byte of a letter changed is the letter', () => {
  const disk = bytes('caf\u00e9s');
  const patch = thenOne(NOTHING, disk, { start: 3, end: 5, text: bytes('\u00e8') });
  assert.deepEqual(patch.map((p) => [p.from, p.to, dec.decode(p.text)]), [[3, 5, '\u00e8']]);
});

test('random splices, undos, redos and saves: the places over the disk are the document, byte for byte, at each step', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const r = rng(seed);
    const bom = r(5) === 0 ? new Uint8Array([0xef, 0xbb, 0xbf]) : new Uint8Array(0);
    let disk: Uint8Array = new Uint8Array([...bom, ...someBytes(r, r(30))]);
    let buf = disk;
    let patch: Patch = NOTHING;
    const past: { start: number; before: Uint8Array; after: Uint8Array }[] = [];
    const future: typeof past = [];
    const step = (s: Splice): void => {
      patch = thenOne(patch, disk, s);
      buf = applied(buf, s);
    };
    for (let n = 0; n < 40; n++) {
      const what = r(10);
      if (what < 6) {
        const start = r(buf.length + 1);
        const end = Math.min(buf.length, start + r(6));
        const text = someBytes(r, r(4));
        past.push({ start, before: buf.slice(start, end), after: text });
        future.length = 0;
        step({ start, end, text });
      } else if (what < 8) {
        const e = past.pop();
        if (e) {
          future.push(e);
          step({ start: e.start, end: e.start + e.after.length, text: e.before });
        }
      } else if (what < 9) {
        const e = future.pop();
        if (e) {
          past.push(e);
          step({ start: e.start, end: e.start + e.before.length, text: e.after });
        }
      } else if (r(3) === 0) {
        disk = buf;
        patch = NOTHING;
      }
      checkShape(patch, disk);
      assert.deepEqual(over(patch, disk), buf, `seed ${seed}, step ${n}`);
      assert.equal(lengthOver(patch, disk), buf.length);
      assert.equal(givesDisk(patch, disk), Buffer.compare(buf, disk) === 0, `seed ${seed}, step ${n}`);
      const one = asOne(patch, disk);
      if (one) {
        assert.deepEqual(over([one], disk), buf);
        const whole = wholeCharacters(one, disk);
        assert.deepEqual(over([whole], disk), buf);
        assert.ok(whole.from === 0 || whole.from === disk.length || (disk[whole.from]! & 0xc0) !== 0x80);
      }
    }
  }
});

test('many splices of one change, folded in at once, are what they give one after another', () => {
  for (let seed = 1; seed <= 600; seed++) {
    const r = rng(seed * 7919);
    const disk = someBytes(r, 10 + r(30));
    let patch: Patch = NOTHING;
    let buf = disk;
    for (let round = 0; round < 6; round++) {
      const splices: Splice[] = [];
      let at = r(4);
      while (at <= buf.length && splices.length < 6) {
        const end = Math.min(buf.length, at + r(5));
        splices.push({ start: at, end, text: someBytes(r, r(3)) });
        at = end + 1 + r(6);
      }
      patch = thenAll(patch, disk, splices);
      for (const s of [...splices].reverse()) buf = applied(buf, s);
      checkShape(patch, disk);
      assert.deepEqual(over(patch, disk), buf, `seed ${seed}, round ${round}`);
    }
  }
});

test('a replace over a whole file is a bounded list, and still the document', () => {
  const disk = bytes('a b '.repeat(20_000));
  const splices: Splice[] = [];
  for (let i = 0; i < 20_000; i++) splices.push({ start: i * 4, end: i * 4 + 1, text: bytes('xx') });
  const patch = thenAll(NOTHING, disk, splices);
  assert.ok(patch.length <= MAX_PLACES);
  assert.equal(dec.decode(over(patch, disk)), 'xx b '.repeat(20_000));
});

test('a splice into a 5 MB file costs what it costs in a 50 KB one', () => {
  const run = (size: number): number => {
    const disk = new Uint8Array(size).fill(0x61);
    let patch: Patch = NOTHING;
    const t0 = performance.now();
    for (let i = 0; i < 4_000; i++) {
      const at = (i % 50) * Math.floor(size / 50) + (i % 7);
      patch = thenOne(patch, disk, { start: at, end: at, text: new Uint8Array([0x62]) });
    }
    return performance.now() - t0;
  };
  run(50_000);
  const small = Math.min(run(50_000), run(50_000), run(50_000));
  const big = Math.min(run(5_000_000), run(5_000_000), run(5_000_000));
  // A hundred times the file: room for noise, none for a pass over it.
  assert.ok(big < small * 5 + 20, `50 KB ${small.toFixed(1)} ms, 5 MB ${big.toFixed(1)} ms`);
});

test('places that could not be over a file of that size do not fit', () => {
  const t = new Uint8Array(0);
  assert.ok(fits([{ from: 0, to: 2, text: t }, { from: 3, to: 3, text: t }], 3));
  assert.ok(!fits([{ from: 0, to: 2, text: t }, { from: 2, to: 3, text: t }], 3));
  assert.ok(!fits([{ from: 0, to: 4, text: t }], 3));
  assert.ok(!fits([{ from: 2, to: 1, text: t }], 3));
  assert.ok(!fits([{ from: 0.5, to: 1, text: t }], 3));
});
