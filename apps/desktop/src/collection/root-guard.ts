// The guard on adding a place: the folder is named by the shell (its canonical path), never by its spelling, and a folder that
// is, or holds, one of Marxy's own (its state: trust, positions, snapshots) is refused. Whatever the shell will not name is
// refused too, so no odd spelling (`\\.\C:\...`, `\\localhost\C$\...`) gets past on the strength of how it was typed.
import { fileKey } from '@marxy/core/src/index-model/paths.ts';

export type RootVerdict =
  | { readonly ok: true; readonly root: string }
  | { readonly ok: false; readonly why: 'own' }
  | { readonly ok: false; readonly why: 'disk' }
  | { readonly ok: false; readonly why: 'unnamed'; readonly cause: unknown };

/** What the guard asks of the shell: the canonical path of a folder it will name, without widening what it browses. */
export interface RootNamer {
  realPath(path: string): Promise<string>;
}

/** Whether `root` is the folder `dir` or holds it (by `fileKey`, so case, `..` and a Windows part's trailing dots agree). */
const holds = (root: string, dir: string): boolean => {
  const r = fileKey(root);
  const d = fileKey(dir);
  return d === r || d.startsWith(r.endsWith('/') ? r : `${r}/`);
};

/** `isDisk` says whether the named folder is a whole disk, which is refused before the own-folder test. */
export async function judgeRoot(shell: RootNamer, folder: string, own: readonly string[], isDisk: (root: string) => boolean = () => false): Promise<RootVerdict> {
  let root: string;
  try {
    root = await shell.realPath(folder);
  } catch (cause) {
    return { ok: false, why: 'unnamed', cause };
  }
  if (isDisk(root)) return { ok: false, why: 'disk' };
  // Marxy's own folders are named the same way; one the shell cannot name is judged by the spelling it was recorded under.
  const named = await Promise.all(own.map((dir) => shell.realPath(dir).catch(() => dir)));
  if (named.some((dir) => holds(root, dir)) || own.some((dir) => holds(root, dir))) return { ok: false, why: 'own' };
  return { ok: true, root };
}
