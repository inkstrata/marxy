// Where a file is after a watch said it was renamed: asked of the disk when the rename is about to be followed, since by then
// the old name may have a file again (an editor that moves the file aside and writes it afresh, a save of Marxy's own that was
// under way) and the file may have gone on from the new one. The one owner of that question, for a page in front
// (`live-reload.ts`, `open-viewer.ts`) and for a tab nothing holds (`files/heard.ts`).
import type { FileStat } from '@marxy/shell-api';
import { dirname, normalizePath, otherSpellings, sameFilePath } from '@marxy/core';

export interface WhereShell {
  stat(path: string): Promise<FileStat | null>;
  realPath(path: string): Promise<string>;
  markOpened(path: string): Promise<unknown>;
}

/** `moved`: at the new name. `stays`: the old name has a file, still or again. `lost`: at neither. */
export type Where = 'moved' | 'stays' | 'lost';

/** Whether `from` still, or again, has a file. A change of case only finds the renamed file under its old name too: the disk says which it is. */
export async function stillThere(shell: WhereShell, from: string, to: string): Promise<boolean> {
  if ((await shell.stat(from)) === null) return false;
  if (sameFilePath(from, to)) return false;
  if (otherSpellings(to, [from]).length === 0) return true;
  const [old, now] = await Promise.all([shell.realPath(from), shell.realPath(to)]);
  return old !== now;
}

/** Where the file the reader has open went; `lost` when the disk could not be asked, so a page stays. The new name is marked as theirs, to ask about, open and save there. */
export async function whereIs(shell: WhereShell, from: string, to: string): Promise<Where> {
  try {
    if (await stillThere(shell, from, to)) return 'stays';
    await shell.markOpened(to).catch(() => undefined);
    return (await shell.stat(to)) === null ? 'lost' : 'moved';
  } catch (e) {
    console.warn(`marxy: where ${from} went could not be learned: ${String(e)}`);
    return 'lost';
  }
}

/** Whether two paths are in one folder: a rename that a watch of that folder alone can hear whole. */
export const sameFolder = (a: string, b: string): boolean => sameFilePath(dirname(normalizePath(a)), dirname(normalizePath(b)));
