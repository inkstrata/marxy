// DOM reading position: current() and restore() over the block list.

import type { ReadingPosition } from '@marxy/core';
import {
  blockIndexAtReadingLine,
  blockPositionAtScroll,
  readingLine,
  scrollTopForPosition,
} from '@marxy/core/src/position/blocks.ts';
import type { BlockList } from '../render/post.ts';

/** What a reading position is read from: a scroller, or its offset and height as last seen. */
export type ScrollerGeometry = Pick<HTMLElement, 'scrollTop' | 'clientHeight'> & Partial<Pick<HTMLElement, 'scrollHeight'>>;

/**
 * How far down its range the scroller is, 0 to 1; null when its height is not known or it does not scroll. The place of a
 * page with no blocks (a text file shown as written is one box with no byte ranges in it), where only the scroll can say.
 */
export function scrollShare(scroller: ScrollerGeometry): number | null {
  const range = (scroller.scrollHeight ?? 0) - scroller.clientHeight;
  return range > 0 ? Math.min(1, Math.max(0, scroller.scrollTop / range)) : null;
}

/**
 * A reading position that also keeps how far above its block the reading line sat. The line can fall in the margin
 * between two blocks; a fraction cannot go below 0, so the position would otherwise land the block's top on the line
 * and the page would move up by the margin's share, whenever the page is set again around the reader.
 * `lead` is in pixels, never stored (persistence copies the stored fields by name), and absent when the line is inside a block.
 */
export type HeldPosition = ReadingPosition & { readonly lead?: number; readonly share?: true };

/**
 * `share`: the fraction is how far down the scroll range the page was, not how far through a block. A page with no blocks to
 * name (a text file shown as written) is kept this way, and the place says so (positions.json's stamp `scroll`), so a place
 * read from a first block is never taken for one.
 */
export const SHARE_STAMP = 'scroll';

/**
 * `offset`: how far the blocks' tops sit below the top of the scroller's content (they are measured from the article).
 * The list is searched where it is, not copied with the offset added: this runs for every scroll frame.
 */
export function currentPosition(
  scroller: ScrollerGeometry,
  blocks: BlockList,
  path: string,
  mode: ReadingPosition['mode'],
  offset = 0,
): HeldPosition {
  // A reader who has not scrolled is reading the top of the file, not whichever block crosses the line.
  if (scroller.scrollTop <= 0) return { path, byteOffset: 0, fraction: 0, mode };
  const scrolled = scroller.scrollTop - offset;
  if (blocks.length === 0) {
    const share = scrollShare(scroller);
    return share === null ? { path, byteOffset: 0, fraction: 0, mode } : { path, byteOffset: 0, fraction: share, mode, share: true };
  }
  const { byteOffset, fraction } = blockPositionAtScroll(blocks, scrolled, scroller.clientHeight);
  const position: HeldPosition = { path, byteOffset, fraction, mode };
  if (fraction > 0 || blocks.length === 0) return position;
  // The first block that starts at `byteOffset`, which is where the position will be put back.
  let at = blockIndexAtReadingLine(blocks, scrolled, scroller.clientHeight);
  while (at > 0 && blocks[at - 1]!.start === byteOffset) at -= 1;
  const lead = blocks[at]!.top - (scrolled + readingLine(scroller.clientHeight));
  return lead > 0 ? { ...position, lead } : position;
}

export function restoreScrollToPosition(
  scroller: HTMLElement,
  blocks: BlockList,
  position: HeldPosition,
  offset = 0,
): void {
  if (position.share) {
    // No block names a place on this page: the fraction is how far down the scroll range it was.
    const range = (scroller.scrollHeight ?? 0) - scroller.clientHeight;
    scroller.scrollTop = range > 0 ? position.fraction * range : 0;
    return;
  }
  const top = scrollTopForPosition(blocks, position.byteOffset, position.fraction, scroller.clientHeight) + offset;
  // The line sat `lead` px above the block, in the margin before it: it goes back there.
  scroller.scrollTop = top - (position.lead ?? 0);
}

/**
 * How far down `el` its text at `share` of the way through is drawn, 0 to 1: where a byte that share through the block's source
 * lies, near enough (its markup is not drawn, so it counts for a little more than it shows).
 */
export function drawnShare(el: Element, share: number): number {
  const box = el.getBoundingClientRect();
  let left = Math.floor(share * (el.textContent?.length ?? 0));
  const text = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = text.nextNode() as Text | null; node && box.height > 0; node = text.nextNode() as Text | null) {
    if (left >= node.length) {
      left -= node.length;
      continue;
    }
    const at = el.ownerDocument.createRange();
    at.setStart(node, left);
    at.setEnd(node, node.length);
    const line = at.getClientRects()[0];
    if (line) return Math.min(1, Math.max(0, (line.top + line.height / 2 - box.top) / box.height));
    break;
  }
  return share;
}
