// When the folders on the column page are looked at again.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { BEAT_MS, lookAgain, restAfter } from './again.ts';

/** A window whose front the test decides. */
function windowOf(): { win: Window; front: boolean; focus(): void } {
  const target = new EventTarget();
  const w = { front: true, focus: () => void target.dispatchEvent(new Event('focus')), win: null as unknown as Window };
  w.win = Object.assign(target, { document: { hasFocus: () => w.front } }) as unknown as Window;
  return w;
}
/** Lets the promises of a look that has ended run their course. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

test('a look follows each beat in front, none behind, one at once on coming back, and none after the page goes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const w = windowOf();
  const life = new AbortController();
  const looks: boolean[] = [];
  lookAgain(w.win, async (front) => void looks.push(front), life.signal);
  assert.deepEqual(looks, [], 'the page has just listed its folders');
  t.mock.timers.tick(BEAT_MS);
  await settle();
  assert.deepEqual(looks, [false]);
  w.front = false;
  for (let i = 0; i < 5; i++) {
    t.mock.timers.tick(BEAT_MS);
    await settle();
  }
  assert.deepEqual(looks, [false], 'nothing is looked at while another window is in front');
  w.front = true;
  w.focus();
  await settle();
  assert.deepEqual(looks, [false, true], 'back in front, at once');
  life.abort();
  w.focus();
  t.mock.timers.tick(BEAT_MS * 5);
  await settle();
  assert.equal(looks.length, 2);
});

test('a look that hangs is not joined by another, and one that fails does not end the beat', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'warn', () => {});
  const w = windowOf();
  const life = new AbortController();
  let fail: (e: Error) => void = () => {};
  let looks = 0;
  lookAgain(w.win, () => { looks++; return new Promise((_, reject) => { fail = reject; }); }, life.signal);
  t.mock.timers.tick(BEAT_MS);
  w.focus();
  t.mock.timers.tick(BEAT_MS * 5);
  await settle();
  assert.equal(looks, 1);
  fail(new Error('the disk went'));
  await settle();
  t.mock.timers.tick(BEAT_MS);
  assert.equal(looks, 2);
  life.abort();
});

test('a slow disk rests ten times as long as it took, never less than a beat and never past half a minute', () => {
  assert.deepEqual([0, 100, 500, 60_000].map(restAfter), [BEAT_MS, BEAT_MS, 5000, 30_000]);
});
