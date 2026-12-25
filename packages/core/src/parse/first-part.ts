// The parse of the first part of a large document, made before the rest of it is parsed: enough for the screens a
// reader sees first, so they need not wait for a megabyte below them.
//
// It rests on the reparse's fresh line (reparse.ts): a block that starts at column 0 after a blank line, with nothing
// before it still open, so the blocks before it are what the whole file's parse gives whatever follows. The bytes up to
// a line a little past the size asked for are parsed on their own, and the part is every block before the last fresh
// one. That last block is dropped: it may be only begun (a list, a fence, an HTML block or a table that runs on), but
// where it begins is settled by the lines up to it. So a fence or a list that crosses the size asked for ends the part
// where it opens, and is never cut.
//
// What is above the cut can depend on what is below it in one way: a link reference or footnote definition further down
// makes a reference of a `[label]` that is plain text here. The blocks are the same ones, with the same ranges; what is
// in them may not be, and whoever shows the part compares it with the whole parse once that is made. Frontmatter that
// never closes changes how the whole file is read, so a file whose first part shows that has no first part.

import type { Document } from '../contracts/ast.ts';
import { definitionEntries, definitionIndex, nestedTooDeepText, NO_DEFINITIONS } from './from-mdast.ts';
import { parseMarkdown, type ParseOptions } from './parse.ts';
import { documentOf, freshAmong, lineEndAfter, opensLikeFrontmatter } from './reparse.ts';

export interface FirstPartOptions extends ParseOptions {
  /** About how much of the file to take, in bytes. */
  readonly size: number;
  /** A part shorter than this is no use to the caller (it would not fill its screens). Default an eighth of `size`. */
  readonly least?: number;
}

/**
 * The document that `bytes` up to a safe block boundary make: `src.end` is where it was cut, its top-level blocks are
 * the whole parse's first ones, range for range. Null when there is no such place near `size` (one long paragraph, a
 * list from the first line on), or when the part would be most of the file.
 */
export function parseFirstPart(bytes: Uint8Array, options: FirstPartOptions): Document | null {
  const { size, least = size >> 3, ...parse } = options;
  const end = lineEndAfter(bytes, Math.min(size, bytes.length));
  // A line that runs on for as long again, or a file not much longer than the part: nothing is gained.
  if (end > size * 2 || end >= bytes.length / 2) return null;
  const document = parseMarkdown(bytes.subarray(0, end), parse);
  if (nestedTooDeepText(document) !== undefined) return null;
  const blocks = document.children;
  if (parse.frontmatter !== false && opensLikeFrontmatter(bytes) && blocks[0]?.type !== 'frontmatter') return null;
  const entries = definitionEntries(document) ?? [];
  for (let k = blocks.length - 1; k > 0; k--) {
    const at = blocks[k]!.src.start;
    if (at < least) return null;
    if (!freshAmong(bytes, entries, blocks[k - 1]!, at)) continue;
    // The index is of the bytes parsed, a little more than the part's: with a definition among them it is not the part's.
    const index = definitionIndex(document);
    return documentOf(document.path, bytes.subarray(0, at), blocks.slice(0, k), index === NO_DEFINITIONS ? NO_DEFINITIONS : 'unknown');
  }
  return null;
}
