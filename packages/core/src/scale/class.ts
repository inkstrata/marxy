// The scale class: what the record's numbers add up to, decided in one place. The record (`record.ts`) holds facts and no
// decision; this holds the thresholds and the verdict, and nothing else does. A feature asks `scaleClass` or `scaleTraits`
// and does what it does for a heavy or huge file in its own words; it keeps no size constant of its own.
//
// Classes go by what the page will cost, with bytes as the backstop that holds before there is a parse (windowed-pages
// D-02; large-files D-02): heavy from 1 MiB, from 5,000 blocks, or from 25,000 predicted nodes (from the Windows measurement run, #831,
// `work/runs/2026-11-27-scale-measure`; windowed-pages D-02 says about 20,000, and `NODE_BUDGET` is the stricter 10,000 the mounting
// policy will use). That run also put Markdown huge past about 90,000 nodes; there is no node threshold for huge here yet, so a
// page that is big in nodes but under 5 MiB is only heavy; huge
// from 5 MiB, where the lines reading begins. A line past 10,000 bytes (or a file whose lines average over 1,000) is its
// own axis, as in every surveyed editor, and says nothing of the class. Pure: no DOM.
import type { ScaleRecord } from './record.ts';

/** Bytes from which a file is heavy (1 MiB). Holds before the file is parsed. */
export const HEAVY_BYTES = 1024 * 1024;
/** Blocks (as `ParseScale.blocks` counts them) from which a parsed file is heavy. */
export const HEAVY_BLOCKS = 5_000;
/** Predicted page nodes from which a parsed file is heavy. */
export const HEAVY_NODES = 25_000;
/** Bytes from which a file is huge (5 MiB, 5,242,880): the lines reading begins here (`reading/lines.ts`). */
export const HUGE_BYTES = 5 * 1024 * 1024;
/** A line longer than this many bytes is a long line. */
export const LONG_LINE_BYTES = 10_000;
/** A file whose lines average more than this many bytes (and that is past `LONG_LINE_BYTES` in all) is a long-line file. */
export const LONG_LINE_MEAN = 1_000;

export type ScaleClass = 'normal' | 'heavy' | 'huge';

/** What put a file past normal: the first that holds, in this order. */
export type ScaleWhy = 'bytes' | 'blocks' | 'nodes';

export interface ScaleTraits {
  readonly class: ScaleClass;
  /** Why it is heavy or huge; null for a normal file. */
  readonly why: ScaleWhy | null;
  /** A line (or the average line) is past the long-line limits, whatever the class. */
  readonly longLine: boolean;
}

/** True when the record has a line past `LONG_LINE_BYTES`, or lines averaging past `LONG_LINE_MEAN`. */
export function hasLongLine(scale: ScaleRecord): boolean {
  if (scale.longestLine > LONG_LINE_BYTES) return true;
  return scale.bytes > LONG_LINE_BYTES && scale.bytes / scale.lines > LONG_LINE_MEAN;
}

/** The class and the long-line trigger of `scale`. Parse facts count when the record has them; bytes always do. */
export function scaleTraits(scale: ScaleRecord): ScaleTraits {
  const longLine = hasLongLine(scale);
  if (scale.bytes >= HUGE_BYTES) return { class: 'huge', why: 'bytes', longLine };
  if (scale.bytes >= HEAVY_BYTES) return { class: 'heavy', why: 'bytes', longLine };
  if (scale.blocks !== undefined && scale.blocks >= HEAVY_BLOCKS) return { class: 'heavy', why: 'blocks', longLine };
  if (scale.predictedNodes !== undefined && scale.predictedNodes >= HEAVY_NODES) return { class: 'heavy', why: 'nodes', longLine };
  return { class: 'normal', why: null, longLine };
}

/** The class of `scale`: `normal`, `heavy` or `huge`. */
export function scaleClass(scale: ScaleRecord): ScaleClass {
  return scaleTraits(scale).class;
}

const RANK: Readonly<Record<ScaleClass, number>> = { normal: 0, heavy: 1, huge: 2 };

/**
 * The sentence a page says once about what it turned down, or null when there is nothing to say: the file is normal and has no
 * long line, or no feature turned anything down (`turnedDown` is each feature's own short phrase, "colour past the first
 * screen"). The sentence names the cause in the reader's terms (size, or a long line) and lists what is off.
 */
export function scaleNoticeText(scale: ScaleRecord, turnedDown: readonly string[]): string | null {
  const t = scaleTraits(scale);
  if (turnedDown.length === 0 || (t.class === 'normal' && !t.longLine)) return null;
  const long = `a very long line (${scale.longestLine.toLocaleString('en-US')} bytes)`;
  const cause =
    t.class === 'normal'
      ? `This file has ${long}`
      : t.longLine
        ? `This is a ${t.class} file (${sizeWords(scale.bytes)}) with ${long}`
        : `This is a ${t.class} file (${sizeWords(scale.bytes)})`;
  return `${cause}, so ${listWords(turnedDown)} ${turnedDown.length === 1 ? 'is' : 'are'} turned down.`;
}

/**
 * Says each notice once. `take` returns the sentence the first time a document (`key`: its path, or any id) reaches a class or
 * the long-line trigger with something turned down, and null after, until the document reaches a higher class or gains a
 * long line it had not (shrinking back and growing again says nothing twice). `forget` clears a document that was closed.
 */
export function scaleNoticeOnce(): {
  take(key: string, scale: ScaleRecord, turnedDown: readonly string[]): string | null;
  forget(key: string): void;
} {
  const said = new Map<string, { rank: number; longLine: boolean }>();
  return {
    take(key, scale, turnedDown) {
      const text = scaleNoticeText(scale, turnedDown);
      if (text === null) return null;
      const t = scaleTraits(scale);
      const before = said.get(key);
      const rank = RANK[t.class];
      if (before !== undefined && rank <= before.rank && (!t.longLine || before.longLine)) return null;
      said.set(key, { rank: Math.max(rank, before?.rank ?? 0), longLine: t.longLine || (before?.longLine ?? false) });
      return text;
    },
    forget(key) {
      said.delete(key);
    },
  };
}

function sizeWords(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024)).toLocaleString('en-US')} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function listWords(items: readonly string[]): string {
  if (items.length <= 2) return items.join(' and ');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
