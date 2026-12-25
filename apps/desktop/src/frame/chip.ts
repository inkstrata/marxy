// A chip in a pane's head, and the command its press runs there.
import type { AppHandle } from '../app-types.ts';
import { answers, type Command } from '../commands/registry.ts';
import { buildAppContext } from '../selection/bind.ts';
import type { FramePane } from './types.ts';

export function chip(kind: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'marxy-head-chip';
  b.setAttribute('data-marxy-chip', kind);
  b.hidden = true;
  // A press in the head never takes focus or the selection from the page.
  b.addEventListener('mousedown', (e) => e.preventDefault());
  return b;
}

/** Runs registry command `id` in `pane`, as its key would there. */
export function runIn(handle: AppHandle, pane: FramePane, id: string): void {
  const panes = handle.panes();
  if (panes.focused !== pane) panes.focus(pane);
  const command = (handle.commands() as readonly Command[]).find((c) => c.id === id);
  const ctx = buildAppContext(handle);
  if (command && answers(command, ctx)) void Promise.resolve(command.run(ctx)).catch((e: unknown) => console.warn(`marxy: ${id} failed`, e));
}
