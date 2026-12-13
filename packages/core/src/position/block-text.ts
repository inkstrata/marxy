// The pure half of Rendered find's block cache: the text each top-level block of a page shows, joined into the page's
// one searchable string, with the way back from an offset in it to (block, offset in that block's text). No DOM.
//
// Offsets are UTF-16 code units, as the DOM's are. A block with no text takes no room and is never answered. The table of
// block starts is a prefix array, searched by halving, so a match costs a search of the blocks, never a pass over them.

export interface BlockOffset {
  readonly block: number;
  readonly offset: number;
}

export interface BlockTextIndex {
  /** Every block's text, joined with no separator: what a walk of the page's text nodes concatenates. */
  readonly text: string;
  /** How many blocks (empty ones included) the index was built from. */
  readonly count: number;
  /**
   * The block holding `offset`, and the offset in its text. An offset on a boundary belongs to the later block (a
   * match start), or with `end` to the end of the earlier non-empty one (a match end, so it never reaches into the next
   * block). Out-of-range offsets are clamped. An index with no text answers `{ block: 0, offset: 0 }`.
   */
  locate(offset: number, end?: boolean): BlockOffset;
}

export function buildBlockTextIndex(texts: readonly string[]): BlockTextIndex {
  const starts: number[] = [];
  const blocks: number[] = [];
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < texts.length; i += 1) {
    const length = texts[i]!.length;
    if (length === 0) continue;
    starts.push(total);
    blocks.push(i);
    lengths.push(length);
    total += length;
  }
  const text = texts.join('');

  const locate = (offset: number, end = false): BlockOffset => {
    if (starts.length === 0) return { block: 0, offset: 0 };
    const last = starts.length - 1;
    if (!(offset > 0)) return { block: blocks[0]!, offset: 0 };
    if (offset >= total) return { block: blocks[last]!, offset: lengths[last]! };
    let lo = 0;
    let hi = last;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid]! <= offset) lo = mid;
      else hi = mid - 1;
    }
    if (end && offset === starts[lo]) return { block: blocks[lo - 1]!, offset: lengths[lo - 1]! };
    return { block: blocks[lo]!, offset: offset - starts[lo]! };
  };

  return { text, count: texts.length, locate };
}
