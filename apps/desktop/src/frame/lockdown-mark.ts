// The mark that says Lockdown is on, in the window's frame for as long as it is: at the right end of the tab row, and at the
// foot of the page where the frame is folded or the window full screen. A press opens Settings, which says what it stops.
import type { AppHandle } from '../app-types.ts';
import { onLockdown } from '../lockdown.ts';
import { runCommand } from './branches/run.ts';
import { icon } from './icons.ts';

export interface LockdownMark {
  readonly el: HTMLButtonElement;
  /** Puts the mark at the end of `home`: the tab row, or <body> where the row is not shown. */
  place(home: HTMLElement): void;
  destroy(): void;
}

/** `changed` is called when Lockdown comes on: the frame is laid out again, and the tabs leave the mark its room. */
export function mountLockdownMark(handle: AppHandle, changed: () => void): LockdownMark {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'marxy-lockdown';
  el.title = 'Lockdown is on: Marxy keeps to the file it shows. Settings says what that stops.';
  const word = document.createElement('span');
  word.textContent = 'Lockdown';
  el.append(icon('lock'), word);
  // A press takes neither focus nor the selection from the page.
  el.addEventListener('mousedown', (e) => e.preventDefault());
  el.addEventListener('click', () => void runCommand(handle, 'view.settings'));
  const sync = (): void => {
    el.hidden = handle.shell.lockdown.why === null;
  };
  sync();
  const off = onLockdown(() => {
    sync();
    changed();
  });
  return {
    el,
    place(home) {
      if (el.parentElement !== home) home.append(el);
    },
    destroy() {
      off();
      el.remove();
    },
  };
}
