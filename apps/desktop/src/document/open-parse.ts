// The Markdown parse a large document gets in slices or in a worker, and the one a plain reading leaves for later.
// Part of `createOpenPath` (open.ts): its state is the one object in open-state.ts, read at call time.
import { lastChunkedParse, parseMarkdownChunked, slicesWithin, type Document } from '@marxy/core';
import { UNCUT_SLICE_BYTES } from '@marxy/core/src/reading/lines.ts';
import { buildNodeMapInSlices } from '../render/post.ts';
import { parseInWorker, parseWorkerAvailable } from './parse-worker.ts';
import { yieldToEventLoop } from '../startup/yield.ts';
import { type DocumentStore } from './store.ts';
import type { OpenCtx } from './open-state.ts';

export function createParsing(c: OpenCtx) {
  const { view } = c;
  const s = c.state;

  /**
   * The Markdown parse a plain reading left for later, made in slices once its page is complete and handed to its store,
   * so the first thing that needs it (a click's selection, Source, the outline) finds it made instead of making it whole.
   */
  async function parseBehind(store: DocumentStore, file: string): Promise<void> {
    const bytes = store.snapshot().buffer.bytes;
    const stale = (): boolean => s.closed || s.current !== store || store.parsed() || store.snapshot().buffer.bytes !== bytes;
    // Where no worker can make it, a text the slices cannot cut (no blank line: one paragraph, a long task of its own)
    // is not parsed behind its page: the store makes the parse if something asks for it.
    const uncut = (): boolean => !slicesWithin(bytes, UNCUT_SLICE_BYTES);
    if (!parseWorkerAvailable() && uncut()) return;
    try {
      // After the page's own idle mount, which the slices would otherwise starve.
      await view.contentComplete();
      if (stale()) return;
      const inWorker = await parseInWorker(bytes, file, stale);
      if (inWorker === 'none' && uncut()) return;
      const ast = inWorker !== 'none' ? inWorker : await parseMarkdownChunked(bytes, { file, yieldNow: yieldToEventLoop, aborted: stale });
      const nodeMap = await buildNodeMapInSlices(ast, yieldToEventLoop, undefined, stale);
      if (!stale()) store.takeParse(bytes, { ast, nodeMap });
    } catch (error) {
      if (!stale()) console.warn('marxy: the parse behind a plain reading failed', error);
    }
  }

  /**
   * The parse of a large Markdown document for its page: in a worker, so this thread only receives it, or where no worker
   * can start, in slices here as before. `as` is what the `parsed` mark says of it: `worker`, or `slices=<n>`.
   */
  async function parseLarge(bytes: Uint8Array, file: string, aborted: () => boolean): Promise<{ ast: Document; as: string }> {
    const inWorker = await parseInWorker(bytes, file, aborted);
    if (inWorker !== 'none') return { ast: inWorker, as: 'worker' };
    const ast = await parseMarkdownChunked(bytes, { file, yieldNow: yieldToEventLoop, aborted });
    const stats = lastChunkedParse();
    return { ast, as: `slices=${stats.kind === 'slices' ? stats.slices : 0}` };
  }

  return { parseBehind, parseLarge };
}
