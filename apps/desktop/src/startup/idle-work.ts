// Deferred startup work after reading position is restored: highlight, math, images.
// The palette index is not here: it has an owner, apps/desktop/src/index/service.ts.
import { applyImages, pathsForDocument, resolveImageRoot, type ApplyImagesContext } from '../render/images.ts';
import { applyMath } from '../render/math.ts';
import { within } from '../render/within.ts';

export interface MarkShell {
  mark(name: string, t: number, data?: string): Promise<void>;
}

/** WebKitGTK (and Playwright's WebKit harness) often never fires rIC; setTimeout is used there. */
function scheduleIdle(fn: () => void): void {
  if (typeof requestIdleCallback === 'function' && !/WebKit/i.test(navigator.userAgent)) {
    requestIdleCallback(fn, { timeout: 2000 });
  } else {
    setTimeout(fn, 0);
  }
}

/** Runs `fn` on the idle queue; resolves after `fn` completes (for harness launches that need every mark). */
export function whenIdle<T>(fn: () => T | Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    scheduleIdle(() => {
      Promise.resolve(fn()).then(resolve, reject);
    });
  });
}

export interface DeferredStartupContext {
  readonly shell: MarkShell;
  readonly file: string;
  readonly doc: HTMLElement;
  /**
   * The blocks of `doc` the passes are over, when the rest of it has had them (a change that replaced a few blocks in
   * place): no pass then reads or lays out the page for the others. Without it, every block.
   */
  readonly only?: readonly HTMLElement[];
  /** The index service's `rootFor`: the repository root the document's images resolve against. */
  readonly rootFor?: (path: string) => Promise<string>;
  readonly imageCtx: Omit<ApplyImagesContext, 'documentPath' | 'documentDir' | 'imageRoot'>;
  /**
   * Called when a post-pass changed the page's geometry (image boxes, invisible-character markers),
   * so the grid pass can run again: blocks below the change sit off the baseline grid until it does.
   */
  readonly onLayoutChanged?: (changed?: readonly HTMLElement[]) => void;
  /** The document's bytes, for a code file's colour tier. */
  readonly bytes?: () => Uint8Array | null;
  /** Marks the names written in the page that lead somewhere: the last pass, since it changes neither its text nor its lines. */
  readonly markNames?: (article: HTMLElement, file: string) => void;
  /**
   * Called when a post-pass changed the text the page shows: a formula's TeX source replaced by KaTeX's drawing, a code
   * line's long tail elided, an invisible character marked. What reads the page's text (find) counts it again.
   */
  readonly onTextChanged?: () => void;
}

/**
 * Work that must not run before `MARK first_text`: local images, KaTeX, syntax highlight.
 * Each step emits a startup mark when the harness needs a full waterfall.
 */
export async function runDeferredStartup(ctx: DeferredStartupContext): Promise<void> {
  const { shell, file, doc, only } = ctx;
  const roots = only ?? [doc];
  const highlightStart = Date.now();
  // Every step is a post-pass over a page that is already readable: one that fails (a refused asset
  // scope, a lazy chunk that did not load) must not take the rendered page or the open document with it.
  const regrid = (changed: readonly HTMLElement[] | undefined = only) => {
    if (!doc.hidden) ctx.onLayoutChanged?.(changed);
  };
  await guarded('images', async () => {
    // The blocks a change put in were set on the grid as they came: with no image among them, nothing here moves them.
    if (only && within(only, 'img').length === 0) return;
    try {
      if (ctx.rootFor) await resolveImageRoot(file, ctx.rootFor);
      const { documentDir, imageRoot } = pathsForDocument(file);
      await applyImages(doc, { ...ctx.imageCtx, documentPath: file, documentDir, imageRoot }, roots);
    } finally {
      regrid();
    }
    // A box reserved from the header can still settle to a different height once the bytes decode.
    let queued = false;
    const onLoad = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        regrid();
      });
    };
    for (const img of within(roots, 'img[src]')) {
      if (!(img as HTMLImageElement).complete) img.addEventListener('load', onLoad, { once: true });
    }
  });
  await guarded('math', async () => {
    // A formula not yet drawn is its TeX source in the text; once KaTeX has drawn it the text is not that.
    const formulas = within(roots, 'pre.marxy-math-block:not([data-marxy-done="math"]), code.marxy-math:not([data-marxy-done="math"])').length > 0;
    await applyMath(doc, only);
    if (formulas) ctx.onTextChanged?.();
  });
  await guarded('diagrams', async () => {
    if (within(roots, 'pre[data-marxy-part="diagram"]').length === 0) return;
    const { applyDiagrams } = await import('../render/diagram.ts');
    await applyDiagrams(doc, regrid, roots);
  });
  // After the diagrams, whose drawings move the lines below them: each note is placed beside its line once. A page with
  // none is told too, so the article lets go of the page before it and its resizes cost nothing.
  await guarded('margin notes', async () => {
    const { placeMarginNotes } = await import('../proposals/notes-in-place.ts');
    placeMarginNotes(doc);
  });
  await guarded('highlight', async () => {
    const { startCodeHighlight } = await import('../render/highlight.ts');
    // The blocks are split and coloured as they come into view, after this pass: each batch asks again.
    const bytes = ctx.bytes?.();
    // A block whose long line's tail is now elided changes the text once; the colour that follows, and every block
    // without such a line, change none, so only the first sight of an elided tail is told.
    const elided = new WeakSet<Element>();
    const changedBy = (changed?: readonly HTMLElement[]): void => {
      regrid(changed);
      let text = false;
      for (const code of changed ?? doc.querySelectorAll<HTMLElement>('.marxy-line-omitted')) {
        if (elided.has(code) || code.querySelector('.marxy-line-omitted') === null && !code.classList.contains('marxy-line-omitted')) continue; // scale: inside one block of the batch, which is bounded by the screen
        elided.add(code);
        text = true;
      }
      if (text) ctx.onTextChanged?.();
    };
    startCodeHighlight(doc, changedBy, bytes ? { path: file, bytes } : undefined, only);
    if (!only) regrid();
  });
  await guarded('scrollers', () => {
    for (const root of roots) focusableScrollers(root);
  });
  await guarded('names', () => ctx.markNames?.(doc, file));
  await guarded('highlight mark', () => shell.mark('highlight_ms', Date.now(), `ms=${Date.now() - highlightStart}`));
}

async function guarded(step: string, fn: () => void | Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (e) {
    console.warn(`marxy: deferred ${step} failed: ${String(e)}`);
  }
}

/**
 * A table or display formula wider than its room scrolls; a scroll region with nothing focusable in it cannot be scrolled
 * from the keyboard in WebKit, so it takes a tab stop and a name (WCAG 2.1.1). Ones that
 * fit get none: a tab stop on every table is noise.
 */
export function focusableScrollers(root: HTMLElement): void {
  for (const table of [root, ...root.querySelectorAll<HTMLElement>('table')]) {
    if (table.tagName !== 'TABLE' || table.scrollWidth <= table.clientWidth + 1) continue;
    table.tabIndex = 0;
    if (!table.hasAttribute('aria-label')) table.setAttribute('aria-label', 'Table, scrolls sideways');
  }
  // A display formula wider than its room scrolls inside its own `.katex-display` (base.css); the same
  // rule holds: a formula that fits gets no tab stop.
  for (const formula of root.querySelectorAll<HTMLElement>('.katex-display')) {
    if (formula.scrollWidth <= formula.clientWidth + 1) continue;
    formula.tabIndex = 0;
    if (!formula.hasAttribute('aria-label')) formula.setAttribute('aria-label', 'Formula, scrolls sideways');
  }
}
