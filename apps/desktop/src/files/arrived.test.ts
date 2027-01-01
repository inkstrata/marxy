// The new file offered for one that has gone (files/arrived.ts), over a made-up index and disk: which is, and which is not.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { IndexEntry } from '@marxy/core';
import type { IndexPatch } from '../index/service.ts';
import { BEFORE_MS, createArrivals, READ_BYTES, READ_FILES, REMEMBERED } from './arrived.ts';

const enc = (text: string): Uint8Array => new TextEncoder().encode(text);
const TEXT = enc('# Notes\n');

function setUp(opts: { shown?: string[]; size?: number } = {}) {
  const disk = new Map<string, Uint8Array>();
  const read: string[] = [];
  let publish!: (entries: readonly IndexEntry[], patch?: IndexPatch) => void;
  let clock = 1_000_000;
  const arrivals = createArrivals({
    index: { subscribe: (cb) => ((publish = cb), () => undefined) },
    holds: async (path, wanted) => {
      read.push(path);
      const bytes = disk.get(path);
      if (!bytes) throw new Error('held by another program');
      return Buffer.compare(bytes, wanted) === 0;
    },
    shown: (path) => opts.shown?.includes(path) === true,
    now: () => clock,
  });
  const entry = (path: string, root: string): IndexEntry => ({ path, root, title: path, headings: [], mtimeMs: 1, size: opts.size ?? disk.get(path)?.length ?? 0, kind: 'markdown' });
  /** Each of `paths` is written; `added` unless the root held it before. */
  const wrote = (paths: string[], bytes: Uint8Array, over: { root?: string; added?: boolean } = {}): void => {
    for (const path of paths) disk.set(path, bytes);
    publish([], { root: over.root ?? '/r', upserted: paths.map((path) => entry(path, over.root ?? '/r')), removed: [], ...(over.added === false ? {} : { added: paths }) });
  };
  const went = (path: string): void => publish([], { root: '/r', upserted: [], removed: [path] });
  return { arrivals, wrote, went, read, disk, now: () => clock, pass: (ms: number) => void (clock += ms), same: async (path = '/r/a.md', bytes = TEXT) => (await arrivals.same(path, bytes, clock))?.path ?? null };
}

test('the one new file with the bytes is found, whether it came before the other went or after, and called by its path in the project', async () => {
  const { arrivals, wrote, now } = setUp();
  const gone = now();
  wrote(['/r/sub/b.md'], TEXT);
  wrote(['/r/c.md'], enc('# Other\n'));
  assert.deepEqual(await arrivals.same('/r/a.md', TEXT, gone), { path: '/r/sub/b.md', name: 'sub/b.md' });
  assert.deepEqual(await arrivals.same('/elsewhere/a.md', TEXT, gone), { path: '/r/sub/b.md', name: '/r/sub/b.md' }, 'in another project it is named whole');
});

test('a second one takes the answer away, and its going gives it back; a file the project held before is neither', async () => {
  const { arrivals, wrote, went, same } = setUp();
  wrote(['/r/old.md'], TEXT, { added: false });
  assert.equal(await same(), null);
  let told = 0;
  const off = arrivals.onChange(() => told++);
  wrote(['/r/b.md'], TEXT);
  assert.equal(await same(), '/r/b.md');
  wrote(['/r/c.md'], TEXT);
  assert.equal(await same(), null);
  went('/r/c.md');
  assert.equal(await same(), '/r/b.md');
  wrote(['/r/b.md'], enc('# Notes, and more\n'), { added: false });
  assert.equal(await same(), null, 'written since');
  assert.equal(told, 4);
  off();
  wrote(['/r/d.md'], TEXT);
  assert.equal(told, 4);
});

test('a file that came long before, one a page shows, the lost file itself and an empty one are not offered', async () => {
  const early = setUp();
  early.wrote(['/r/b.md'], TEXT);
  early.pass(BEFORE_MS + 1);
  assert.equal(await early.same(), null);
  const shown = setUp({ shown: ['/r/b.md'] });
  shown.wrote(['/r/b.md'], TEXT);
  assert.equal(await shown.same(), null);
  const self = setUp();
  self.wrote(['/r/a.md'], TEXT);
  assert.equal(await self.same(), null);
  const empty = setUp();
  empty.wrote(['/r/b.md'], new Uint8Array());
  assert.equal(await empty.same('/r/a.md', new Uint8Array()), null);
});

test('only files of the size are read, and no answer is given when too much would be, when one cannot be, or when too many came', async () => {
  const sized = setUp();
  sized.wrote(['/r/b.md'], TEXT);
  sized.wrote(['/r/long.md'], enc('# Something longer\n'));
  await sized.same();
  assert.deepEqual(sized.read, ['/r/b.md']);

  const many = setUp();
  many.wrote(Array.from({ length: READ_FILES + 1 }, (_, i) => `/r/${i}.md`), TEXT);
  assert.equal(await many.same(), null);
  assert.deepEqual(many.read, []);

  const big = setUp({ size: READ_BYTES + 1 });
  big.wrote(['/r/b.bin'], TEXT);
  assert.equal(await big.same('/r/a.bin', new Uint8Array(READ_BYTES + 1)), null);
  assert.deepEqual(big.read, []);

  const held = setUp();
  held.wrote(['/r/b.md', '/r/c.md'], TEXT);
  held.disk.delete('/r/c.md');
  assert.equal(await held.same(), null, 'the one that could not be read may be the file too');

  const flood = setUp();
  flood.wrote(['/r/b.md'], TEXT);
  flood.wrote(Array.from({ length: REMEMBERED }, (_, i) => `/r/many/${i}.txt`), enc('x'));
  assert.equal(await flood.same(), null);
  flood.pass(BEFORE_MS + 1);
  flood.wrote(['/r/c.md'], TEXT);
  assert.equal(await flood.same(), '/r/c.md', 'and that passes');
});
