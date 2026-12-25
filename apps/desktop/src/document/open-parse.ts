// The Markdown parse a large document gets in slices or in a worker, and the one a plain reading leaves for later.
// Part of `createOpenPath` (open.ts): its state is the one object in open-state.ts, read at call time.
import { lastChunkedParse, parseMarkdownChunked, slicesWithin, UNCUT_SLICE_BYTES, type Document } from '@marxy/core';
import { buildNodeMap, buildNodeMapInSlices } from '../render/post.ts';
import { type FirstPartAsked, parseInWorker, parseWorkerAvailable } from './parse-worker.ts';
import { yieldToEventLoop } from '../startup/yield.ts';
import { type DocumentStore } from './store.ts';
import type { OpenCtx } from './open-state.ts';
import type { FirstPart } from '../view/first-screen.ts';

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
  async function parseLarge(bytes: Uint8Array, file: string, aborted: () => boolean, first?: FirstPartAsked): Promise<{ ast: Document; as: string }> {
    const inWorker = await parseInWorker(bytes, file, aborted, first);
    if (inWorker !== 'none') return { ast: inWorker, as: 'worker' };
    const ast = await parseMarkdownChunked(bytes, { file, yieldNow: yieldToEventLoop, aborted });
    const stats = lastChunkedParse();
    return { ast, as: `slices=${stats.kind === 'slices' ? stats.slices : 0}` };
  }

  /**
   * The first part of a large document's parse (core's `parseFirstPart`, at least `size` bytes of it), as soon as the
   * worker has it, with the whole to follow; or the whole, as `parseLarge` gives it, where the file has no first part or
   * no worker can make one. `aborted` is asked until the whole is in.
   */
  function parseFromFirst(
    bytes: Uint8Array,
    file: string,
    size: number,
    aborted: () => boolean,
  ): Promise<{ readonly part: Document; readonly whole: Promise<Document> } | { readonly ast: Document; readonly as: string }> {
    return new Promise((resolve, reject) => {
      const whole = parseLarge(bytes, file, aborted, {
        size,
        take: (part) => {
          if (part === null) return;
          const rest = whole.then((made) => made.ast);
          // An open that ends before its page is shown leaves nobody to hear that the rest was given up.
          rest.catch(() => undefined);
          resolve({ part, whole: rest });
        },
      });
      // Rejects for the caller while it waits for either answer; once it has the part, the part's `whole` tells it.
      whole.then(resolve, reject);
    });
  }

  /**
   * What the view is handed to show `ahead.part` before the rest: `whole` settles once `store`, made without a parse, has
   * taken the whole one. Rejects with the parse's own `Abandoned`; the view that waits for it hears that.
   */
  function firstPartOf(store: DocumentStore, ahead: { readonly part: Document; readonly whole: Promise<Document> }): FirstPart {
    const { bytes } = store.snapshot().buffer; // unfolded: whose parse is being made: compared, never shown
    const whole = ahead.whole.then(async (ast) => {
      const gone = (): boolean => s.closed || s.current !== store || store.snapshot().buffer.bytes !== bytes; // unfolded: the same comparison
      const nodeMap = await buildNodeMapInSlices(ast, yieldToEventLoop, undefined, gone);
      store.takeParse(bytes, { ast, nodeMap });
    });
    // A page that never came to wait for it (Source, an open that failed) leaves nobody to hear it was given up.
    whole.catch(() => undefined);
    return { ast: ahead.part, nodeMap: buildNodeMap(ahead.part), whole };
  }

  return { parseBehind, parseLarge, parseFromFirst, firstPartOf };
}
