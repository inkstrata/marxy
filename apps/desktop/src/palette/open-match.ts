// Enter on a match in the Line: its file opened at the match, and the page's cursor on the block that holds it.
import { basename } from '@marxy/core';
import type { ContentHit } from '@marxy/shell-api';
import type { AppHandle } from '../app-types.ts';
import { asTyped } from '../commands/edits.ts';
import { matchLost, matchNow } from '../document/match-now.ts';
import { notify } from '../notices/index.ts';

type Open = (path: string, at?: number, onLanded?: () => void) => Promise<void>;

export interface MatchOpener {
  readonly openDocument: Open;
  readonly openBeside?: Open;
  readonly cursorAt?: (byte: number) => void;
  readonly getCurrentPath: () => string | null;
  /** Where the match is in its document as it is open; null when it is not found. Without it a match goes by its byte on the disk. */
  readonly matchNow?: (hit: ContentHit) => Promise<number | null>;
  /** The keyboard goes to the other pane where that shows `path` already: an open with no place to go to does nothing there. */
  readonly focusBeside?: (path: string) => void;
}

export function focusShownBeside(handle: AppHandle, path: string): void {
  const set = handle.panes();
  const other = set.panes.find((p) => p !== set.focused);
  if (other?.path() === path) set.focus(other);
}

/** Where `hit`, read off the disk, is in its document as the reader has it: what is typed in Source and not in the document yet goes into it first. */
export async function matchIn(handle: AppHandle, hit: ContentHit): Promise<number | null> {
  const store = handle.panes().stores.held(hit.path);
  return matchNow(store ? await asTyped(store) : undefined, hit.byteOffset, hit.preview.slice(hit.matchStart, hit.matchEnd));
}

/** Opens the file of `hit` at the match, `beside` in the other pane. A match not found there opens the file where it was left, and says so. */
export async function openMatch(deps: MatchOpener, hit: ContentHit, beside: boolean): Promise<void> {
  const at = deps.matchNow ? await deps.matchNow(hit) : hit.byteOffset;
  let told = false;
  // Once the document is on screen: over unsaved edits that waits for "Save and open" or "Open without saving", and
  // "Dismiss" leaves the open document untouched.
  const landed = (): void => {
    if (at !== null) return deps.cursorAt?.(at);
    if (!told) notify({ kind: 'info', text: `${basename(hit.path)}, ${matchLost(hit.line)}` });
    told = true;
  };
  await ((beside && deps.openBeside) || deps.openDocument)(hit.path, at ?? undefined, landed);
  // With no place to go to, a file already on screen is not opened again, and nothing lands.
  if (at === null && beside && !told) deps.focusBeside?.(hit.path);
  if (at === null && deps.getCurrentPath() === hit.path) landed();
}
