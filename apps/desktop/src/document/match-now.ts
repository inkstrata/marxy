// A match the Line found reads its file as it is on the disk. In one with unsaved changes the match is carried through them to
// where it is now. Where that is not certain nothing is given for it: another line's place would send the reader wrong.
import { carriedThrough, utf8Length } from '@marxy/core';
import { bufferOffset, pageText } from './encoding.ts';
import type { DocumentSnapshot } from './store.ts';

/**
 * Where `text`, found at byte `at` of the file on the disk, is in the document as it is open (`now`; none when it is not):
 * null when it is not found there. The search counts the file's own bytes: in a file that is not UTF-8 the page has others.
 */
export function matchNow(now: DocumentSnapshot | undefined, at: number, text: string): number | null {
  if (!now) return at;
  const start = bufferOffset(now.path, now.disk ?? now.buffer.bytes, at);
  if (!now.dirty || !now.disk) return start;
  const end = start + utf8Length(text);
  // The Line shows control characters as spaces. Other bytes there: the disk was written since the store read it.
  const same = text !== '' && pageText(now.disk.subarray(start, end)).replace(/\p{Cc}/gu, ' ') === text;
  return same ? carriedThrough(now.disk, now.buffer.bytes, start, end) : null;
}

/** What the reader is told of a match on 1-based `line` that `matchNow` does not find: rewritten by them, or read off a disk written since. */
export const matchLost = (line: number): string => `line ${line} on the disk: not found in the document as it is open`;
