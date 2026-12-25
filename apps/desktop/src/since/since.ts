// What another program changed in an open file since the reader last had it in front of them: the bytes it is compared
// with, the places that differ, and the walk through them (`w`). One record per file a tab holds, in memory only and gone
// with the tab: Marxy keeps no record of what was read.
//
// The bytes compared with stay the same however many rewrites follow, until the reader has seen what is new: a second
// rewrite never hides the first. Seen is: walked to the end, put away, or read as a page of two sides. A save of the
// reader's own ends the comparison, since the file is then theirs. A file that only grows by nature (a log, a transcript)
// says nothing when it grows.
//
// Nothing here draws, writes or reads a file: every byte is one a document's store already held.
import { changedPlaces, contentHash, diffLines, pageLangOf, sameFilePath, splitLines, type ChangedPlace, type ChangedPlaces } from '@marxy/core';
import { mapRange, reloadSplice } from '../depths/depth-maths.ts';
import { isArchiveEntry } from '../document/entries.ts';
import { isGlanceStore } from '../document/open-glance.ts';
import type { DocumentSnapshot, DocumentStore, Transition } from '../document/store.ts';
import { isUntitled } from '../document/untitled.ts';
import { lands, remap, type PathMove } from '../files/moved.ts';

/** The largest file whose earlier bytes are kept, and the most kept for tabs no pane shows; the oldest go first. */
export const KEPT_FILE_MAX = 8 * 1024 * 1024;
export const KEPT_ALL_MAX = 32 * 1024 * 1024;
/** The places are worked out this long after the last rewrite, and at the latest this long after the first of a burst. */
const SETTLE_MS = 200;
const SETTLE_MOST_MS = 1000;
/** The longest a comparison may hold the window; past it the places are coarser (`ChangedPlaces.exact`). */
const COMPARE_MS = 120;

/** Whether a file read as `kind` only grows by its nature, so growing is no news: a log, a transcript or any file of JSON lines. */
export const growsByNature = (path: string, kind: string | null): boolean => pageLangOf(path, kind) === 'log' || /\.(jsonl|ndjson)$/i.test(path);

export interface SincePlace extends ChangedPlace {
  /** Where the place starts and ends in the text on the page: the reader's unsaved edits have moved it from the file's. */
  readonly start: number;
  readonly end: number;
}

/** What is new in a file, as the head, the page and the spine say it. */
export interface Since {
  /** The bytes the reader last had in front of them; null when they are not held (`lost`). */
  readonly base: Uint8Array | null;
  /** Why there is nothing to compare with though the file changed: too big to keep, or let go for newer ones. */
  readonly lost: 'large' | 'memory' | null;
  /** True until the reader has seen what is new. */
  readonly unseen: boolean;
  /** Null until worked out, and when the two are too different in size or lines to compare. */
  readonly places: readonly SincePlace[] | null;
  readonly found: Pick<ChangedPlaces, 'whole' | 'spacing' | 'exact'> | null;
  /** The places are being worked out; the ones here are of an older version of the file. */
  readonly working: boolean;
  /** While the marks are up: the place the reader is at, in `places`. */
  readonly at: number | null;
}

/** What a press of the key came to. */
export type SinceStep =
  /** Nothing another program changed, or only line endings and blank lines, or nothing to compare with. */
  | { readonly kind: 'none' | 'spacing' | 'large' | 'memory' | 'incomparable' }
  /** Nearly every line is new: no places to walk. */
  | { readonly kind: 'whole' }
  | { readonly kind: 'place'; readonly place: SincePlace; readonly at: number; readonly of: number }
  /** The last place was behind: the marks are away. */
  | { readonly kind: 'end' };

export interface SinceTracker {
  /** What is new in the file at `path`, open in a pane; null when nothing is. */
  of(path: string): Since | null;
  /** The next place in `path` from `from`, the byte at the top of the reader's view; the marks go up with the first and away after the last. */
  step(path: string, from: number): SinceStep;
  /** The marks go away, and what they showed is seen. False when none were up. */
  putAway(path: string): boolean;
  /** The reader has read what is new another way (the page of two sides). */
  seen(path: string): void;
  /**
   * Marxy wrote `now` over `was` in the file at `path`. In a pane its own transitions say so; one no pane shows (changes
   * staged across files, saved from its tab) is the reader's own text, and nothing new when they come back to it. Over
   * another program's change they have not been told of, that change is still new.
   */
  saved(path: string, was: Uint8Array | null, now: Uint8Array): void;
  /** `cb` hears the path of a file whose answer may have changed. */
  onChange(cb: (path: string) => void): () => void;
  /** The tabs' files now: what is kept for any other goes. */
  retain(paths: readonly string[]): void;
  /** The file is read another way from now on (its encoding): what was kept is not comparable. */
  forget(path: string): void;
  moved(move: PathMove): void;
  /** The bytes kept that no open document holds: for the tests of the limit. */
  keptBytes(): number;
  destroy(): void;
}

