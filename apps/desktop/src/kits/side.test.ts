// The Side's one owner: one holder at a time, the earlier one gives the Side back in full before the next starts, and a
// holder that is not the one holding it cannot free it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppHandle } from '../app-types.ts';
import { sideOwnerOf, type SideHolder } from './side.ts';

const handle = (): AppHandle => ({}) as unknown as AppHandle;

function holder(id: string, log: string[], owner: ReturnType<typeof sideOwnerOf>): SideHolder {
  return {
    id,
    async give() {
      log.push(`${id} gives start`);
      await new Promise((r) => setTimeout(r, 5));
      owner.free(id);
      log.push(`${id} gives end`);
    },
  };
}

test('there is one owner for a handle, however many ask', () => {
  const h = handle();
  assert.equal(sideOwnerOf(h), sideOwnerOf(h));
  assert.notEqual(sideOwnerOf(h), sideOwnerOf(handle()));
});

test('a holder asking while another holds the Side has that one give it back first, to the end', async () => {
  const owner = sideOwnerOf(handle());
  const log: string[] = [];
  await owner.take(holder('glance', log, owner));
  assert.equal(owner.held(), 'glance');
  await owner.take(holder('look', log, owner));
  assert.deepEqual(log, ['glance gives start', 'glance gives end']);
  assert.equal(owner.held(), 'look');
});

test('the same holder asking again gives nothing back; freeing another holder’s Side changes nothing', async () => {
  const owner = sideOwnerOf(handle());
  const log: string[] = [];
  const a = holder('a', log, owner);
  await owner.take(a);
  await owner.take(a);
  owner.free('b');
  assert.deepEqual(log, []);
  assert.equal(owner.held(), 'a');
  owner.free('a');
  assert.equal(owner.held(), null);
});

test('two askers at once are served one after the other, each seeing the Side the one before left', async () => {
  const owner = sideOwnerOf(handle());
  const log: string[] = [];
  const first = owner.take(holder('a', log, owner));
  const second = owner.take(holder('b', log, owner));
  const third = owner.take(holder('c', log, owner));
  await Promise.all([first, second, third]);
  assert.deepEqual(log, ['a gives start', 'a gives end', 'b gives start', 'b gives end']);
  assert.equal(owner.held(), 'c');
});

test('a holder that throws as it gives the Side back is let go: the Side is not locked, and the next ask goes on', async () => {
  const owner = sideOwnerOf(handle());
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    await owner.take({ id: 'bad', give: () => Promise.reject(new Error('could not close')) });
    await owner.take({ id: 'look', give: async () => undefined });
    assert.equal(owner.held(), 'look');
    await owner.take({ id: 'glance', give: async () => undefined });
    assert.equal(owner.held(), 'glance');
  } finally {
    console.warn = warn;
  }
});

test('a holder renamed keeps the Side under its new name', async () => {
  const owner = sideOwnerOf(handle());
  await owner.take({ id: 'one', give: async () => undefined });
  owner.rename('one', 'two');
  assert.equal(owner.held(), 'two');
  owner.rename('nobody', 'three');
  assert.equal(owner.held(), 'two');
});
