// The passes a page gets once it is wholly in (images, maths, diagrams, colour: startup/idle-work.ts), and over what. A
// page set whole gets them over the whole of it. After a change that replaced a few blocks in place the rest of the page
// has had them, so they are over the blocks that came in: over the page, an edit to one paragraph cost the grid pass and
// the layout of every block of the file, twice.

import type { ProgressiveMount } from '../render/progressive.ts';
import { whenIdle } from '../startup/idle-work.ts';

export interface DeferredPasses {
  /** A page is being set whole: nothing on it has had its passes. */
  pageSet(): void;
  /** Runs what is owed now: the whole page's passes, or those of the blocks that came in since. */
  run(file: string): Promise<void>;
  /** What is owed, `added` with it, at idle once `mount` is complete. An ask supersedes the ones before it that have not begun. */
  ask(mount: ProgressiveMount, file: string, added?: readonly HTMLElement[]): void;
}

export function createDeferredPasses(
  /** Runs the passes over `only`, or over the whole page. */
  passes: (file: string, only: readonly HTMLElement[] | undefined) => Promise<void>,
  /** Runs `fn` once `mount` is complete, unless another mount took its place. */
  afterComplete: (mount: ProgressiveMount, fn: () => Promise<void>) => Promise<void>,
): DeferredPasses {
  let owed: 'page' | Set<HTMLElement> = 'page';
  let asked = 0;
  const run = (file: string): Promise<void> => {
    const now = owed;
    owed = new Set();
    return passes(file, now === 'page' ? undefined : [...now].filter((el) => el.isConnected));
  };
  return {
    pageSet() {
      owed = 'page';
    },
    run,
    ask(mount, file, added = []) {
      if (owed !== 'page') for (const el of added) owed.add(el);
      const mine = ++asked;
      void afterComplete(mount, () => (mine === asked ? whenIdle(() => run(file)) : Promise.resolve()));
    },
  };
}
