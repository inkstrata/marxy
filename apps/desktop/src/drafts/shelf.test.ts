import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createShelf, DRAFTS_BYTES, DRAFT_NUMBERS, isDraftName, type ShelfShell, type Slot } from './shelf.ts';

const DATA = '/data';
const enc = new TextEncoder();
const refused = (code: string): Error => Object.assign(new Error(code), { code });

/** A folder with the shell's rules: whole writes, `changed` and `exists`; `fail` is asked before each write. */
function folder() {
  const files = new Map<string, Uint8Array>();
  const state = { fail: null as null | ((path: string) => string | null), writes: 0 };
  const guard = (path: string): void => {
    state.writes++;
    const code = state.fail?.(path);
    if (code) throw refused(code);
  };
  const shell: ShelfShell = {
    async readDir() {
      return [...files].map(([path, bytes]) => ({ path, size: bytes.length, isDir: false }));
    },
    async peekFile(path) {
      const bytes = files.get(path);
      if (!bytes) throw refused('not-found');
      return bytes.slice();
    },
    async writeFileAtomic(path, bytes, expected) {
      guard(path);
      const there = files.get(path);
      if (there && expected && Buffer.compare(there, expected) !== 0) throw refused('changed');
      files.set(path, bytes.slice());
    },
    async writeFileNew(path, bytes) {
      guard(path);
      if (files.has(path)) throw refused('exists');
      files.set(path, bytes.slice());
    },
  };
  return { files, state, shell, shelf: () => createShelf(shell, async () => `${DATA}/`) };
}

const text = (files: Map<string, Uint8Array>, number: string): string | null => {
  const bytes = files.get(`${DATA}/draft-${number}`);
  return bytes ? Buffer.from(bytes).toString() : null;
};

async function kept(put: ReturnType<ReturnType<typeof createShelf>['put']>): Promise<Slot> {
  const r = await put;
  assert.equal(r.result, 'kept');
  return (r as { slot: Slot }).slot;
}

test('a draft is written over in its own file, emptied when done, and the empty number is used again', async () => {
  const { files, shelf } = folder();
  const s = shelf();
  const a = await kept(s.put(null, enc.encode('a1')));
  const b = await kept(s.put(null, enc.encode('b1')));
  assert.deepEqual([a.number, b.number], [1, 2]);
  const a2 = await kept(s.put(a, enc.encode('a2')));
  assert.equal(a2.number, 1);
  assert.equal(text(files, '01'), 'a2');
  assert.equal((await s.empty(a2)).result, 'emptied');
  assert.equal(text(files, '01'), '');
  assert.equal((await kept(s.put(null, enc.encode('c1')))).number, 1);
  assert.equal(files.size, 2);
});

test('the number of a draft that waits from an earlier start is never taken', async () => {
  const { files, shelf } = folder();
  files.set(`${DATA}/draft-01`, enc.encode('waiting'));
  files.set(`${DATA}/draft-02`, new Uint8Array(0));
  const s = shelf();
  assert.equal((await kept(s.put(null, enc.encode('new')))).number, 2);
  assert.equal(text(files, '01'), 'waiting');
  const read = await s.read();
  assert.deepEqual(read.drafts.map((d) => d.number), [1, 2]);
});

test('written again only where it is: a draft another copy has changed is left, and no other number is taken for it', async () => {
  const { files, shelf } = folder();
  const s = shelf();
  const a = await kept(s.put(null, enc.encode('a1')));
  const again = await s.rewrite(a, enc.encode('a2'));
  assert.equal(again.result, 'kept');
  assert.equal(text(files, '01'), 'a2');
  assert.equal((await s.rewrite(a, enc.encode('a3'))).result, 'changed');
  assert.equal(text(files, '01'), 'a2');
  assert.equal(files.size, 1);
});

test('a write that fails or is refused at any step leaves the last whole draft', async () => {
  const { files, state, shelf } = folder();
  const s = shelf();
  const a = await kept(s.put(null, enc.encode('whole')));
  for (const code of ['io', 'permission', 'disk-full']) {
    state.fail = () => code;
    assert.equal((await s.put(a, enc.encode('next'))).result, 'failed');
    assert.equal((await s.empty(a)).result, 'failed');
    assert.equal((await s.put(null, enc.encode('other'))).result, 'failed');
    assert.equal(text(files, '01'), 'whole');
  }
  state.fail = null;
  assert.equal((await kept(s.put(a, enc.encode('next')))).number, 1);
  assert.equal(text(files, '01'), 'next');
});

test('two shelves on one folder never write over each other, in any order', async () => {
  const { files, shelf } = folder();
  const one = shelf();
  const two = shelf();
  // Both have listed the folder while it was empty.
  await one.read();
  await two.read();
  const a = await kept(one.put(null, enc.encode('one')));
  const b = await kept(two.put(null, enc.encode('two')));
  assert.notEqual(a.number, b.number);
  // The second throws away what the first is still writing: the first leaves the empty file and goes on elsewhere.
  const seen = (await two.read()).drafts.find((d) => d.number === a.number)!;
  assert.equal((await two.empty(seen)).result, 'emptied');
  const c = await kept(two.put(null, enc.encode('three')));
  assert.equal(c.number, a.number);
  const again = await kept(one.put(a, enc.encode('one more')));
  assert.notEqual(again.number, a.number);
  assert.deepEqual([...files.values()].map((v) => Buffer.from(v).toString()).sort(), ['one more', 'three', 'two']);
  // And neither empties what is not its own any more.
  assert.equal((await one.empty(a)).result, 'changed');
  assert.equal(text(files, '01'), 'three');
});

test('no number left, or no room, keeps what is there and says so', async () => {
  const { files, shelf } = folder();
  for (let n = 1; n <= DRAFT_NUMBERS; n++) files.set(`${DATA}/draft-${String(n).padStart(2, '0')}`, enc.encode('x'));
  const s = shelf();
  assert.equal((await s.put(null, enc.encode('more'))).result, 'full');
  files.set(`${DATA}/draft-07`, new Uint8Array(0));
  assert.equal((await kept(s.put(null, enc.encode('more')))).number, 7);
  const big = folder();
  const t = big.shelf();
  const a = await kept(t.put(null, new Uint8Array(DRAFTS_BYTES - 10)));
  assert.equal((await t.put(null, new Uint8Array(11))).result, 'full');
  // Its own bytes do not count against what replaces them.
  assert.equal((await kept(t.put(a, new Uint8Array(DRAFTS_BYTES)))).number, 1);
});

test('only the two digits after draft- are the shelf\'s', () => {
  assert.deepEqual(['draft-01', 'draft-99', 'draft-00', 'draft-1', 'draft-001', 'draft-01.json', 'versions-01'].map(isDraftName), [true, true, false, false, false, false, false]);
});
