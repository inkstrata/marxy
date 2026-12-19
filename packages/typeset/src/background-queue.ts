// The paragraphs the background has still to set: held in document order, taken nearest the reading line first, and
// bounded in how many it sets unprompted on a page too dense to set whole (`unpromptedReach`).

import { Picker, insertInOrder, unpromptedReach } from './distance.ts';

export interface QueueHost {
  /** What the reader sees, in the coordinates of the paragraphs' boxes. */
  band(): { readonly top: number; readonly bottom: number };
  /** The direction of the reader's last scroll. */
  heading(): -1 | 0 | 1;
  /** A grid unit, px. */
  readonly unit: number;
  /** How many paragraphs may be set unprompted on a page of this many elements. */
  readonly reachFor?: (elements: number) => number;
  /** The page's element count, read when the page has grown. */
  elements(): number;
}

export class BackgroundQueue {
  /** In document order. Callers may replace it with a filtered copy. */
  items: HTMLElement[] = [];
  private spent = 0;
  private reach = Infinity;
  /** The page grew since `reach` was worked out: a large document arrives in chunks, so its size is read again as they come. */
  private stale = true;
  private readonly picker = new Picker<HTMLElement>((p) => {
    // scale: a bisection and the edges of one run, reads only, so one layout
    const r = p.getBoundingClientRect();
    return r.width > 0 || r.height > 0 ? r : null;
  });

  private readonly host: QueueHost;
  constructor(host: QueueHost) {
    this.host = host;
  }

  /** A new layout: these paragraphs, and none set unprompted yet. */
  start(items: HTMLElement[]): void {
    this.items = items;
    this.spent = 0;
    this.stale = true;
  }

  clear(): void {
    this.items = [];
  }

  /** Paragraphs that join the queue. */
  add(found: readonly HTMLElement[]): void {
    insertInOrder(this.items, found);
    this.stale = true;
  }

  /** Whether the background may set more unprompted: it has paragraphs, and has not spent its reach. */
  get hasWork(): boolean {
    return this.items.length > 0 && this.spent < this.reachNow();
  }

  /** Takes up to `count` paragraphs for the background, nearest the reading line first, within what is left of its reach. */
  take(count: number): HTMLElement[] {
    const allowed = Math.max(0, Math.min(count, this.reachNow() - this.spent));
    if (allowed === 0 || this.items.length === 0) return [];
    const picked = this.remove(this.picker.pick(this.items, allowed, this.host.band(), this.host.heading(), this.host.unit));
    this.spent += picked.length;
    return picked;
  }

  /** Takes the `count` paragraphs nearest `box`, for a jump: not counted against the reach. */
  takeAround(box: { readonly top: number; readonly bottom: number }, count: number): HTMLElement[] {
    if (this.items.length === 0) return [];
    return this.remove(this.picker.pick(this.items, count, box, 0, this.host.unit));
  }

  private remove(run: { readonly picked: HTMLElement[]; readonly indices: number[] }): HTMLElement[] {
    if (run.picked.length === 0) return [];
    const gone = new Set(run.picked);
    this.items = this.items.filter((p) => !gone.has(p));
    return run.picked;
  }

  private reachNow(): number {
    if (this.stale) {
      this.stale = false;
      // scale: one walk of the page's elements, only after paragraphs were adopted
      this.reach = (this.host.reachFor ?? unpromptedReach)(this.host.elements());
    }
    return this.reach;
  }
}
