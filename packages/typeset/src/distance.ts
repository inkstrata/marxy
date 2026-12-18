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
 * Up to `count` items of `ordered` (document order) nearest the band, taken one at a time from whichever edge of the
 * growing run is nearer by weighted distance. `boxOf` reads an item's box, or null for one with no box (a folded
 * section, an article not shown): such an item is never picked, and is not where the reading is, so it neither ranks at
 * 0 nor holds up the items behind it. Each item is read at most once in a call. `ahead` is the direction of the last
 * scroll: 1 down, -1 up, 0 unknown. Returns the picked items, nearest first, and their indices in `ordered`.
 */
export function nearestRun<T>(
  ordered: readonly T[],
  count: number,
  boxOf: (item: T) => Box | null,
  band: Band,
  ahead: -1 | 0 | 1,
  unit: number,
): { readonly picked: T[]; readonly indices: number[] } {
  const n = ordered.length;
  const take = Math.min(count, n);
  const picked: T[] = [];
  const indices: number[] = [];
  if (take <= 0) return { picked, indices };
  const boxes = new Map<number, Box | null>();
  const at = (i: number): Box | null => {
    let box = boxes.get(i);
    if (box === undefined) {
      box = boxOf(ordered[i]!);
      boxes.set(i, box);
    }
    return box;
  };
  const nextBoxed = (i: number): number => {
    let j = i;
    while (j < n && at(j) === null) j++;
    return j;
  };
  const prevBoxed = (i: number): number => {
    let j = i;
    while (j >= 0 && at(j) === null) j--;
    return j;
  };
  // The first item that is not wholly above the band: bisection over items that stack down the page.
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const j = nextBoxed(mid);
    if (j >= n || at(j)!.bottom > band.top) hi = mid;
    else lo = mid + 1;
  }
  let below = nextBoxed(lo);
  let above = prevBoxed(lo - 1);
  const weightBelow = ahead > 0 ? AHEAD_WEIGHT : 1;
  const weightAbove = ahead < 0 ? AHEAD_WEIGHT : 1;
  while (picked.length < take && (below < n || above >= 0)) {
    const costBelow = below < n ? gridDistance(at(below)!, band, unit) * weightBelow : Infinity;
    const costAbove = above >= 0 ? gridDistance(at(above)!, band, unit) * weightAbove : Infinity;
    // A tie goes to the side the reader is heading for, else down the page.
    const useBelow = ahead >= 0 ? costBelow <= costAbove : costBelow < costAbove;
    const i = useBelow ? below : above;
    picked.push(ordered[i]!);
    indices.push(i);
    if (useBelow) below = nextBoxed(below + 1);
    else above = prevBoxed(above - 1);
  }
  return { picked, indices };
}

/**
 * `nearestRun` that remembers which items had no box: a folded section can hold tens of thousands of paragraphs, and
 * reading each again at every step costs a call apiece. An item found without a box is not read again for `HIDDEN_FOR`
 * picks; the margin observer sets it as soon as it is shown, so waiting costs nothing.
 */
const HIDDEN_FOR = 16;
export class Picker<T extends object> {
  private tick = 0;
  private readonly hiddenAt = new WeakMap<T, number>();
  private readonly read: (item: T) => Box | null;
  constructor(read: (item: T) => Box | null) {
    this.read = read;
  }
  pick(ordered: readonly T[], count: number, band: Band, ahead: -1 | 0 | 1, unit: number): { readonly picked: T[]; readonly indices: number[] } {
    const now = ++this.tick;
    return nearestRun(
      ordered,
      count,
      (item) => {
        const hidden = this.hiddenAt.get(item);
        if (hidden !== undefined && now - hidden < HIDDEN_FOR) return null;
        const box = this.read(item);
        if (box === null) this.hiddenAt.set(item, now);
        return box;
      },
      band,
      ahead,
      unit,
    );
  }
}

/**
 * Puts `found` into `queue` in document order. Paragraphs that arrive after the last (a page mounting in chunks) are
 * pushed; one that comes back out of order (a paragraph set again) is placed by bisection, which costs a search and
 * a shift, not a sort of the queue.
 */
export function insertInOrder(queue: HTMLElement[], found: readonly HTMLElement[]): void {
  const follows = (a: HTMLElement, b: HTMLElement): boolean => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  for (const p of found) {
    const last = queue[queue.length - 1];
    if (last === undefined || follows(last, p)) {
      queue.push(p);
      continue;
    }
    let lo = 0;
    let hi = queue.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (follows(queue[mid]!, p)) lo = mid + 1;
      else hi = mid;
    }
    // scale: one splice for one out-of-order paragraph
    queue.splice(lo, 0, p);
  }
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
