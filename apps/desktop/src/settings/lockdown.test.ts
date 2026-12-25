// Lockdown's row in Settings: the switch shows what config.toml says, the line beside it what is so until Marxy closes.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { LockdownState } from '@marxy/shell-api';
import { lockdownSays, lockdownShownOn } from './lockdown.ts';

test('the switch is what the file says, and the line says so where Lockdown is still on without it', () => {
  const row = (why: LockdownState['why'], asked: boolean) => ({ why, asked, unparseable: false });
  assert.deepEqual([lockdownShownOn(row(null, false)), lockdownSays(row(null, false))], [false, null]);
  assert.deepEqual([lockdownShownOn(row('set', true)), lockdownSays(row('set', true))], [true, null]);
  assert.equal(lockdownShownOn(row('set', false)), false);
  assert.match(lockdownSays(row('set', false))!, /Still on until Marxy closes\. Off from the next start/);
  assert.equal(lockdownShownOn(row('unreadable', false)), false);
  assert.match(lockdownSays(row('unreadable', false))!, /Still on until Marxy closes: config\.toml could not be read/);
});

test('a config.toml that cannot be read shows Lockdown as it is, and says the next start has it on', () => {
  const row = (why: LockdownState['why']) => ({ why, asked: false, unparseable: true });
  assert.equal(lockdownShownOn(row('unreadable')), true);
  assert.match(lockdownSays(row('unreadable'))!, /^On, and on at each start until config\.toml can be read/);
  assert.equal(lockdownShownOn(row(null)), false);
  assert.match(lockdownSays(row(null))!, /starts with Lockdown on while config\.toml cannot be read/);
});
