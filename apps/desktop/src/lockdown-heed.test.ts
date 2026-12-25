// A config.toml read again while the app runs turns Lockdown on, and never off.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { LockdownState } from '@marxy/shell-api';
import { heedLockdown } from './lockdown-heed.ts';

test('a file read again that asks for Lockdown turns it on once; one that no longer asks turns nothing off', () => {
  let asked = 0;
  const lockdown: { why: LockdownState['why'] } = { why: null };
  const shell = {
    lockdown,
    lockDown: async () => {
      asked += 1;
      lockdown.why = 'set';
    },
  };
  heedLockdown(shell, { lockdown: false });
  assert.equal(asked, 0);
  heedLockdown(shell, { lockdown: true });
  heedLockdown(shell, { lockdown: true });
  heedLockdown(shell, { lockdown: false });
  assert.deepEqual([asked, lockdown.why], [1, 'set']);
});
