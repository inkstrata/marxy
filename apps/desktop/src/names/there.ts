// What is at a path a page led to, asked of the disk once the reader follows it. The spelling was judged before this
// (selection/link-target.ts); here the path is judged where it really leads, so a symlink or a junction inside the
// repository cannot take a link out of it. Nothing is read but the first byte, to know the file can be.
import { basename, comparablePath, isDeniedName, isInsideImageRoot } from '@marxy/core';
import { filesPageOf } from '../document/page-address.ts';

/** The calls this asks the shell. */
export interface LookShell {
  realPath(path: string): Promise<string>;
  stat(path: string): Promise<{ readonly isDir: boolean } | null>;
  readHead(path: string, maxBytes: number): Promise<Uint8Array>;
}

export const LEADS_OUT = 'That link leads out of this folder or repository through a link on the disk · nothing was opened.';
export const NOT_THERE = 'Nothing could be found where that link leads · nothing was opened.';
export const NOT_READABLE = 'That file could not be read · nothing was opened.';

const outside = (e: unknown): boolean => (e as { code?: unknown } | null)?.code === 'outside';

/**
 * What to open for `target`, a path under `root`: the file itself, or the column page of a folder; else the words that say
 * why nothing opens.
 */
export async function lookAt(shell: LookShell, target: string, root: string): Promise<{ readonly open: string; readonly folder: boolean } | { readonly refused: string }> {
  let real: string;
  try {
    const [at, within] = await Promise.all([shell.realPath(target), shell.realPath(root)]);
    real = at;
    if (!isInsideImageRoot(comparablePath(at), comparablePath(within))) return { refused: LEADS_OUT };
  } catch (e) {
    return { refused: outside(e) ? LEADS_OUT : NOT_THERE };
  }
  const statOf = (path: string) => shell.stat(path).catch(() => null);
  // `stat` says nothing of a symlink, so what it leads to is asked; nor of a folder with a tools' or a build's name
  // (`dist`), which the columns list all the same.
  const found = (await statOf(target)) ?? (real === target ? null : await statOf(real));
  const folder = found ? found.isDir : isDeniedName(basename(real));
  if (!found && !folder) return { refused: NOT_THERE };
  if (folder) return { open: filesPageOf(target), folder };
  try {
    // By its real path: the shell's look at a head refuses a symlink, which an open follows.
    await shell.readHead(real, 1);
  } catch {
    return { refused: NOT_READABLE };
  }
  return { open: target, folder };
}
