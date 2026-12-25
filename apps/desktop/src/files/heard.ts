// A rename heard for a file no watch of its own can follow: a tab behind the others whose document has gone, one put back
// at launch and not shown yet, a picture's, and one still held that moved to another folder. A file a pane shows, or a held
// one renamed within its folder, has a watch of its own, which follows it (`document/live-reload.ts`,
// `document/open-viewer.ts`); nothing watches for the rest, so every watch the window does have (the folders of the documents
// it holds, the project trees) passes on what it hears, and this takes the tab to the new name through `files/moved.ts`.
//
// No folder is watched for a tab's sake: on Windows an open watch stops every other program from renaming the folders above
// it, and 48 tabs would hold 48 folders. What no watch hears is not followed, and the tab says nothing is at its path.
//
// Only a rename is followed, which the shell says when the very file (its id on the volume) has another name. A file gone and
// another come is never one, however alike the two.
import type { FileStat, WatchEvent } from '@marxy/shell-api';
import { remap } from './moved.ts';

export interface HeardDeps {
  readonly shell: {
    stat(path: string): Promise<FileStat | null>;
    markOpened?(path: string): Promise<void>;
  };
  /** Whether `path`, renamed to `to`, is followed by a watch of its own: a pane shows it, or a store's watch can hear that rename. */
  held(path: string, to: string): boolean;
  move(from: string, to: string): Promise<unknown>;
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
  const loose = (path: string): string => path.replace(/\\/g, '/').toLowerCase();
  const tabNames = (): Set<string> => new Set(list().map(loose));
  const tabOf = (from: string, to: string): string | undefined => list().find((tab) => remap({ from, to, folder: false }, tab) !== null);

  async function follow(from: string, to: string): Promise<void> {
    // Two watches can hear one rename: the first has taken the tab to its new name by the time the second is read.
    const tab = tabOf(from, to);
    if (tab === undefined || deps.held(tab, to)) return;
    // An editor that moves the file aside and writes it afresh has a file at the old name again: that is the reader's. A
    // change of case only finds the same file under both names.
    if (from.toLowerCase() !== to.toLowerCase() && (await deps.shell.stat(from)) !== null) return;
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
        // A checkout can rename thousands: what is no tab's is passed over at once.
        let names = tabNames();
        for (const { path, to } of renames) {
          if (!names.has(loose(path))) continue;
          // Whether the old name is empty could not be learned: the tab stays where it is.
          await follow(path, to!).catch((e: unknown) => console.warn(`marxy: ${path} was not followed to ${to}: ${String(e)}`));
          names = tabNames();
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
