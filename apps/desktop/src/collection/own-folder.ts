// Whether a folder is, or holds, one of Marxy's own: the guard that keeps its state out of the places. Pure, so it is tested
// with hostile spellings, and compared only after the shell has given the canonical answer for both sides.
import { comparablePath, isWindowsPath } from '@marxy/core/src/index-model/paths.ts';

/**
 * What two spellings of one folder share: `.` and `..` parts are resolved by spelling, and on a Windows path the case and a
 * trailing dot or space of each part (Windows drops both) are folded away, so no spelling gets past the own-folder
 * guard; any other path keeps its case.
 */
export function guardKey(path: string): string {
  const p = comparablePath(path);
  const windows = isWindowsPath(p);
  const [root = '', ...rest] = p.split('/');
  const kept: string[] = [];
  for (const raw of rest) {
    const part = windows ? raw.replace(/[. ]+$/, '') : raw;
    if (raw === '..') kept.pop();
    else if (part !== '' && raw !== '.') kept.push(part);
  }
  const key = `${root}/${kept.join('/')}`;
  return windows ? key.toLowerCase() : key;
}

/** Whether `root` is one of `own` or holds one (it would then index the state inside it). */
export function holdsOwnFolder(root: string, own: readonly string[]): boolean {
  const key = guardKey(root);
  const prefix = key.endsWith('/') ? key : `${key}/`;
  return own.some((dir) => {
    const d = guardKey(dir);
    return d === key || d.startsWith(prefix);
  });
}
