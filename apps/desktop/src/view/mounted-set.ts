// The mounted-set adapter: the DOM half of the page's geometry table. The table is the byte model
// (`packages/core/src/position/byte-model.ts`), one record per top-level block of the parse, mounted or not, with its
// height in grid units: an estimate by kind until a block is laid out, then a measurement this adapter feeds in.
//
// Blocks come into the page only through `mountThrough`, which asks the progressive mount for them;
// the idle chunks the mount adds on its own and the blocks a reload replaces are heard through a MutationObserver on the
// article's children, and each is matched to its record by the byte its element starts at. A ResizeObserver over the
// mounted blocks reports the ones that changed size once a frame, after layout, so reading their tops in its callback
// forces nothing; each such record's height is set from the tops of it and the record after it, and every record below
// moves with no work of its own. A margin that changed with no block changing size is found from the end of the page by
// halving (`settleUnits` in core). A new parse that a splice made from the one the table maps (a reload, an edit, undo:
// `render/incremental.ts` says which blocks it replaced) splices the same records, so only the blocks that came in are
// measured; any other new parse builds the table again.
//
// Readers ask it for a place: `near(y)` and `nearByte(byte)` give the inner blocks (a list's items, a quote's paragraphs)
// around a place, measured when asked, which `currentPosition` and `scrollTopForPosition` search exactly as they searched
// the whole page's block list. A hold asks for the place the reader saw before a relayout, when the page no longer shows
// it: `look(y)` reads the blocks around the reading line when the reader's view of the page changes (a scroll, a place
// put back) and again on the frame after the table moved under it, and `seen()` answers from that, as last seen. A map of
// the whole page (the spine) asks `places()`, which answers from the table's heights alone, two boxes read for any number
// of marks. For the others the table chooses where to look; the answer is read from the page, so a height still
// estimated costs a few more reads, never a wrong place. A long list or table is one top-level block: its inner blocks
// are listed once per change to what it holds (a second MutationObserver, over the article's subtree, hears an element
// that could be one come or go, not the type set inside them) and searched by halving, so a place read while scrolling
// measures a few dozen boxes however long the block is.
//
// Out of the table: children with no byte range (notes in the margin are absolutely positioned children of the article,
// anywhere down the page). While the article is not laid out (hidden for Source, a hidden tab) nothing is measured: the
// table keeps the page as last shown, and showing it again reports every block whose size differs from then.

import { byteModelOf, firstPastFrom, inputsOfBlocks, settleUnits, type ByteModel, type Document } from '@marxy/core';
import type { RenderRecord } from '../render/incremental.ts';
import { holdsBlocks, innerBlocks, type Block, type BlockList, type NodeMap } from '../render/post.ts';
import type { ProgressiveMount } from '../render/progressive.ts';

/** The Markdown page the article shows: its parse, and the map from an element to its node. */
export interface MountedPage {
  readonly ast: Document;
  readonly nodeMap: NodeMap;
  /** What the page was rendered from: a splice says which blocks it replaced, and the table splices the same records. */
  readonly render?: RenderRecord | null;
}

export interface MountedSetOptions {
  /** The page now, or null when the article shows no Markdown page (a reading, a derived view, plain text, nothing). */
  page(): MountedPage | null;
  /**
   * One grid unit in CSS pixels: the step the baseline grid puts every top on (half the body line box). Counted in
   * anything coarser, a top on a step between two units rounds either way, and a shift of one step above moves the
   * count of some records below and not others.
   */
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
  /** Times the table was spliced for a new parse that replaced a few blocks of the last one. */
  splices: number;
  /** Times readers were told the table moved. */
  told: number;
  /** Places the table answered (`near`, `nearByte`). */
  answers: number;
  /** Times a top-level block's inner blocks were listed. */
  listed: number;
  /** Times the blocks around the reading line were read and kept as last seen (`look`, and again after a move). */
  looks: number;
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
  /**
   * The inner blocks of the top-level blocks around `y` (relative to the article's top), tops relative to the article:
   * what `currentPosition` searches. Null when the table cannot answer (no Markdown page, the article not laid out).
   */
  near(y: number): BlockList | null;
  /** The same around the block holding `byte`: what `scrollTopForPosition` searches. */
  nearByte(byte: number): BlockList | null;
  /**
   * Reads the inner blocks around `y` (relative to the article's top) now and keeps them, tops and all, as the page last
   * seen there; read again at the same `y` on the frame after the table moves. Null: the reader is at the top, nothing to
   * keep, and what was kept is let go. While the table cannot answer (the article hidden) what was last seen is kept as
   * long as `y` lies among its blocks, and let go once it does not.
   */
  look(y: number | null): void;
  /**
   * The blocks kept by the last `look`, as they were then: what a hold reads the reader's place from once the page has
   * moved under it (a width or a face changed, a pane opened). No layout is read. Null when nothing of this page was kept.
   */
  seen(): BlockList | null;
  /**
   * Where the page puts every byte it holds, by the table alone: for a map of the whole page (the spine), which places
   * thousands of marks and cannot measure a block for each. A record's top is its prefix sum of measured heights (an
   * estimate only for a record not yet laid out), and a byte inside a record sits down it by its share of the record's
   * bytes. Two boxes are read, however long the page. Null when the table cannot answer (no Markdown page, nothing
   * mounted, the article not laid out). The answer stands for the table as it is now: ask again after `onMoved`.
   */
  places(): TablePlaces | null;
  /**
   * `fn` is called on the next frame after the table moved, when something read a place from it since it last moved:
   * for a reader that keeps a place it read. `look` and `places` are such reads.
   */
  onMoved(fn: () => void): () => void;
  destroy(): void;
}

