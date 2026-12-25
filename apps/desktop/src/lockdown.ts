// What Lockdown turns to no in the shell's record. The desktop shell's own refusals are in Rust
// (src-tauri/src/commands/lockdown.rs) and hold whatever this says; `shell-promises.ts` asks both shells for them.
import type { LockdownState, ShellCan, ShellNeed } from '@marxy/shell-api';

/** Every answer of the record, and whether Lockdown stops it: one added to `ShellCan` is judged here, or this does not compile. */
const STOPS: Readonly<Record<ShellNeed, boolean>> = {
  openLinks: true,
  openFiles: true,
  runPrograms: true,
  readHistory: true,
  fetchImages: true,
  drawHtml: true,
  runPages: true,
  // Marxy's own files, the folders the reader chose, and the system's own windows. Reveal shows a file and opens nothing of it.
  ownFolder: false,
  watch: false,
  pick: false,
  reveal: false,
  menuBar: false,
};

export const LOCKDOWN_STOPS = (Object.keys(STOPS) as ShellNeed[]).filter((need) => STOPS[need]);

/** A shell's record and its Lockdown as the shell itself holds them: read-only to everyone else. */
export type Held<T> = { -readonly [K in keyof T]: T[K] };

/** Lockdown is on, for `why`: the record says so from now on. */
export function lock(can: Held<ShellCan>, lockdown: Held<LockdownState>, why: NonNullable<LockdownState['why']>): void {
  lockdown.why = why;
  for (const need of LOCKDOWN_STOPS) can[need] = false;
  for (const cb of [...listeners]) cb();
}

const listeners = new Set<() => void>();

/** Told when Lockdown comes on, or is on for another reason. It never goes off while the app runs. */
export function onLockdown(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
