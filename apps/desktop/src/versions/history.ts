// History, read-only: a file's commits, as the Versions panel lists them after the copies Marxy kept. Pure: the types the
// shell answers with (src-tauri/src/history) and the words for what it says. Nothing here runs git; the shell does, and
// only with three fixed reads in an environment built from nothing (docs/desktop-shell.md, "History").
import { textOfClosedBytes, type EncodingShell } from '../document/encoding.ts';
import { notHere } from '../commands/not-here.ts';
import { whenWords, sizeWords } from '../left/versions-model.ts';

export interface HistoryCommit {
  readonly sha: string;
  /** Author time, seconds since the epoch. */
  readonly time: number;
  readonly author: string;
  readonly subject: string;
}

export type HistoryRefusal = 'unc' | 'gitfile' | 'ownership' | 'includes' | 'grafts' | 'unreadable';

export type HistoryLog =
  /** Newest first; `more` says older commits were left out. */
  | { readonly kind: 'commits'; readonly commits: readonly HistoryCommit[]; readonly more: boolean; readonly shallow?: boolean }
  /** A later read of a log began and this one was dropped: the page ignores it. */
  | { readonly kind: 'superseded' }
  /** A repository, and no commit has touched the file. */
  | { readonly kind: 'none' }
  | { readonly kind: 'not-repository' }
  | { readonly kind: 'no-git' }
  | { readonly kind: 'refused'; readonly why: HistoryRefusal; readonly detail: string };

/** What the page holds of a log read: the log, or the sentence why there is none. */
export type HistoryListing = HistoryLog | { readonly kind: 'error'; readonly message: string };

/** At most this many commits are listed (the shell's `MAX_COMMITS`). */
export const HISTORY_COMMITS = 200;

/** The foot of a list from a shallow repository: its older commits were never fetched. */
export const SHALLOW_NOTE = 'This repository is shallow: commits older than its fetch are not here, so the list ends early.';

export const shortId = (sha: string): string => sha.slice(0, 8);

/** The row's time: git's author time is in seconds. */
export const commitWhen = (c: HistoryCommit, now: number): string => whenWords(c.time * 1000, now);

/** The line under a listing that is not a list: why there is nothing to show. Null for a list. */
export function historyNote(l: HistoryListing): string | null {
  switch (l.kind) {
    case 'commits':
    case 'superseded':
      return null;
    case 'none':
      return 'No commit has touched this file yet.';
    case 'not-repository':
      return 'This file is not in a git repository.';
    case 'no-git':
      return 'History needs git, and there is none on this computer. Marxy looked in the usual places and found no file.';
    case 'refused':
      switch (l.why) {
        case 'unc':
          return 'History is not read over a network path: git there would run what the share holds.';
        case 'gitfile':
          return 'This folder’s .git points at a repository that does not point back, so its history is not shown as this folder’s.';
        case 'includes':
          return 'History does not read a repository whose settings include another file, or whose objects are borrowed from another folder (alternates): what they name is not checked, and may be a network share.';
        case 'grafts':
          return 'History does not read a repository with a .git/info/grafts file: it rewrites which commits come before which, so the list would not be the history git records.';
        case 'ownership':
          return 'Git says this repository belongs to another account, so Marxy does not read its history.';
        default:
          return `Git could not read this repository${l.detail ? ` · ${l.detail}` : ''}`;
      }
    case 'error':
      return `History could not be read · ${l.message}`;
  }
}

/** Why one version could not be opened, from the shell's error (`code` and `message`); the sentence. */
export function historyReadWords(code: string | undefined, message: string, when: string): string {
  if (code === 'unsupported' && message.endsWith('not-here')) return `The version of ${when} is not on this computer (a partial clone left it behind). Marxy never fetches it.`;
  if (code === 'unsupported' && message.endsWith('no-git')) return 'History needs git, and there is none on this computer.';
  if (code === 'unsupported') return notHere('readHistory', `the version of ${when} was not opened`);
  if (code === 'not-found') return `The commit of ${when} does not hold this file.`;
  const large = /too-large:(\d+)/.exec(message);
  if (code === 'refused' && large) return `The version of ${when} is ${sizeWords(Number(large[1]))}, more than Marxy opens from history.`;
  if (code === 'refused' && message.endsWith('includes')) return 'History does not read a repository whose settings include another file or whose objects are borrowed from another folder.';
  if (code === 'refused' && message.endsWith('grafts')) return 'History does not read a repository with a .git/info/grafts file.';
  if (code === 'refused' && message.endsWith('ownership')) return 'Git says this repository belongs to another account, so Marxy does not read it.';
  return `The version of ${when} could not be read · ${message}`;
}

/**
 * A commit's bytes as text. A version is read as a closed file is (by what its own bytes say, or as the reader chose), never
 * in the encoding the open file is held in now: a file that became UTF-16 has UTF-8 commits, and the other way round.
 */
export const versionText = (shell: EncodingShell, path: string, bytes: Uint8Array): Promise<Uint8Array> => textOfClosedBytes(shell, path, bytes);
