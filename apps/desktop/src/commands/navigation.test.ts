import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { AppHandle } from '../app.ts';
import { setAppHandle } from './app-handle.ts';
import { navigationCommands } from './navigation.ts';

function run(id: string): Promise<void> | void {
  return navigationCommands().find((c) => c.id === id)!.run({} as never);
}

Object.assign(globalThis, { document: { getElementById: () => null }, HTMLDialogElement: class {} });

test('the back and forward keys step the focused pane through the history the head buttons use', async () => {
  const steps: Array<[number, number]> = [];
  setAppHandle({
    frame: () => ({ tabs: { model: { focused: 2 }, step: async (slot: number, dir: number) => void steps.push([slot, dir]) } }),
  } as unknown as AppHandle);
  await run('nav.back');
  await run('nav.forward');
  assert.deepEqual(steps, [[2, -1], [2, 1]]);
});
