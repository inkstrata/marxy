// The order the background sets paragraphs in, and how much unprompted work a page gets.
//
// The queue is held in document order. The paragraph set next is the one nearest the reading line, counted in grid
// units, and a paragraph in the direction the reader last scrolled counts at half its distance, so the page ahead is
// set before the page behind. Picking by distance, where the queue was once a walk outward by element index, means a
// page of long code blocks and short paragraphs is no longer ranked by how many elements lie between.

/** Where a block stands, in the same coordinates as the band: `top` and `bottom` of its box. */
export interface Box {
  readonly top: number;
  readonly bottom: number;
}

/** What the reader sees, in the same coordinates as the boxes. */
export interface Band {
  readonly top: number;
  readonly bottom: number;
}

/** The weight of a distance ahead of the reader (in the direction of the last scroll): ahead is nearer than behind. */
export const AHEAD_WEIGHT = 0.5;

/** Distance from the band to a box, in grid units: 0 where they meet. */
export function gridDistance(box: Box, band: Band, unit: number): number {
  const px = box.bottom <= band.top ? band.top - box.bottom : box.top >= band.bottom ? box.top - band.bottom : 0;
  return px / unit;
}

/**
 * The run of `ordered` (document order) nearest the band: up to `count` items, taken one at a time from whichever edge
 * of the run is nearer by weighted distance, so the run grows outward from where the band is and is always contiguous.
 * `boxOf` reads an item's box, or null for one with no box (a folded section): it goes with the item next to it.
 * `ahead` is the direction of the last scroll: 1 down, -1 up, 0 unknown. Returns the run as `[start, end)` into
 * `ordered`, and the items in the order they were picked (nearest first).
 */
export function nearestRun<T>(
  ordered: readonly T[],
  count: number,
  boxOf: (item: T) => Box | null,
  band: Band,
  ahead: -1 | 0 | 1,
  unit: number,
): { readonly start: number; readonly end: number; readonly picked: T[] } {
  const n = ordered.length;
  const take = Math.min(count, n);
  if (take <= 0) return { start: 0, end: 0, picked: [] };
  // The first item that is not wholly above the band: bisection over items that stack down the page, skipping forward
  // past one with no box to the next that has one.
  const probe = (i: number): Box | null => {
    for (let j = i; j < n; j++) {
      const box = boxOf(ordered[j]!);
      if (box !== null) return box;
    }
    return null;
  };
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const box = probe(mid);
    if (box === null || box.bottom > band.top) hi = mid;
    else lo = mid + 1;
  }
  let below = lo;
  let above = lo - 1;
  const weightBelow = ahead > 0 ? AHEAD_WEIGHT : 1;
  const weightAbove = ahead < 0 ? AHEAD_WEIGHT : 1;
  /** The last distance read on each side: an item with no box rides along at it. */
  let seenBelow = 0;
  let seenAbove = 0;
  const costBelow = (): number => {
    const box = boxOf(ordered[below]!);
    if (box !== null) seenBelow = gridDistance(box, band, unit);
    return seenBelow * weightBelow;
  };
  const costAbove = (): number => {
    const box = boxOf(ordered[above]!);
    if (box !== null) seenAbove = gridDistance(box, band, unit);
    return seenAbove * weightAbove;
  };
  const picked: T[] = [];
  while (picked.length < take) {
    const canBelow = below < n;
    const canAbove = above >= 0;
    if (!canBelow && !canAbove) break;
    // A tie goes to the side the reader is heading for, else down the page.
    const downFirst = ahead >= 0;
    const useBelow = !canAbove || (canBelow && (downFirst ? costBelow() <= costAbove() : costBelow() < costAbove()));
    picked.push(useBelow ? ordered[below++]! : ordered[above--]!);
  }
  return { start: above + 1, end: below, picked };
}

/**
 * The most paragraphs the background may set that nobody asked for, on a page of `elements` elements: a batch is a layout
 * of the whole article, so what a page costs to set whole grows with paragraphs times elements, and a dense page (a
 * table of many cells, a long list, a log of short lines) outruns the node budget's guess at what a page of that many
 * nodes costs. The work is `WORK_UNITS`; a page whose paragraphs times elements stay under it is set whole, as ever.
 * Never fewer than `LEAST_REACH`, so a screen's neighbourhood is always set.
 */
export const WORK_UNITS = 120_000_000;
export const LEAST_REACH = 600;
export function unpromptedReach(elements: number): number {
  return Math.max(LEAST_REACH, Math.floor(WORK_UNITS / Math.max(1, elements)));
}
