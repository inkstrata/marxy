// The mounted-set adapter: the DOM half of the page's geometry table. The table is the byte model
// (`packages/core/src/position/byte-model.ts`), one record per top-level block of the parse, mounted or not, with its
// height in grid units: an estimate by kind until a block is laid out, then a measurement this adapter feeds in.
//
// Blocks come into the page only through `mountThrough` and `ensureMounted`, which ask the progressive mount for them;
// the idle chunks the mount adds on its own and the blocks a reload replaces are heard through a MutationObserver on the
// article's children, and each is matched to its record by the byte its element starts at. A ResizeObserver over the
// mounted blocks reports the ones that changed size once a frame, after layout, so reading their tops in its callback
// forces nothing; each such record's height is set from the tops of it and the record after it, and every record below
// moves with no work of its own. A margin that changed with no block changing size is found from the end of the page by
// halving (`settleUnits` in core).
//
// Readers ask it for a place: `near(y)` and `nearByte(byte)` give the inner blocks (a list's items, a quote's paragraphs)
// of the few top-level blocks around a place, measured when asked, which `currentPosition` and `scrollTopForPosition`
// search exactly as they searched the whole page's block list. The table chooses where to look; the answer is read from
// the page, so a height still estimated costs a few more reads, never a wrong place.
//
// Out of the table: children with no byte range (notes in the margin are absolutely positioned children of the article,
// anywhere down the page). While the article is not laid out (hidden for Source, a hidden tab) nothing is measured: the
// table keeps the page as last shown, and showing it again reports every block whose size differs from then.

import { byteModelOf, firstPastFrom, settleUnits, type ByteModel, type Document } from '@marxy/core';
import { innerBlocks, type Block, type BlockList, type NodeMap } from '../render/post.ts';
import type { ProgressiveMount } from '../render/progressive.ts';

/** The Markdown page the article shows: its parse, and the map from an element to its node. */
export interface MountedPage {
  readonly ast: Document;
  readonly nodeMap: NodeMap;
}

export interface MountedSetOptions {
  /** The page now, or null when the article shows no Markdown page (a reading, a derived view, plain text, nothing). */
  page(): MountedPage | null;
  /** One grid unit in CSS pixels: the article's line height. */
  unit(): number;
  /** For tests. */
  ResizeObserver?: typeof ResizeObserver;
  MutationObserver?: typeof MutationObserver;
  requestFrame?: (fn: () => void) => number;
  cancelFrame?: (handle: number) => void;
}

/** Counts a test reads. */
export interface MountedSetStats {
  /** Size reports handled. */
  callbacks: number;
  /** Tops read to settle the table. */
  reads: number;
  /** Records whose height changed. */
  changed: number;
  /** Times the table was built again for a new parse. */
  builds: number;
  /** Times readers were told the table moved. */
  told: number;
}

export interface MountedSet {
  readonly stats: MountedSetStats;
  /** The table as it stands, or null when the article shows no Markdown page. */
  table(): ByteModel | null;
  /** The record of each top-level block the page holds now, or undefined for a child with no record. */
  recordOf(el: Element): number | undefined;
  /** The mount new blocks are asked of: the shown document's. */
  attach(mount: ProgressiveMount | null): void;
  /** Mounts every block up to the one holding `byte` and the screens below it. True when blocks came in. */
  mountThrough(byte: number): boolean;
  /** Mounts every block up to record `to` and the screens below it. True when blocks came in. */
  ensureMounted(from: number, to: number): boolean;
  /**
   * The inner blocks of the top-level blocks around `y` (relative to the article's top), tops relative to the article:
   * what `currentPosition` searches. Null when the table cannot answer (no Markdown page, the article not laid out).
   */
  near(y: number): BlockList | null;
  /** The same around the block holding `byte`: what `scrollTopForPosition` searches. */
  nearByte(byte: number): BlockList | null;
  /** `fn` is called on the next frame after the table moved, when something read a place from it since it last moved. */
  onMoved(fn: () => void): () => void;
  destroy(): void;
}

/**
 * A distance in whole grid units. The grid sets tops on whole and half lines, and a half line rounded to the nearest
 * unit goes up or down with sub-pixel noise from one read to the next, which left heights a unit off where nothing had
 * changed. Counted from a quarter line below, both stay a quarter line clear of where the count turns.
 */