/** The page's bytes placed by the table, in CSS pixels from the article's top (`MountedSet.places`). */
export interface TablePlaces {
  /** The y of `byte`, for a byte in the mounted part. */
  yOf(byte: number): number;
  /** The foot of the last record in the page, and the byte it ends at. */
  readonly mountedEnd: number;
  readonly mountedBytes: number;
}

/** Top-level blocks a window reaches each way for one with inner blocks: past figures, rules and notes with none. */
const REACH = 64;
/** Inner blocks a window takes each side of the place, and from the end of a neighbouring block. */
const SPAN = 8;

/** A top-level block's inner blocks, in document order, and where each starts. */
interface Inner {
  readonly els: readonly HTMLElement[];
  readonly starts: readonly number[];
}

export function createMountedSet(article: HTMLElement, opts: MountedSetOptions): MountedSet {
  const RO = opts.ResizeObserver ?? ResizeObserver;
  const MO = opts.MutationObserver ?? MutationObserver;
  const requestFrame = opts.requestFrame ?? ((fn) => requestAnimationFrame(fn));
  const cancelFrame = opts.cancelFrame ?? ((h) => cancelAnimationFrame(h));
  const stats: MountedSetStats = { callbacks: 0, reads: 0, changed: 0, builds: 0, splices: 0, told: 0, answers: 0, listed: 0, looks: 0 };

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
  /** Each top-level block's inner blocks, listed when first asked; forgotten when an element that could be one comes or goes. */
  const innerOf = new Map<Node, Inner>();
  /** The last `look`: where, and what it found, for which parse. */
  let lookY: number | null = null;
  let lookSeen: { readonly ast: Document; readonly blocks: BlockList } | null = null;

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
  const deep = new MO((records) => {
    if (!destroyed) forget(records);
  });

  /** Forgets the inner blocks of the top-level blocks these changes reached. */
  function forget(records: readonly MutationRecord[]): void {
    if (innerOf.size === 0) return;
    for (const r of records) {
      if (r.target === article) {
        for (const n of r.removedNodes) innerOf.delete(n);
        continue;
      }
      // Type set in a block adds and removes spans and text: no inner block comes or goes.
      if (r.type === 'childList' && !someHold(r.addedNodes) && !someHold(r.removedNodes)) continue;
      let top: Node = r.target;
      while (top.parentNode !== null && top.parentNode !== article) top = top.parentNode;
      innerOf.delete(top);
    }
  }

  function someHold(nodes: NodeList): boolean {
    for (const n of nodes) if (holdsBlocks(n)) return true;
    return false;
  }

  function innerList(el: HTMLElement): Inner {
    let got = innerOf.get(el);
    if (got === undefined) {
      stats.listed += 1;
      const els = innerBlocks(el, nodeMap);
      got = { els, starts: els.map((e) => Number(e.getAttribute('data-marxy-s'))) };
      innerOf.set(el, got);
    }
    return got;
  }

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
    if (page !== null && spliceTable(page)) return;
    const old = { model, firstEl, recOf };
    ast = page?.ast ?? null;
    nodeMap = page?.nodeMap ?? new Map();
    model = page ? byteModelOf(page.ast, page.ast.src.end) : null;
    firstEl = [];
    recOf = new Map();
    last = -1;
    lastStale = false;
    dirty.clear();
    innerOf.clear();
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

  /**
   * The table moved onto a parse that a splice made from the one it maps (`RenderRecord.change`): the records of the
   * blocks the splice replaced are replaced, and every other record keeps its height, its flags and its element, those
   * below moved along by the count. The elements that came in are heard as any others are, and only they and the block
   * above them are measured; built again instead, every block in the page would be. False when the page did not come
   * that way (a whole render, a parse the table never saw), and the table is built again.
   */
  function spliceTable(page: MountedPage): boolean {
    const change = page.render?.ast === page.ast ? page.render.change : undefined;
    if (change === undefined || model === null || ast === null || change.before.deref() !== ast) return false;
    const { at, removed, inserted } = change;
    const blocks = page.ast.children;
    const cut = at + removed;
    if (model.count !== ast.children.length || blocks.length !== model.count - removed + inserted) return false;
    // With the first block gone and nothing in its place, the block now first would run from the file's start: rare, built again.
    if (at === 0 && inserted === 0) return false;
    // scale: once per splice, over the elements in the page; no box is read
    for (const [el, j] of recOf) if (j >= at && j < cut && el.parentElement === article) return false;
    // The record above the change runs to the first new block's start, which the change may have moved: it is put in
    // again with the new ones, keeping what was known of it.
    const from = at > 0 ? at - 1 : 0;
    const to = at + inserted;
    const above = at > 0 ? model.record(from) : null;
    const start = from === 0 ? 0 : blocks[from]!.src.start;
    const end = to < blocks.length ? blocks[to]!.src.start : page.ast.src.end;
    model.splice(from, cut - from, inputsOfBlocks(blocks.slice(from, to), start, end));
    if (above !== null) {
      if (above.measured) model.measure(from, above.units);
      model.setMounted(from, above.mounted);
      model.setTypeset(from, above.typeset);
    }
    const shift = inserted - removed;
    const moved = (j: number): number => (j < at ? j : j + shift);
    // scale: once per splice, over the records and the elements in the page; no box is read
    firstEl = firstEl.slice(0, at).concat(new Array<HTMLElement | undefined>(inserted).fill(undefined), firstEl.slice(cut));
    const nextRec = new Map<Element, number>();
    for (const [el, j] of recOf) if (j < at || j >= cut) nextRec.set(el, moved(j));
    recOf = nextRec;
    const wasDirty = [...dirty];
    dirty.clear();
    for (const j of wasDirty) if (j < at || j >= cut) dirty.add(moved(j));
    if (above !== null) dirty.add(from);
    // The blocks below were moved in their provenance, which no observer hears: where their inner blocks start is listed again when asked.
    innerOf.clear();
    if (last >= cut) last += shift;
    else if (last >= at) {
      last = at - 1;
      lastStale = true;
    }
    ast = page.ast;
    nodeMap = page.nodeMap;
    stats.splices += 1;
    return true;
  }

  /** The page and the children it gained or lost since last asked: what every question starts with. */
  function sync(): void {
    syncPage();
    apply(children.takeRecords());
    forget(deep.takeRecords());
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
    const topAt = (i: number): number => Math.round((topPx(i, origin) - zero) / unit);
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
   * The inner blocks around index `at` of `start`'s (`SPAN` each side), measured now relative to the article. Where that
   * reaches an end of `start`'s, the neighbouring top-level blocks lend theirs: back to the last one with inner blocks,
   * its last `SPAN`; on to one whose first inner block `enough` holds for, the first `SPAN` of each, `REACH` at most.
   */
  function windowAround(start: HTMLElement, at: number, enough: (first: HTMLElement) => boolean, counted = true): BlockList {
    const own = innerList(start).els;
    const lo = Math.max(0, at - SPAN);
    const hi = Math.min(own.length, at + SPAN);
    const before: (readonly HTMLElement[])[] = [];
    for (let s = lo > 0 ? null : start.previousElementSibling, n = 0; s !== null && n < REACH; s = s.previousElementSibling, n++) {
      if (!(s instanceof HTMLElement)) continue;
      const inner = innerList(s).els;
      before.push(inner.slice(Math.max(0, inner.length - SPAN)));
      if (inner.length > 0) break;
    }
    const after: (readonly HTMLElement[])[] = [];
    for (let s = hi < own.length ? null : start.nextElementSibling, n = 0; s !== null && n < REACH; s = s.nextElementSibling, n++) {
      if (!(s instanceof HTMLElement)) continue;
      const inner = innerList(s).els;
      after.push(inner.slice(0, SPAN));
      if (inner.length > 0 && enough(inner[0]!)) break;
    }
    const origin = article.getBoundingClientRect().top;
    const out: Block[] = [];
    const take = (els: readonly HTMLElement[]): void => {
      for (const el of els) {
        const rect = el.getBoundingClientRect(); // scale: at most a few times SPAN boxes around one place
        out.push({ el, start: Number(el.getAttribute('data-marxy-s')), top: rect.top - origin, height: rect.height });
      }
    };
    for (let i = before.length - 1; i >= 0; i--) take(before[i]!);
    take(own.slice(lo, hi));
    for (const inner of after) take(inner);
    if (counted) stats.answers += 1;
    return out;
  }

  /** The first of `start`'s inner blocks whose top is below `y`, by halving: a few boxes read, however many it holds. */
  function firstBelow(start: HTMLElement, y: number, origin: number): number {
    const els = innerList(start).els;
    let lo = 0;
    let hi = els.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      // scale: a halving, the log of the block's inner blocks
      if (els[mid]!.getBoundingClientRect().top - origin > y) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }

  /** The first of `start`'s inner blocks that starts past `byte`, by halving over where they start. */
  function firstPast(start: HTMLElement, byte: number): number {
    const starts = innerList(start).starts;
    let lo = 0;
    let hi = starts.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (starts[mid]! > byte) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }

  function near(y: number, counted: boolean): BlockList | null {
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
    const blocks = windowAround(start, firstBelow(start, y, origin), (first) => first.getBoundingClientRect().top - origin > y, counted);
    return blocks.length > 0 ? blocks : null;
  }

  function look(y: number | null): void {
    lookY = y;
    if (y === null) {
      // At the top there is no place to keep: a hold there puts the top back.
      lookSeen = null;
      return;
    }
    const blocks = near(y, false);
    if (blocks === null || ast === null) {
      // Not laid out (hidden for Source, a hidden tab): the page as last shown stays what was seen, while the reading
      // line is still among the blocks kept. Past them the reader has moved on: what was kept would put a hold on
      // whichever of them is nearest, a block the reader no longer sees.
      if (lookSeen !== null && !within(lookSeen.blocks, y)) lookSeen = null;
      return;
    }
    stats.looks += 1;
    lookSeen = { ast, blocks };
  }

  /** Whether `y` lies between the top of the first of `blocks` and the foot of the last. */
  function within(blocks: BlockList, y: number): boolean {
    const first = blocks[0];
    const end = blocks[blocks.length - 1];
    return first !== undefined && end !== undefined && y >= first.top && y <= end.top + end.height;
  }

  function places(): TablePlaces | null {
    const unit = opts.unit();
    if (!(unit > 0) || !ready()) return null;
    const m = model!;
    const end = lastNow();
    const origin = article.getBoundingClientRect().top;
    const zero = topPx(0, origin);
    return {
      mountedEnd: zero + m.topUnits(end + 1) * unit,
      mountedBytes: m.startByte(end + 1),
      yOf: (byte) => zero + m.unitsOfAnchor(m.anchorAtByte(byte)) * unit,
    };
  }

  // The page moved under the reading line with no scroll (a pass set the paragraphs above it, an image came in): what the
  // reader sees there now is what a hold made later should keep.
  listeners.add(() => {
    if (lookY !== null) look(lookY);
  });

  function mountThrough(byte: number): boolean {
    if (!mount || mount.isComplete()) return false;
    const before = article.childElementCount;
    mount.ensureThrough(byte);
    sync();
    return article.childElementCount !== before;
  }

  children.observe(article, { childList: true });
  deep.observe(article, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });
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
    near: (y) => near(y, true),
    nearByte(byte) {
      if (!ready()) return null;
      const start = elementFor(Math.min(lastNow(), model!.indexAtByte(byte)));
      if (!start) return null;
      const blocks = windowAround(start, firstPast(start, byte), (first) => Number(first.getAttribute('data-marxy-s')) > byte);
      return blocks.length > 0 ? blocks : null;
    },
    look,
    places,
    seen() {
      // Kept for another parse (a reload, another document): its bytes are not this page's. Asked without reading the
      // page, so the parse is checked against the one the view shows, not brought up to date.
      const page = opts.page();
      return lookSeen !== null && page !== null && page.ast === lookSeen.ast ? lookSeen.blocks : null;
    },
    onMoved(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    destroy() {
      destroyed = true;
      resize.disconnect();
      children.disconnect();
      deep.disconnect();
      innerOf.clear();
      if (movedFrame !== null) cancelFrame(movedFrame);
      movedFrame = null;
      listeners.clear();
      lookY = null;
      lookSeen = null;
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
