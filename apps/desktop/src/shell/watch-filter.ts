// The webview half of the tree watch: every shell watch emits on the one `fs-watch` channel,
// tagged with its table key, and each `Shell.watch` keeps only its own key's events.

import { comparablePath, normalizePath } from '@marxy/core/src/index-model/paths.ts';
import type { WatchEvent } from '@marxy/shell-api';

/** How many payloads of each kind `createEarlyBuffer` keeps. */
export const EARLY_LIMIT = 256;

/**
 * The `fs-watch` payloads that arrive before `watch_root` has said which key is ours: kept to be
 * replayed once, then forgotten. Bounded: past `limit` ordinary batches the rest are dropped, and a
 * refusal (a payload with a `refused` reason) is kept whatever else was dropped, because it ends the
 * watch. Refusals count apart, so another watch's refusals cannot crowd out ours without bound.
 */
export function createEarlyBuffer(limit: number = EARLY_LIMIT): { add(payload: unknown): void; drain(): unknown[] } {
  let kept: unknown[] = [];
  let batches = 0;
  let refusals = 0;
  const isRefusal = (payload: unknown) =>
    typeof payload === 'object' && payload !== null && typeof (payload as { refused?: unknown }).refused === 'string';
  return {
    add(payload) {
      if (isRefusal(payload)) {
        if (refusals >= limit) return;
        refusals++;
      } else {
        if (batches >= limit) return;
        batches++;
      }
      kept.push(payload);
    },
    /** What was kept, in arrival order. The buffer is empty afterwards. */
    drain() {
      const out = kept;
      kept = [];
      batches = 0;
      refusals = 0;
      return out;
    },
  };
}

/**
 * What names a watched file as the one who asked for the watch names it: `asked` is the folder as they gave it, `folder` as the
 * shell resolved it and as its events name it (through every link, a share by its verbatim name, in the disk's own case).
 * One that is not in the folder, where a document linked in it is, keeps the shell's name, with `/` between its parts.
 */
export function spelledAsAsked(asked: string, folder: string): (path: string) => string {
  const inside = (dir: string): string => (dir.endsWith('/') ? dir : `${dir}/`);
  const theirs = inside(normalizePath(asked));
  const real = inside(comparablePath(folder));
  return (path) => {
    const at = comparablePath(path);
    return at.startsWith(real) ? theirs + at.slice(real.length) : normalizePath(path);
  };
}

/** What `unwatch_root` rejects with (a bare string) for a watch the shell no longer holds. */
export function isNotWatching(err: unknown): boolean {
  const text = typeof err === 'string' ? err : err instanceof Error ? err.message : '';
  return text.startsWith('not watching');
}

const KINDS: ReadonlySet<string> = new Set(['modified', 'created', 'removed', 'renamed']);

/**
 * The events of an `fs-watch` payload (`{ key, events }`) whose key is `key`, else `[]`. Anything
 * malformed yields nothing: a payload that is not that shape, and any event in it that is not a
 * `WatchEvent`.
 */
export function eventsForWatch(payload: unknown, key: string): WatchEvent[] {
  if (typeof payload !== 'object' || payload === null) return [];
  const { key: from, events } = payload as { key?: unknown; events?: unknown };
  if (from !== key || !Array.isArray(events)) return [];
  const out: WatchEvent[] = [];
  for (const event of events as unknown[]) {
    if (typeof event !== 'object' || event === null) continue;
    const { kind, path, to } = event as { kind?: unknown; path?: unknown; to?: unknown };
    if (typeof kind !== 'string' || !KINDS.has(kind) || typeof path !== 'string') continue;
    if (to !== undefined && typeof to !== 'string') continue;
    out.push(to === undefined ? { kind: kind as WatchEvent['kind'], path } : { kind: kind as WatchEvent['kind'], path, to });
  }
  return out;
}

/**
 * The reason an `fs-watch` payload gives for ending the watch under `key` (`{ key, events: [],
 * refused }`), else undefined: another watch's payload, an ordinary batch, or anything malformed.
 */
export function refusalForWatch(payload: unknown, key: string): string | undefined {
  if (typeof payload !== 'object' || payload === null) return undefined;
  const { key: from, refused } = payload as { key?: unknown; refused?: unknown };
  return from === key && typeof refused === 'string' ? refused : undefined;
}
