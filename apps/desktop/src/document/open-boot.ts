// A launch: its first open through first text, or the frontispiece.
// Part of `createOpenPath` (open.ts): its state is the one object in open-state.ts, read at call time.
import { setFrontispiece, showFrontispiece } from '../frontispiece/mount.ts';
import { t0 } from '../startup/measure.ts';
import { applyWeightOffset, platformOf } from '../theme/offset.ts';
import { endWorking } from '../render/working.ts';
import { isUntitled } from './untitled.ts';
import type { OpenCtx } from './open-state.ts';
import { gate } from './open-state.ts';

export function createBoot(c: OpenCtx) {
  const { shell, view, persistence, index, trust, measure, config, doc, paneHostOf, deps } = c;
  const s = c.state;

  /** The launch's document, through first text, then the rest of the open with its stored place. */
  async function bootDocument(file: string, after: number, chunks: ReturnType<typeof gate>): Promise<void> {
    // The kind is on the pane root before the first write (a profile that changes the face or the column would
    // otherwise move the page after first text). Its inputs are the reads the launch makes anyway; none is waited for.
    const evidence = await c.read.readAndShow(file, undefined, chunks.promise, undefined, 'launch');
    // A text document is tracked here too: only the viewer branch used to be, so a launch file never reached history.
    if (!isUntitled(file)) {
      persistence.trackOpen(file, () => index.rootFor(file));
      void shell.noteRecent?.(file);
    }
    if (s.viewing === file) {
      chunks.release();
      c.finish.holdViewerFolder(file);
      await c.save.refreshTitle();
      return measure.finish(0);
    }
    const renderedAt = Date.now();
    // First text is what the reader sees: Source for a file that opened there, else the article.
    const outcome = await measure.waitForFirstText(view.mode === 'source' ? view.host.sourceHost : doc, evidence, after, renderedAt);
    // a document with no text (only images) was not painted as text, and the measurement said so
    // with `no_text`, but it is a document: it opens like any other and ends with finish(0). What
    // makes it a document is its source (a byte that is not white space), not the rendered selector, which
    // misses a lone `---`, a comment, a `<div>`. Only a blank file (an empty file) still fails with finish(1).
    const hasSource = s.current?.snapshot().buffer.bytes.some((b) => b !== 0x20 && (b < 0x09 || b > 0x0d)) ?? false;
    const textless = outcome === 'no_text' && hasSource;
    if (outcome !== 'painted' && outcome !== 'frames_only' && !textless) return measure.finish(1);
    chunks.release();
    await c.finish.finishDocumentOpen(file, { firstOpen: true });
    setTimeout(() => void trust.load().then(() => trust.maybeRerenderForLateTrust()), 0);
    await s.indexing;
    // A kinds.json that was slower than the document's read has had its say by now (a no-op for nearly every launch).
    await s.launchRedecide;
    // What was kept for the file is read only after first text: what is under another spelling of it joins it now.
    if (s.current?.snapshot().path === file) void deps.spelling?.join(file);
    return measure.finish(0);
  }

  async function boot(given: readonly string[]): Promise<void> {
    await shell.mark('script_start', t0);
    // Before anything is laid out, so no weight is set twice. The WebKit version is not asked for, so it is null
    // and the table's unknown-version row applies.
    const offset = applyWeightOffset(document.documentElement, platformOf(navigator.userAgent), null);
    void shell.mark('weight_offset', Date.now(), `offset=${offset}`);
    const argv = given.length > 0 ? given : await shell.args();
    measure.adoptArgs(argv);
    await shell.mark('args', Date.now(), `n=${argv.length}`);
    // Skip flags and the macOS launcher's -psn_… argument; the first plain argument is the document.
    const file = argv.find((a) => !a.startsWith('-'));
    // Harness-only: the negative test that `#doc { visibility: hidden }` is not first readable text.
    // The flag only hides the element; refusing `first_text` is the visibility check below, not the flag.
    if (argv.includes('--smoke-hide-doc')) doc.style.visibility = 'hidden';

    // No document means no `first_text`: nothing was read, so a launch like this must not be able to
    // hand the startup measurement a cold-start number.
    if (!file) {
      await config.applyOnce(document.documentElement);
      const piece = await showFrontispiece(view, deps.pieces);
      await shell.mark('no_document', Date.now(), piece ? `piece=${piece}` : undefined);
      if (piece) setFrontispiece(view);
      // Read with no document too: the quit flush would otherwise write this launch's opens over history.json.
      void persistence.ensureLoaded('/');
      return measure.finish(0);
    }

    const after = performance.now();
    // A large document's idle chunks wait for first text: anything appended before the paint would be
    // styled and laid out in the frame first text is waiting for.
    const chunks = gate();
    const endOpen = view.beginOpen();
    s.pageIn = endOpen;
    try {
      return await bootDocument(file, after, chunks);
    } finally {
      chunks.release();
      endWorking(paneHostOf(), view.coming(Number.POSITIVE_INFINITY));
      endOpen();
    }
  }

  return { boot };
}
