// A rename heard for a file no watch of its own can follow: a tab behind the others whose document has gone, one put back
// at launch and not shown yet, a picture's, and one still held that moved to another folder. A file a pane shows, or a held
// one renamed within its folder, has a watch of its own, which follows it (`document/live-reload.ts`,
// `document/open-viewer.ts`); nothing watches for the rest, so every watch the window does have (the folders of the documents
// it holds, the project trees) passes on what it hears, and this takes the tab to the new name through `files/moved.ts`. A file with
// no tab that Marxy keeps something for (a pin, its line in Recent, a note) follows the same way, so a folder renamed inside a
// project takes along what was kept for each file in it: the watch reports them one by one.
//
// No folder is watched for a tab's sake: on Windows an open watch stops every other program from renaming the folders above
// it, and 48 tabs would hold 48 folders. What no watch hears is not followed, and the tab says nothing is at its path.
//
// Only a rename is followed, which the shell says when the very file (its id on the volume) has another name. A file gone and
// another come is never one, however alike the two.
import type { FileStat, WatchEvent } from '@marxy/shell-api';
import { fileKey, otherSpellings, sameFilePath } from '@marxy/core';
import { remap } from './moved.ts';

export interface HeardDeps {
  readonly shell: {
    stat(path: string): Promise<FileStat | null>;
    markOpened?(path: string): Promise<unknown>;
    realPath?(path: string): Promise<string>;
  };
  /** Whether `path`, renamed to `to`, is followed by a watch of its own: a pane shows it, or a store's watch can hear that rename. */
  held(path: string, to: string): boolean;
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

export function createRenamesHeard(deps: HeardDeps): RenamesHeard {
  let list: () => readonly string[] = () => [];
  let queue: Promise<void> = Promise.resolve();
  const tabOf = (from: string, to: string): string | undefined => list().find((tab) => remap({ from, to, folder: false }, tab) !== null);

  /** Whether the file at `from` is still, or again, there. A change of case only finds the renamed file under its old name too: the disk says which it is. */
  async function stillThere(from: string, to: string): Promise<boolean> {
    if ((await deps.shell.stat(from)) === null) return false;
    if (sameFilePath(from, to)) return false;
    if (otherSpellings(to, [from]).length === 0 || !deps.shell.realPath) return true;
    const [old, now] = await Promise.all([deps.shell.realPath(from), deps.shell.realPath(to)]);
    return old !== now;
  }

  async function follow(from: string, to: string): Promise<void> {
    // Two watches can hear one rename: the first has taken the tab to its new name by the time the second is read.
    const tab = tabOf(from, to);
    if (deps.held(tab ?? from, to)) return;
    // An editor that moves the file aside and writes it afresh has a file at the old name again: that is the reader's.
    if (await stillThere(from, to)) return;
    // No tab, only what is kept for it (a pin, a line in Recent, a note): it is filed under the new name, and nothing is opened.
    if (tab === undefined) return void (await deps.move(from, to));
    // It is the file the reader has open, under its new name: theirs to open there.
    await deps.shell.markOpened?.(to).catch(() => undefined);
    // Shown or read while that was asked: its own watch has it from here.
    if (tabOf(from, to) === undefined || deps.held(tab, to)) return;
    await deps.move(from, to);
  }

  return {
    hear(events) {
      const renames = events.filter((e) => e.kind === 'renamed' && e.to !== undefined && e.to !== e.path);
      if (renames.length === 0) return queue;
      queue = queue.then(async () => {
        // A checkout can rename thousands: what Marxy knows nothing about is passed over at once.
        const names = new Set([...(deps.known?.() ?? []), ...list()].map(fileKey));
        for (const { path, to } of renames) {
          if (!names.has(fileKey(path))) continue;
          // Whether the old name is empty could not be learned: the tab stays where it is.
          await follow(path, to!).catch((e: unknown) => console.warn(`marxy: ${path} was not followed to ${to}: ${String(e)}`));
          // What followed may be renamed again further on.
          names.add(fileKey(to!));
        }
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
