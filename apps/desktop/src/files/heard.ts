// A rename heard for a file. One a pane shows, or whose document is still held, has a watch of its own
// (`document/live-reload.ts`, `document/open-viewer.ts`), which hears its folder only: the file goes from it when it moves to
// another, and what happens in a folder just moved to, before the watch there has started, it never hears. A tab behind the
// others whose document has gone, one put back at launch and not shown yet, or a picture's, has none. So every watch the
// window does have (the folders of the documents it holds, the project trees) passes on what it hears, and this tells the
// page, which follows as it does for its own watch (a rename both heard is followed once), or takes the tab to the new name
// through `files/moved.ts`. A file with no tab that Marxy keeps something for (a pin, its line in Recent, a note) follows the
// same way, so a folder renamed inside a project takes along what was kept for each file in it: the watch reports them one by one.
//
// No folder is watched for a tab's sake: on Windows an open watch stops every other program from renaming the folders above
// it, and 48 tabs would hold 48 folders. What no watch hears is not followed, and the tab says nothing is at its path.
//
// Only a rename is followed, which the shell says when the very file (its id on the volume) has another name. A file gone and
// another come is never one, however alike the two: that one is only offered (`arrived.ts`).
import type { WatchEvent } from '@marxy/shell-api';
import { fileKey } from '@marxy/core';
import { remap } from './moved.ts';
import { stillThere, type Where, type WhereShell } from '../document/where.ts';

export interface HeardDeps {
  readonly shell: WhereShell;
  /**
   * Takes `path` to its new name in every pane that shows it and the document held for it, with what is typed there, if the
   * file is there; answers where it was found. Null when no pane shows it and no document held has a watch.
   */
  own?(path: string): ((to: string) => Promise<Where>) | null;
  move(from: string, to: string): Promise<unknown>;
  /** Every path something is kept under (`Moved.known`): a file with no tab keeps its pin and the rest too. */
  known?(): Iterable<string>;
}

export interface RenamesHeard {
  /** What a watch heard, whatever it watches for; settles once each rename in it has been followed or left. */
  hear(events: readonly WatchEvent[]): Promise<void>;
  /** The window's tabs, asked at each rename; returns what takes them away. */
  tabs(list: () => readonly string[]): () => void;
}

/** How long the old name of an open file is looked at again before the file is followed, twice: as long as a file missing is waited for (`document/live-reload.ts`). */
const NAME_BACK_MS = 50;

/** How long a new name a page did not find its file at is remembered, for a rename of it on from there: as long as the shell joins the two names of a move. */
const GONE_ON_MS = 5000;

const isRename = (e: WatchEvent): boolean => e.kind === 'renamed' && e.to !== undefined && e.to !== e.path;

export function createRenamesHeard(deps: HeardDeps): RenamesHeard {
  let list: () => readonly string[] = () => [];
  let queue: Promise<void> = Promise.resolve();
  const tabOf = (from: string, to: string): string | undefined => list().find((tab) => remap({ from, to, folder: false }, tab) !== null);

  /** Batches heard and not yet done with. */
  let waiting = 0;
  /** The names pages did not find their files at, each with the name the page is still on, the key of the name the file came from, and when. */
  const goneOn = new Map<string, { readonly at: string; readonly from: string; readonly when: number }>();

  async function follow(from: string, to: string): Promise<void> {
    // Two watches can hear one rename: the first has taken the tab to its new name by the time the second is read.
    const before = goneOn.get(fileKey(from));
    goneOn.delete(fileKey(from));
    const waits = before !== undefined && performance.now() - before.when < GONE_ON_MS ? before.at : undefined;
    const tab = waits ?? tabOf(from, to);
    const at = tab ?? from;
    // Back at the name the page never left: its own watch says the file is there again.
    if (at === to) return;
    // An editor that moves the file aside and writes it afresh has a file at the old name again: that is the reader's.
    let there = await stillThere(deps.shell, at, to);
    // It may write it a moment later, and the page would then show, and save to, the copy put aside.
    for (let i = 0; !there && i < 2 && deps.own?.(at); i++) {
      await new Promise((resolve) => setTimeout(resolve, NAME_BACK_MS));
      there = await stillThere(deps.shell, at, to);
    }
    const own = deps.own?.(at);
    if (own) {
      // The page looks once more, when nothing of its own is being written: it alone can say what is so there.
      if ((await own(to)) === 'lost') goneOn.set(fileKey(to), { at, from: fileKey(from), when: performance.now() });
      return;
    }
    if (there) return;
    // No tab, only what is kept for it (a pin, a line in Recent, a note): it is filed under the new name, and nothing is opened.
    if (tab === undefined) return void (await deps.move(from, to));
    // It is the file the reader has open, under its new name: theirs to open there.
    await deps.shell.markOpened(to).catch(() => undefined);
    // Shown while that was asked: its page takes it there. Gone from the row, or followed already: nothing is left to do.
    const shown = deps.own?.(at);
    if (shown) return void (await shown(to));
    if (tabOf(waits ?? from, to) !== undefined) await deps.move(waits ?? from, to);
  }

  return {
    hear(events) {
      if (!events.some(isRename) && goneOn.size === 0 && waiting === 0) return queue;
      waiting++;
      queue = queue.then(async () => {
        // A checkout can rename thousands: what Marxy knows nothing about is passed over at once.
        const names = new Set([...(deps.known?.() ?? []), ...list()].map(fileKey));
        for (const event of events) {
          const { path, to } = event;
          // Another file was made there: a rename of that one is not the page's.
          if (event.kind === 'created' && goneOn.size > 0) goneOn.delete(fileKey(path));
          if (!isRename(event) || to === undefined) continue;
          const key = fileKey(path);
          // Or was moved there. The page's own move, heard by a second watch, is no other file.
          if (goneOn.size > 0 && goneOn.get(fileKey(to))?.from !== key) goneOn.delete(fileKey(to));
          if (!names.has(key) && !goneOn.has(key)) continue;
          // Whether the old name is empty could not be learned: the tab stays where it is.
          await follow(path, to).catch((e: unknown) => console.warn(`marxy: ${path} was not followed to ${to}: ${String(e)}`));
          // What followed may be renamed again further on.
          names.add(fileKey(to));
        }
        waiting--;
      });
      return queue;
    },
    tabs(next) {
      list = next;
      return () => {
        if (list === next) list = () => [];
      };
    },
  };
}
