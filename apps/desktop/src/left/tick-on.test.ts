// Shift+J and Shift+K held in a list with ticks: every row on the way is ticked once, and the last one stays so.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { tickOn } from './frame.ts';

/** A list of `n` rows with the cursor on `at`, hearing keys after the window's own listeners, as the drawer does. */
function list(n: number, at: number) {
  const ticks = Array.from({ length: n }, () => 0);
  let cur = at;
  const press = (key: 'J' | 'K', repeat: boolean): void => {
    const e = Object.assign(new Event('keydown', { cancelable: true }), { key, repeat });
    window.dispatchEvent(e);
    if (e.defaultPrevented) return;
    const by = key === 'J' ? 1 : -1;
    const row = cur;
    tickOn(e, row === (by > 0 ? n - 1 : 0), () => void ticks[row]!++, () => {
      cur = Math.max(0, Math.min(n - 1, cur + by));
    });
  };
  return {
    ticks,
    cursor: () => cur,
    hold(key: 'J' | 'K', repeats: number): void {
      press(key, false);
      for (let i = 0; i < repeats; i++) press(key, true);
    },
    release: (key: 'J' | 'K') => void window.dispatchEvent(Object.assign(new Event('keyup'), { key })),
  };
}

const had = Object.getOwnPropertyDescriptor(globalThis, 'window');
beforeEach(() => Object.defineProperty(globalThis, 'window', { value: new EventTarget(), configurable: true }));
afterEach(() => {
  if (had) Object.defineProperty(globalThis, 'window', had);
  else Reflect.deleteProperty(globalThis, 'window');
});

for (const [key, end, name] of [['J', 3, 'last'], ['K', 0, 'first']] as const) {
  test(`Shift+${key} held on the ${name} row ticks it once, and a fresh press toggles it`, () => {
    const l = list(4, end);
    // An even number of keydowns: without the hold ended, the row is left as it began.
    l.hold(key, 7);
    assert.equal(l.ticks[end], 1);
    l.release(key);
    l.hold(key, 0);
    assert.equal(l.ticks[end], 2);
    l.release(key);
  });

  test(`Shift+${key} held from the other end ticks every row once and stays on the ${name}`, () => {
    const l = list(4, 3 - end);
    l.hold(key, 9);
    assert.deepEqual(l.ticks, [1, 1, 1, 1]);
    assert.equal(l.cursor(), end);
    l.release(key);
  });
}

test('through the middle a held key goes on ticking', () => {
  const l = list(6, 1);
  l.hold('J', 2);
  assert.deepEqual(l.ticks, [0, 1, 1, 1, 0, 0]);
  assert.equal(l.cursor(), 4);
});
