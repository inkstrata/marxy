// The glance asked again while a file is still opening: which shows run, and what stays in the Side.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { glanceAsks } from './glance-asks.ts';

/** A Side whose opens end when the test says so: `begun` holds each file whose show ran, `side` what the Side shows. */
function sideOf() {
  const begun: string[] = [];
  const ends = new Map<string, { end(shown?: boolean): void; fail(): void }>();
  let side: string | null = null;
  const asks = glanceAsks((path) => side === path);
  return {
    begun,
    side: () => side,
    show: (path: string) =>
      asks.show(path, () => {
        begun.push(path);
        return new Promise<boolean>((resolve, reject) => {
          ends.set(path, { end: (shown = true) => { if (shown) side = path; resolve(shown); }, fail: () => reject(new Error(`${path} would not open`)) });
        });
      }),
    close: () => asks.close(async () => { begun.push('close'); side = null; }),
    /** Ends the show of `path` that is under way, once it has begun, and lets what follows it begin. */
    async end(path: string, how: 'shown' | 'refused' | 'fails' = 'shown') {
      await settle();
      const e = ends.get(path);
      assert.ok(e, `the show of ${path} has begun`);
      ends.delete(path);
      if (how === 'fails') e.fail();
      else e.end(how === 'shown');
      await settle();
    },
  };
}
/** Lets every promise that can run its course do so. */
const settle = (): Promise<void> => new Promise((done) => { setImmediate(done); });

test('back on the file that is still opening: it stays, and the one passed over is never opened', async () => {
  const s = sideOf();
  const all = [s.show('c')];
  await settle();
  all.push(s.show('y'), s.show('c'));
  await s.end('c');
  assert.deepEqual(s.begun, ['c']);
  assert.equal(s.side(), 'c');
  assert.deepEqual(await Promise.all(all), [true, true, true], 'a file passed over was not refused');
});

test('of many files rested on while one opens, only the last is opened', async () => {
  const s = sideOf();
  void s.show('0');
  await settle();
  for (let i = 1; i <= 500; i++) void s.show(String(i));
  await s.end('0');
  await s.end('500');
  assert.deepEqual(s.begun, ['0', '500']);
  assert.equal(s.side(), '500');
});

test('a file asked for twice while it opens is opened once, and again only when another is on screen', async () => {
  const s = sideOf();
  void s.show('c');
  void s.show('c');
  await s.end('c');
  assert.equal(await s.show('c'), true);
  assert.deepEqual(s.begun, ['c']);
  void s.show('y');
  await s.end('y');
  void s.show('c');
  await s.end('c');
  assert.deepEqual(s.begun, ['c', 'y', 'c']);
});

for (const how of ['refused', 'fails'] as const) {
  test(`a show that ${how === 'fails' ? how : 'is refused'} has ended: the next file opens, and so does the same one asked for again`, async () => {
    const s = sideOf();
    const first = s.show('c').catch((e: Error) => e.message);
    await settle();
    const next = s.show('y');
    await s.end('c', how);
    assert.equal(await first, how === 'fails' ? 'c would not open' : false, 'the answer is the show’s own');
    await s.end('y');
    assert.equal(await next, true);
    const again = s.show('c').catch(() => null);
    await s.end('c', how);
    await again;
    void s.show('c').catch(() => null);
    await s.end('c');
    assert.deepEqual(s.begun, ['c', 'y', 'c', 'c']);
    assert.equal(s.side(), 'c');
  });
}

test('closed while a file opens and asked for again at once: it is closed, then opened', async () => {
  const s = sideOf();
  void s.show('c');
  await settle();
  void s.show('y');
  void s.close();
  void s.show('c');
  await s.end('c');
  await s.end('c');
  assert.deepEqual(s.begun, ['c', 'close', 'c'], 'the file that waited before the close is not opened for it');
  assert.equal(s.side(), 'c');
});

test('closed while files wait: nothing opens after it', async () => {
  const s = sideOf();
  void s.show('c');
  await settle();
  void s.show('y');
  void s.close();
  await s.end('c');
  assert.deepEqual(s.begun, ['c', 'close']);
  assert.equal(s.side(), null);
});
