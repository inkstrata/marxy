// Where a problem with one of Marxy's own state files is said: in the app, once. `position/state-file.ts` reports a file
// set aside and a write the folder refuses; by default that goes to the console, which the reader never sees. Boot points
// it at the notice area (`sayStateProblemsInApp`).
//
// A write still refused when the window closes cannot be relied on to be seen: the window is going. So a problem said
// during the close flush is also kept in the page's own storage (not the data folder, which is what refused) and said at
// the next launch (`sayPendingStateProblems`).
import { setStateReporter } from '@marxy/core/src/position/state-file.ts';
import { notify, type NoticeInput } from './index.ts';

type Say = (notice: NoticeInput) => unknown;

const PENDING_KEY = 'marxy:state-problems-at-close';
let closing = false;

interface KeptStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const storage = (): KeptStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : (localStorage as KeptStorage);
  } catch {
    return null;
  }
};

function keep(text: string): void {
  const s = storage();
  if (!s) return;
  try {
    const was = JSON.parse(s.getItem(PENDING_KEY) ?? '[]') as unknown;
    const list = Array.isArray(was) ? was.filter((t): t is string => typeof t === 'string') : [];
    if (!list.includes(text)) list.push(text);
    s.setItem(PENDING_KEY, JSON.stringify(list.slice(-5)));
  } catch {
    // Nowhere to keep it: the notice below is all there is.
  }
}

/** The window is closing: a problem said from now on is kept for the next launch as well as said now. */
export function markStateClosing(): void {
  closing = true;
}

/** Boot: a problem with a state file is a notice in the app. */
export function sayStateProblemsInApp(say: Say = notify): void {
  closing = false;
  setStateReporter((text) => {
    if (closing) keep(text);
    try {
      say({ kind: 'error', text });
    } catch {
      // No page to say it in (not yet drawn): the console still has it.
      console.warn(`marxy: ${text}`);
    }
  });
}

/** Launch: what a close could not write last time, said now, once. */
export function sayPendingStateProblems(say: Say = notify): void {
  const s = storage();
  if (!s) return;
  let list: string[] = [];
  try {
    const was = JSON.parse(s.getItem(PENDING_KEY) ?? '[]') as unknown;
    if (Array.isArray(was)) list = was.filter((t): t is string => typeof t === 'string');
    s.removeItem(PENDING_KEY);
  } catch {
    // Not a list we wrote: it would be read again every launch, so it goes.
    try {
      s.removeItem(PENDING_KEY);
    } catch {
      // Nothing more to do.
    }
    return;
  }
  for (const text of list) say({ kind: 'error', text: `When the window last closed: ${text}` });
}