export interface SinceDeps {
  /** The stores the panes show now, each with the kind its page is read as. */
  shown(): readonly { readonly store: DocumentStore; readonly grows: boolean }[];
  /** `cb` runs when a pane's document opens, changes or closes. */
  onAnyDocumentChange(cb: () => void): () => void;
  /** For tests: the limits, and the wait before the places are worked out. */
  readonly limits?: { readonly file?: number; readonly all?: number };
  readonly wait?: (fn: () => void, ms: number) => () => void;
}

interface Record_ {
  path: string;
  /** The file's bytes last in front of the reader, or null when they were not kept; `size` and `hash` tell a change then. */
  held: Uint8Array | null;
  size: number;
  hash: string | null;
  base: Uint8Array | null;
  lost: Since['lost'];
  unseen: boolean;
  places: SincePlace[] | null;
  found: Since['found'];
  /** The places are of an older pair of bytes. */
  stale: boolean;
  walk: { at: number; readonly first: number } | null;
  store: DocumentStore | null;
  offStore: () => void;
  grows: boolean;
  /** The bytes the page showed at the last transition: a reload that leaves them alone shows the reader nothing new. */
  page: Uint8Array | null;
  waiting: (() => void) | null;
  waitingSince: number;
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a === b || (a.length === b.length && startsWith(a, b));
function startsWith(whole: Uint8Array, start: Uint8Array): boolean {
  if (whole.length < start.length) return false;
  for (let i = 0; i < start.length; i++) if (whole[i] !== start[i]) return false;
  return true;
}

const byTimer = (fn: () => void, ms: number): (() => void) => {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
};

export function createSince(deps: SinceDeps): SinceTracker {
  const fileMax = deps.limits?.file ?? KEPT_FILE_MAX;
  const allMax = deps.limits?.all ?? KEPT_ALL_MAX;
  const wait = deps.wait ?? byTimer;
  /** Oldest looked at first: the order they are let go in. */
  const records = new Map<string, Record_>();
  const listeners = new Set<(path: string) => void>();

  const tell = (path: string): void => {
    for (const cb of [...listeners]) {
      try {
        cb(path);
      } catch (e) {
        console.warn('marxy: a listener for what changed threw', e);
      }
    }
  };

  /** Nothing is new in `r`'s file. */
  const settle = (r: Record_): void => {
    r.base = null;
    r.lost = null;
    r.unseen = false;
    r.places = null;
    r.found = null;
    r.stale = false;
    r.walk = null;
    r.waiting?.();
    r.waiting = null;
  };

  const hold = (r: Record_, disk: Uint8Array): void => {
    r.held = disk.length <= fileMax ? disk : null;
    r.size = disk.length;
    r.hash = null;
  };

  /** Works out the places now, when they are of older bytes. */
  function compare(r: Record_): void {
    if (!r.stale) return;
    r.waiting?.();
    r.waiting = null;
    r.stale = false;
    // unfolded: the places are on the page as it is drawn; a fold comes as a change, and moves them
    const snap = r.store?.snapshot();
    if (!r.base || !r.held || !snap) return;
    const was = r.walk && r.places ? r.places[r.walk.at] : null;
    const found = changedPlaces(r.base, r.held, { maxMs: COMPARE_MS });
    r.found = found && { whole: found.whole, spacing: found.spacing, exact: found.exact };
    const page = snap.buffer.bytes;
    const edited = page !== r.held && !sameBytes(page, r.held);
    r.places = found && placesOnPage(found.places, edited ? { before: r.held, after: page } : null);
    if (r.walk) {
      // The marks stay up through another rewrite, at the place nearest the one the reader was at.
      const list = r.places ?? [];
      const at = was ? list.findIndex((p) => p.end >= was.start) : 0;
      r.walk = list.length === 0 || found?.whole ? null : { at: at < 0 ? list.length - 1 : at, first: at < 0 ? list.length - 1 : at };
    }
  }

  const later = (r: Record_): void => {
    r.stale = true;
    const now = Date.now();
    if (r.waiting) r.waiting();
    else r.waitingSince = now;
    r.waiting = wait(() => {
      r.waiting = null;
      compare(r);
      tell(r.path);
    }, Math.min(SETTLE_MS, Math.max(0, r.waitingSince + SETTLE_MOST_MS - now)));
  };

  /** Whether `disk` is the file as last held: by its bytes, else by what was noted of them. */
  const asHeld = (r: Record_, disk: Uint8Array): boolean =>
    r.held ? sameBytes(r.held, disk) : r.size === disk.length && (r.hash === null || r.hash === contentHash(disk));

  /**
   * The file as `disk` is what the reader now has in front of them. `appended`: it only gained bytes at its end. `known`:
   * the page changed with it, so it is not as it was, whatever its size says.
   */
  function arrive(r: Record_, disk: Uint8Array, appended = false, known = false): void {
    if (r.held === disk) return;
    if (!(known && r.held === null) && asHeld(r, disk)) return hold(r, disk);
    const before = r.held;
    if (r.grows && (appended || before === null || startsWith(disk, before))) {
      hold(r, disk);
      if (r.unseen && r.base) later(r);
      else settle(r);
      return;
    }
    const reason = disk.length > fileMax || (before === null && r.hash === null) ? 'large' : 'memory';
    hold(r, disk);
    // Still unseen, or being walked: the earlier bytes stay the ones compared with.
    if (!(r.base && (r.unseen || r.walk))) {
      if (r.lost && r.unseen) return;
      settle(r);
      r.base = before;
    }
    if (r.base === null || r.held === null) {
      settle(r);
      r.lost = reason;
      r.unseen = true;
      return;
    }
    if (sameBytes(r.base, disk)) return settle(r);
    r.unseen = true;
    later(r);
  }

  function changed(r: Record_, snap: DocumentSnapshot, change: Transition): void {
    if (change.kind === 'close') return;
    const pageWas = r.page;
    const page = snap.buffer.bytes;
    r.page = page;
    if (change.kind === 'save') {
      settle(r);
      if (snap.disk) hold(r, snap.disk);
    } else if (change.kind === 'reload' && snap.disk) {
      // The file became what the page already showed (the reader's own text, written by another program): nothing new.
      if (pageWas === page) {
        settle(r);
        hold(r, snap.disk);
      } else {
        if (r.places && pageWas) r.places = moveAll(r, throughEdits(pageWas, page));
        arrive(r, snap.disk, change.appended !== undefined, true);
      }
    } else if (pageWas !== page && r.places && !r.stale) {
      // The reader's own edit: a place it touched is one they have seen.
      const to = pageWas ? throughEdits(pageWas, page) : () => null;
      r.places = moveAll(r, (p) => to(p) ?? mapRange(change, p));
      if (r.walk && r.places.length === 0) away(r);
    } else if (pageWas === page) return;
    trim();
    tell(r.path);
  }

  /** The places moved by `to`, the ones it loses dropped, with the walk kept at the same one or the next. */
  function moveAll(r: Record_, to: (p: SincePlace) => { readonly start: number; readonly end: number } | null): SincePlace[] {
    const out: SincePlace[] = [];
    let at = r.walk?.at ?? 0;
    let first = r.walk?.first ?? 0;
    (r.places ?? []).forEach((p, i) => {
      const range = to(p);
      if (range) out.push({ ...p, start: range.start, end: range.end });
      else {
        if (r.walk && i < r.walk.at) at--;
        if (r.walk && i < r.walk.first) first--;
      }
    });
    if (r.walk) r.walk = { at: Math.max(0, Math.min(at, out.length - 1)), first: Math.max(0, Math.min(first, out.length - 1)) };
    return out;
  }

  const away = (r: Record_): void => {
    r.walk = null;
    r.unseen = false;
  };

  /** Lets go of the earlier bytes of the files looked at longest ago, past the limit; which file changed is still known. */
  function trim(): void {
    let kept = 0;
    const behind: Record_[] = [];
    for (const r of [...records.values()].reverse()) {
      if (r.store) continue;
      const bytes = (r.held?.length ?? 0) + (r.base?.length ?? 0);
      if (kept + bytes > allMax) behind.push(r);
      else kept += bytes;
    }
    for (const r of behind) {
      if (r.held) r.hash = contentHash(r.held);
      r.held = null;
      const unseen = r.unseen;
      settle(r);
      r.unseen = unseen;
      if (unseen) r.lost = 'memory';
    }
  }

  function sync(): void {
    const now = new Map<DocumentStore, boolean>();
    for (const { store, grows } of deps.shown()) if (!isGlanceStore(store)) now.set(store, grows);
    const touched: string[] = [];
    for (const r of records.values()) {
      if (!r.store || now.has(r.store)) continue;
      r.offStore();
      r.store = null;
      r.page = null;
      r.walk = null;
      touched.push(r.path);
    }
    for (const [store, grows] of now) {
      // unfolded: where following starts; what is typed comes as a change once it is folded in
      const snap = store.snapshot();
      const { path, disk } = snap;
      if (disk === null || isUntitled(path) || isArchiveEntry(path)) continue;
      let r = records.get(path);
      if (r?.store === store) {
        r.grows = grows;
        continue;
      }
      if (!r) {
        r = { path, held: null, size: 0, hash: null, base: null, lost: null, unseen: false, places: null, found: null, stale: false, walk: null, store: null, offStore: () => {}, grows, page: null, waiting: null, waitingSince: 0 };
        hold(r, disk);
      } else {
        r.offStore();
        r.grows = grows;
      }
      // Last in the order: the one looked at now.
      records.delete(path);
      records.set(path, r);
      const mine = r;
      r.store = store;
      r.page = snap.buffer.bytes;
      r.offStore = store.subscribe((s, change) => {
        if (change.kind === 'rename') rename(change.from, change.to);
        else if (change.kind === 'save' && change.renamedFrom !== undefined) rename(change.renamedFrom, change.path);
        changed(mine, s, change);
      });
      arrive(r, disk);
      if (r.base && r.places === null && r.held) later(r);
      touched.push(path);
    }
    if (touched.length === 0) return;
    trim();
    for (const path of touched) tell(path);
  }

  function rename(from: string, to: string): void {
    const r = records.get(from);
    if (!r || from === to) return;
    const other = records.get(to);
    if (other) drop(other);
    records.delete(from);
    r.path = to;
    records.set(to, r);
    tell(from);
  }

  const drop = (r: Record_): void => {
    r.offStore();
    r.waiting?.();
    records.delete(r.path);
  };

  const off = deps.onAnyDocumentChange(sync);
  sync();

  return {
    of(path) {
      const r = records.get(path);
      if (!r?.store || (r.base === null && r.lost === null)) return null;
      return { base: r.base, lost: r.lost, unseen: r.unseen, places: r.places, found: r.found, working: r.stale, at: r.walk?.at ?? null };
    },
    step(path, from) {
      const r = records.get(path);
      if (!r || !r.store) return { kind: 'none' };
      if (r.lost) {
        r.unseen = false;
        tell(path);
        return { kind: r.lost };
      }
      if (!r.base) return { kind: 'none' };
      compare(r);
      const places = r.places;
      if (places === null) {
        away(r);
        tell(path);
        return { kind: 'incomparable' };
      }
      if (r.found?.whole || places.length === 0) {
        const kind = r.found?.whole ? 'whole' : r.found?.spacing ? 'spacing' : 'none';
        away(r);
        tell(path);
        return { kind };
      }
      if (r.walk) {
        const next = (r.walk.at + 1) % places.length;
        if (next === r.walk.first) {
          away(r);
          tell(path);
          return { kind: 'end' };
        }
        r.walk = { at: next, first: r.walk.first };
      } else {
        const below = places.findIndex((p) => p.end >= from);
        const first = below < 0 ? 0 : below;
        r.walk = { at: first, first };
      }
      tell(path);
      return { kind: 'place', place: places[r.walk.at]!, at: r.walk.at, of: places.length };
    },
    putAway(path) {
      const r = records.get(path);
      if (!r?.walk) return false;
      away(r);
      tell(path);
      return true;
    },
    seen(path) {
      const r = records.get(path);
      if (!r || !(r.unseen || r.walk)) return;
      away(r);
      tell(path);
    },
    saved(path, was, now) {
      const r = records.get(path);
      if (!r || r.store || !was || r.unseen || !asHeld(r, was)) return;
      settle(r);
      hold(r, now);
      trim();
    },
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    retain(paths) {
      for (const r of [...records.values()]) if (r.store === null && !paths.some((p) => sameFilePath(p, r.path))) drop(r);
    },
    forget(path) {
      const r = records.get(path);
      if (!r) return;
      drop(r);
      tell(path);
    },
    moved(move) {
      for (const r of [...records.values()]) {
        const to = remap(move, r.path);
        if (to !== null) rename(r.path, to);
        else if (r.store === null && lands(move, r.path)) drop(r);
      }
    },
    keptBytes() {
      let n = 0;
      for (const r of records.values()) if (!r.store) n += (r.held?.length ?? 0) + (r.base?.length ?? 0);
      return n;
    },
    destroy() {
      off();
      for (const r of [...records.values()]) drop(r);
      listeners.clear();
    },
  };
}

/** The places of the file on disk where they stand on the page: through the reader's unsaved edits, when there are any. */
function placesOnPage(places: readonly ChangedPlace[], edits: { readonly before: Uint8Array; readonly after: Uint8Array } | null): SincePlace[] {
  if (!edits) return [...places];
  const to = throughEdits(edits.before, edits.after);
  return places.flatMap((p) => {
    const range = to(p);
    return range ? [{ ...p, start: range.start, end: range.end }] : [];
  });
}

interface Range {
  readonly start: number;
  readonly end: number;
}
type Splice = ReturnType<typeof reloadSplice>;

/** One character a byte, so a line's length is its length in bytes whatever the file's encoding. */
const BYTES = new TextDecoder('windows-1252');

/**
 * Where a range of `before` is in `after`; null for one an edit took the start of. What was typed in Source comes as one
 * splice from the first edit to the last, so a range inside it is looked for between the edits: by lines, then by the
 * words of the lines that differ.
 */
function throughEdits(before: Uint8Array, after: Uint8Array): (r: Range) => Range | null {
  const all = reloadSplice(before, after);
  let parts: Splice[] | null = null;
  return (r) => {
    if (r.end <= all.start || r.start >= all.start + all.removed) return through(all, r);
    parts ??= editsIn(before, after, all);
    let out: Range | null = r;
    for (const s of parts) out = out && through(s, out);
    return out;
  };
}

function through(s: Splice, r: Range): Range | null {
  const cut = s.start + s.removed;
  const delta = s.inserted - s.removed;
  if (cut <= r.start) return { start: r.start + delta, end: r.end + delta };
  if (s.start >= r.end) return r;
  if (s.start < r.start || (s.start === r.start && cut > r.end)) return null;
  if (cut > r.end) return { start: r.start, end: s.start + s.inserted };
  return r.end + delta > r.start ? { start: r.start, end: r.end + delta } : null;
}

/** The edits `all` spans, last first, in the bytes of `before`. */
function editsIn(before: Uint8Array, after: Uint8Array, all: Splice): Splice[] {
  const until = Date.now() + COMPARE_MS;
  // Whole lines: the splice starts and ends inside the first and the last one edited.
  let head = all.start;
  while (head > 0 && before[head - 1] !== 10) head--;
  let cut = all.start + all.removed;
  while (cut < before.length && before[cut - 1] !== 10) cut++;
  const a = before.subarray(head, cut);
  const b = after.subarray(head, cut + after.length - before.length);
  const split = (x: Uint8Array, y: Uint8Array, at: number, words: boolean): Splice[] => {
    const text = (bytes: Uint8Array): string => (words ? BYTES.decode(bytes).replaceAll(' ', '\n') : BYTES.decode(bytes));
    const [was, now] = [text(x), text(y)];
    const ops = diffLines(was, now, { maxMs: Math.max(0, until - Date.now()) });
    const one = (from: number, to: number, start: number, end: number): Splice => {
      const s = reloadSplice(x.subarray(from, to), y.subarray(start, end));
      return { ...s, start: at + from + s.start };
    };
    if (ops === null) return [one(0, x.length, 0, y.length)];
    const [wasAt, nowAt] = [startsOf(was), startsOf(now)];
    const out: Splice[] = [];
    let i = 0;
    let j = 0;
    const put = (from: number, to: number): void => {
      const [x0, x1, y0, y1] = [wasAt[i]!, wasAt[from]!, nowAt[j]!, nowAt[to]!];
      if (x0 === x1 && y0 === y1) return;
      if (words || x0 === x1 || y0 === y1) out.push(one(x0, x1, y0, y1));
      else out.push(...split(x.subarray(x0, x1), y.subarray(y0, y1), at + x0, true).reverse());
    };
    for (const op of ops) {
      if (op.kind !== 'equal') continue;
      put(op.aStart, op.bStart);
      i = op.aEnd;
      j = op.bEnd;
    }
    put(wasAt.length - 1, nowAt.length - 1);
    return out.reverse();
  };
  return split(a, b, head, false);
}

/** Where each line of `text` starts, and the end of the last. */
function startsOf(text: string): number[] {
  const out = [0];
  for (const line of splitLines(text, 'any')) out.push(out[out.length - 1]! + line.length);
  return out;
}
