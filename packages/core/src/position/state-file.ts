// The one way a state file in Marxy's data folder is set aside and written: a file that did not parse is copied to
// `<file>.bad-<ms>` before anything is written over it, and a write the folder refuses is said once (until a write
// lands again) and tried again the next time the module writes, never silently dropped.

import { quarantinePathFor } from './storage.ts';

export interface StateWriteIo {
  writeFileAtomic(path: string, bytes: Uint8Array): Promise<void>;
  /** Create-only: the set-aside copy goes through it when the shell has it, so it never lands on something that is there. */
  writeFileNew?(path: string, bytes: Uint8Array): Promise<void>;
}

export type StateReporter = (text: string) => void;

let reporter: StateReporter = (text) => console.warn(`marxy: ${text}`);
const said = new Set<string>();

/** Where problems with state files are said; the default is the console. Returns the previous reporter. */
export function setStateReporter(next: StateReporter): StateReporter {
  const was = reporter;
  reporter = next;
  return was;
}

/** Forgets what was said, so the next problem is said again. */
export function resetStateReports(): void {
  said.clear();
}

/** Says `text` once per `key` until `clearStateProblem(key)` (which also forgets every key that starts with it). */
export function reportStateProblem(key: string, text: string): void {
  if (said.has(key)) return;
  said.add(key);
  reporter(text);
}

export function clearStateProblem(key: string): void {
  for (const k of [...said]) if (k === key || k.startsWith(`${key}:`)) said.delete(k);
}

const reason = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** What kind of refusal it was, for saying it once: the error's code, else its message without any temp-file name (that changes every attempt). */
const kindOf = (e: unknown): string => {
  const code = e && typeof e === 'object' && 'code' in e ? (e as { code?: unknown }).code : undefined;
  if (typeof code === 'string' && code !== '') return code;
  return reason(e).replace(/\S*\.marxy-tmp-\S*/g, '');
};

export const asidePathFor = quarantinePathFor;

/** Writes `bytes` to `path`; false (said once) when the folder refuses, true when it landed. The next call is the retry. */
export async function writeStateFile(io: StateWriteIo, path: string, bytes: Uint8Array, name: string): Promise<boolean> {
  try {
    await io.writeFileAtomic(path, bytes);
  } catch (e) {
    reportStateProblem(`write:${name}:${kindOf(e)}`, `${name} could not be saved, and the next change tries again: ${reason(e)}`);
    return false;
  }
  clearStateProblem(`write:${name}`);
  return true;
}

/**
 * A state file that did not parse: its bytes are copied to `<file>.bad-<ms>` first, and only when that copy is made is
 * `fresh` written in its place. False when the copy was refused: the damaged file is then left as it is and the caller
 * writes nothing over it this session.
 */
export async function setAsideAndRestart(io: StateWriteIo, path: string, bytes: Uint8Array, fresh: Uint8Array | null, name: string): Promise<boolean> {
  const copy = asidePathFor(path);
  try {
    if (io.writeFileNew) await io.writeFileNew(copy, bytes);
    else await io.writeFileAtomic(copy, bytes);
  } catch (e) {
    reportStateProblem(`aside:${name}:${kindOf(e)}`, `${name} could not be read and a copy of it could not be kept, so it is left as it is: ${reason(e)}`);
    return false;
  }
  reporter(`${name} could not be read: the old file was kept beside it as ${copy.split(/[\\/]/).pop()}`);
  if (fresh !== null) await writeStateFile(io, path, fresh, name);
  return true;
}
