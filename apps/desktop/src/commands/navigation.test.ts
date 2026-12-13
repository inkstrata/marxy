import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { AppHandle } from '../app.ts';
import { setAppHandle } from './app-handle.ts';
import { navigationCommands } from './navigation.ts';

function run(id: string): Promise<void> | void {
  return navigationCommands().find((c) => c.id === id)!.run({} as never);
}

const doc: { getElementById: () => null; activeElement: unknown } = { getElementById: () => null, activeElement: null };
Object.assign(globalThis, { document: doc, HTMLDialogElement: class {} });

test('the back and forward keys step the focused pane through the history the head buttons use', async () => {
  const steps: Array<[number, number]> = [];
  setAppHandle({
    frame: () => ({ tabs: { model: { focused: 2 }, step: async (slot: number, dir: number) => void steps.push([slot, dir]) } }),
  } as unknown as AppHandle);
  await run('nav.back');
  await run('nav.forward');
  assert.deepEqual(steps, [[2, -1], [2, 1]]);
});

test('the history keys work on a page with no document, and still belong to a focused editor', () => {
  setAppHandle({ openDocument: () => null, panes: () => ({ focused: { path: () => null } }) } as unknown as AppHandle);
  const back = navigationCommands().find((c) => c.id === 'nav.back')!;
  doc.activeElement = null;
  assert.equal(back.when?.({} as never), true);
  doc.activeElement = { tagName: 'TEXTAREA', closest: () => null };
  assert.equal(back.when?.({} as never), false);
  doc.activeElement = { tagName: 'DIV', closest: (sel: string) => (sel === '.marxy-pbar' ? {} : null) };
  assert.equal(back.when?.({} as never), false, 'a focused part tab keeps Alt+Arrow');
  doc.activeElement = null;
});