export const unitsOf = (px: number, unit: number): number => Math.floor(px / unit + 0.25);

/** Top-level blocks a window reaches each way for one with inner blocks: past figures, rules and notes with none. */
const REACH = 64;

export function createMountedSet(article: HTMLElement, opts: MountedSetOptions): MountedSet {
  const RO = opts.ResizeObserver ?? ResizeObserver;
  const MO = opts.MutationObserver ?? MutationObserver;
  const requestFrame = opts.requestFrame ?? ((fn) => requestAnimationFrame(fn));
  const cancelFrame = opts.cancelFrame ?? ((h) => cancelAnimationFrame(h));
  const stats: MountedSetStats = { callbacks: 0, reads: 0, changed: 0, builds: 0, told: 0 };

  let ast: Document | null = null;
  let nodeMap: NodeMap = new Map();
  let model: ByteModel | null = null;
  /** The first element in the page of each record, or undefined for a record with nothing drawn or not mounted. */
  let firstEl: (HTMLElement | undefined)[] = [];
  let recOf = new Map<Element, number>();
  const observed = new Set<Element>();
  /** The last record with an element in the page, or -1; `lastStale` when a removal may have left it too high. */
  let last = -1;
  let lastStale = false;
  /** Records to measure at the next settle: reported resized, or next to a block that came in. */
  const dirty = new Set<number>();
  let unitSeen = 0;
  let mount: ProgressiveMount | null = null;
  let destroyed = false;
  let readSinceMoved = false;
  let movedFrame: number | null = null;
  const listeners = new Set<() => void>();

  const laidOut = (el: Element): boolean => el.isConnected && el.getClientRects().length > 0;

  const resize = new RO((entries) => {
    if (destroyed) return;
    stats.callbacks += 1;
    sync();
    for (const entry of entries) {
      const i = recOf.get(entry.target);
      if (i === undefined) continue;
      dirty.add(i);
      // The record above ends where this one starts: its share of a margin between them moves with this one's top.
      const above = drawnBefore(i);
      if (above >= 0) dirty.add(above);
    }
    // The article's own report (a margin moved, a block left) has no record: settling checks the end of the page.
    settle();
  });
  const children = new MO((records) => {
    if (destroyed) return;
    syncPage();
    apply(records);
  });

  function observe(el: Element): void {
    if (observed.has(el)) return;
    observed.add(el);
    resize.observe(el, { box: 'border-box' });
  }

  function unobserve(el: Element): void {
    if (!observed.delete(el)) return;
    resize.unobserve(el);
  }

  /** The last record before `i` with an element in the page, or -1. Bounded by the run of records with nothing drawn. */
  function drawnBefore(i: number): number {
    let k = i - 1;
    while (k >= 0 && firstEl[k] === undefined) k -= 1;
    return k;
  }

  function lastNow(): number {
    if (lastStale) {
      lastStale = false;
      while (last >= 0 && firstEl[last] === undefined) last -= 1;
    }
    return last;
  }

  /** A child that came into the article: its record, if it has a byte range, is mounted and watched. */
  function add(node: Node): void {
    if (!model || !(node instanceof HTMLElement) || node.parentElement !== article || recOf.has(node)) return;
    const s = node.getAttribute('data-marxy-s');
    if (s === null) return;
    const i = model.indexAtByte(Number(s));
    recOf.set(node, i);
    const was = firstEl[i];
    if (was === undefined || (node.compareDocumentPosition(was) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0) firstEl[i] = node;
    model.setMounted(i, true);
    observe(node);
    dirty.add(i);
    const top = lastNow();
    if (i > top) {
      // The records between the last one drawn and this one drew nothing (a link definition): they take no room.
      for (let k = Math.max(0, top); k < i; k++) dirty.add(k);
      last = i;
    } else {
      const above = drawnBefore(i);
      if (above >= 0) dirty.add(above);
    }
  }

  /** A child that left the article. */
  function drop(node: Node): void {
    if (!(node instanceof Element) || node.parentElement === article) return;
    const i = recOf.get(node);
    unobserve(node);
    if (i === undefined) return;
    recOf.delete(node);
    if (firstEl[i] !== node) return;
    firstEl[i] = undefined;
    model?.setMounted(i, false);
    if (i === last) lastStale = true;
    if (i > 0) dirty.add(Math.max(0, drawnBefore(i)));
  }

  function apply(records: readonly MutationRecord[]): void {
    for (const r of records) {
      for (const n of r.removedNodes) drop(n);
      for (const n of r.addedNodes) add(n);
    }
  }

  /** The table again when the page has a new parse; null when it has none. Kept elements keep their heights. */
  function syncPage(): void {
    const page = opts.page();
    if ((page?.ast ?? null) === ast) return;
    // Hidden with no page to give (Source shows, the page is behind the bytes): keep the page as last shown. Whatever
    // shows it again gives the page it shows, the same parse or a new one.
    if (page === null && model !== null && !laidOut(article)) return;
    const old = { model, firstEl, recOf };
    ast = page?.ast ?? null;
    nodeMap = page?.nodeMap ?? new Map();
    model = page ? byteModelOf(page.ast, page.ast.src.end) : null;
    firstEl = [];
    recOf = new Map();
    last = -1;
    lastStale = false;
    dirty.clear();
    stats.builds += 1;
    if (!model) {
      for (const el of [...observed]) unobserve(el);
      return;
    }
    // scale: once per parse, over the blocks in the page; the elements a reload kept are matched, not measured
    for (const child of article.children) add(child);
    for (const el of [...observed]) if (!recOf.has(el)) unobserve(el);
    // A block a reload kept is the same element: its height is what it was, until it reports otherwise.
    for (const [el, i] of recOf) {
      const j = old.recOf.get(el);
      if (j === undefined || old.firstEl[j] !== el || firstEl[i] !== el || !old.model) continue;
      const r = old.model.record(j);
      if (r.measured) model.measure(i, r.units);
    }
  }

  /** The page and the children it gained or lost since last asked: what every question starts with. */
  function sync(): void {
    syncPage();
    apply(children.takeRecords());
  }

  /** The bottom of the last element of record `i`, relative to the article. */
  function endOf(i: number, origin: number): number {
    let el: Element | undefined = firstEl[i];
    if (!el) return 0;
    for (let next = el.nextElementSibling; next !== null && recOf.get(next) === i; next = next.nextElementSibling) el = next;
    return el.getBoundingClientRect().bottom - origin;
  }

  /**
   * The real top of record `i` relative to the article, in CSS pixels: its first element's, or for a record with nothing
   * drawn the next drawn record's, or past the last one drawn the bottom of the last.
   */
  function topPx(i: number, origin: number): number {
    const end = lastNow();
    for (let k = Math.max(0, i); k <= end; k++) {
      // A block's first box is its border box; one with none is not laid out (display: none) and takes no room.
      const box = firstEl[k]?.getClientRects()[0]; // scale: past the first only over a run of records with nothing drawn
      if (box !== undefined) return box.top - origin;
    }
    return end >= 0 ? endOf(end, origin) : 0;
  }

  /** Measures what was reported, and checks the end of the page. Only while the article is laid out. */
  function settle(): void {
    const end = lastNow();
    if (!model || end < 0) {
      dirty.clear();
      return;
    }
    if (!laidOut(article)) return;
    const unit = opts.unit();
    if (!(unit > 0)) return;
    if (unit !== unitSeen) {
      // Every height in units is new: measure every record in the page once rather than halve for each.
      unitSeen = unit;
      for (let i = 0; i <= end; i++) dirty.add(i);
    }
    const origin = article.getBoundingClientRect().top;
    const zero = topPx(0, origin);
    const topAt = (i: number): number => unitsOf(topPx(i, origin) - zero, unit);
    const order = [...dirty].sort((a, b) => a - b);
    dirty.clear();
    const r = settleUnits(model, order, topAt, end);
    stats.reads += r.reads;
    if (r.changed > 0) moved(r.changed);
  }

  function moved(count: number): void {
    stats.changed += count;
    // Readers that read in this frame read the table before it heard of this frame's layout; they read again next frame.
    if (!readSinceMoved || movedFrame !== null) return;
    readSinceMoved = false;
    if (listeners.size === 0) return;
    movedFrame = requestFrame(() => {
      movedFrame = null;
      if (destroyed) return;
      stats.told += 1;
      for (const fn of [...listeners]) fn();
    });
  }

  /** Whether the table can answer now; brings it up to date first. */
  function ready(): boolean {
    sync();
    if (!model || lastNow() < 0 || !laidOut(article)) return false;
    readSinceMoved = true;
    if (dirty.size > 0) settle();
    return true;
  }

  /** The first element of record `i`, or of the last record before it with one. */
  function elementFor(i: number): HTMLElement | null {
    const k = firstEl[i] !== undefined ? i : drawnBefore(i);
    return k >= 0 ? firstEl[k]! : null;
  }

  /**
   * The inner blocks of `start` and of the top-level blocks around it: back to one with inner blocks, and on to one with
   * inner blocks for which `enough` holds, at most `REACH` each way. Measured now, relative to the article.
   */
  function windowAround(start: HTMLElement, enough: (first: HTMLElement) => boolean): BlockList {
    const before: HTMLElement[][] = [];
    for (let s = start.previousElementSibling, n = 0; s !== null && n < REACH; s = s.previousElementSibling, n++) {
      if (!(s instanceof HTMLElement)) continue;
      const inner = innerBlocks(s, nodeMap);
      before.push(inner);
      if (inner.length > 0) break;
    }
    const after: HTMLElement[][] = [];
    for (let s = start.nextElementSibling, n = 0; s !== null && n < REACH; s = s.nextElementSibling, n++) {
      if (!(s instanceof HTMLElement)) continue;
      const inner = innerBlocks(s, nodeMap);
      after.push(inner);
      if (inner.length > 0 && enough(inner[0]!)) break;
    }
    const origin = article.getBoundingClientRect().top;
    const out: Block[] = [];
    const take = (els: readonly HTMLElement[]): void => {
      for (const el of els) {
        const rect = el.getBoundingClientRect(); // scale: the inner blocks of a few top-level blocks around one place
        out.push({ el, start: Number(el.getAttribute('data-marxy-s')), top: rect.top - origin, height: rect.height });
      }
    };
    for (let i = before.length - 1; i >= 0; i--) take(before[i]!);
    take(innerBlocks(start, nodeMap));
    for (const inner of after) take(inner);
    return out;
  }

  function mountThrough(byte: number): boolean {
    if (!mount || mount.isComplete()) return false;
    const before = article.childElementCount;
    mount.ensureThrough(byte);
    sync();
    return article.childElementCount !== before;
  }

  children.observe(article, { childList: true });
  resize.observe(article, { box: 'border-box' });

  return {
    stats,
    table() {
      sync();
      return model;
    },
    recordOf(el) {
      sync();
      return recOf.get(el);
    },
    attach(next) {
      mount = next;
    },
    mountThrough,
    ensureMounted(_from, to) {
      sync();
      if (!model || model.count === 0) return false;
      // Blocks come in in order until the page is windowed: the range is in once its last record is.
      return mountThrough(model.startByte(Math.min(Math.max(0, to), model.count - 1)));
    },
    near(y) {
      if (!ready()) return null;
      const m = model!;
      const end = lastNow();
      const origin = article.getBoundingClientRect().top;
      const zero = topPx(0, origin);
      const unit = opts.unit() > 0 ? opts.unit() : 1;
      // The table's guess, then the page's word: the first record that ends below the line.
      const guess = Math.min(end, m.indexAtUnits((y - zero) / unit));
      const at = Math.min(end, firstPastFrom(guess, end + 1, (i) => topPx(i + 1, origin) > y));
      const start = elementFor(at);
      if (!start) return null;
      const blocks = windowAround(start, (first) => first.getBoundingClientRect().top - origin > y);
      return blocks.length > 0 ? blocks : null;
    },
    nearByte(byte) {
      if (!ready()) return null;
      const start = elementFor(Math.min(lastNow(), model!.indexAtByte(byte)));
      if (!start) return null;
      const blocks = windowAround(start, (first) => Number(first.getAttribute('data-marxy-s')) > byte);
      return blocks.length > 0 ? blocks : null;
    },
    onMoved(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    destroy() {
      destroyed = true;
      resize.disconnect();
      children.disconnect();
      if (movedFrame !== null) cancelFrame(movedFrame);
      movedFrame = null;
      listeners.clear();
      observed.clear();
      recOf.clear();
      firstEl = [];
      dirty.clear();
      model = null;
      ast = null;
      mount = null;
    },
  };
}
