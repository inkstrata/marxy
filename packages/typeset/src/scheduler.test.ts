// The idle scheduler's fallback: with a `yieldTask` a chunk starts when that task resolves, not on a timer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { idleScheduler } from './scheduler.ts';

test('a chunk starts on the injected yield task, with the chunk budget', async () => {
  const calls: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const s = idleScheduler({
    yieldTask: () => {
      calls.push('yield');
      return gate;
    },
  });
  s.schedule((remaining) => calls.push(remaining() > 0 && remaining() <= 8 ? 'work' : 'bad budget'));
  assert.deepEqual(calls, ['yield']);
  release();
  await gate;
  await Promise.resolve();
  assert.deepEqual(calls, ['yield', 'work']);
});

test('after waits on a timer, then schedules through the yield task', async () => {
  let yields = 0;
  const s = idleScheduler({ yieldTask: () => (yields++, Promise.resolve()) });
  let ran = false;
  s.after!(5, () => (ran = true));
  assert.equal(yields, 0);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(yields, 1);
  assert.equal(ran, true);
});
