// The aesthetics gate's render entry: the real app, started with startApp over a memory shell,
// renders one corpus file at a given width, variant and text size, and reports layout shift on the page
// a reader sees (highlighting, KaTeX, notices and all). Loaded only by gate.html, never by main.ts.
import { LANGUAGE_TO_GRAMMAR } from '@marxy/core/src/highlight/index.ts';
import { adoptRuntimeSheet } from '@marxy/theme/src/loader.ts';
import { startApp } from '../app.ts';
import { appHandle } from '../commands/app-handle.ts';
import { type Call, createMemoryShell } from '../shell/memory.ts';
import {
  assertCanObserveShift,
  awaitArticleFonts,
  awaitReservedImages,
  type BlockRect,
  finishShift,
  type LayoutShift,
  movedFraction,
  snapshotBlocks,
} from './layout-shift.ts';

export interface GateRenderOpts {
  readonly variant: 'dark' | 'light' | 'auto';
  readonly width: number;
  readonly size?: number;
  /** A theme stylesheet adopted over the default theme, as a user theme would be. */
  readonly theme?: string;
  /** `fixtures/corpus/image.png` as base64; when absent it is fetched beside the page, if served. */
  readonly image?: string;
  /**
   * A second document, opened as soon as the first has shown its first text, while a large first
   * document's later chunks are still pending; the render then measures this one. Tests use it to
   * see that a stale document's typesetter never marks `typeset_done`.
   */
  readonly reopen?: string;
}

export interface GateRenderResult {
  readonly stats: LayoutShift;
}

/** Where the document and its sibling image live in the memory shell, so `image.png` resolves. */
const DOCUMENT = '/corpus/document.md';
const IMAGE = '/corpus/image.png';
const SECOND = '/corpus/second.md';
/** The memory shell's `configPaths().config`. */
const CONFIG = '/config';
/**
 * The frame, folded: the gate scores the reading page at `opts.width`, and the unfolded frame's rail and panel stand beside
 * `#marxy-main`, so a main of the window's width ran past the window (368 px at 320).
 */
const FRAME = '/data/frame.json';
const FOLDED = JSON.stringify({ version: 1, frame: { folded: true } });
/**
 * How long the render waits for the typesetter to consider every paragraph before it is refused. A wait, not a
 * performance budget (speed is measured by `pnpm perf`), so a slow runner does not fail the gate;
 * the gate prints a line for each render that took over 10 s.
 */
const TYPESET_DONE_CAP_MS = 60_000;
/** Past app.ts's SNAP_INTERVAL_MS (250), so the last coalesced grid snap is scheduled before this fires. */
const SNAP_SETTLE_MS = 300;

function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function imageBytes(opts: GateRenderOpts): Promise<Uint8Array | null> {
  if (opts.image !== undefined) return decodeBase64(opts.image);
  try {
    const res = await fetch(new URL('image.png', location.href));
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

function configToml(opts: GateRenderOpts): string {
  // The gate measures the designed default theme, Night and Paper (palettes.json); with no theme line the app wears Ink.
  const lines = [`variant = "${opts.variant}"`, 'theme = "night-paper"'];
  if (opts.size !== undefined) lines.push(`size = ${opts.size}`);
  return `${lines.join('\n')}\n`;
}

function frame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

async function frames(): Promise<void> {
  await frame();
  await frame();
}

function takeSnapshot(article: HTMLElement, snaps: BlockRect[][]): void {
  void article.offsetHeight;
  const snap = snapshotBlocks(article);
  if (snaps.length === 0 && article.childElementCount > 0 && snap.length === 0) {
    throw new Error('layout shift: article has children but no block rects; cannot observe');
  }
  snaps.push(snap);
}

/** Polls once a frame until the shell has recorded one of `names`; refuses after the cap. */
async function awaitMark(calls: readonly Call[], names: readonly string[]): Promise<void> {
  const t0 = performance.now();
  while (!calls.some((c) => c.method === 'mark' && names.includes(c.args[0] as string))) {
    if (performance.now() - t0 > TYPESET_DONE_CAP_MS) {
      throw new Error(`gate render: no ${names.join(' or ')} mark within ${TYPESET_DONE_CAP_MS} ms`);
    }
    await frame();
  }
}

/**
 * Whether the highlighter colours a fence in `lang`, by the same test as `highlight()` in packages/core:
 * a block in such a language that is still plain is waiting for the worker, and the gate's screenshot
 * waits for it; any other block stays plain, so nothing is waited for.
 */
function colourable(lang: string): boolean {
  const id = lang.trim().toLowerCase();
  return id !== '' && id !== 'plaintext' && id !== 'text' && id !== 'txt' && LANGUAGE_TO_GRAMMAR[id] !== undefined;
}

let rendered = false;
let recorded: readonly Call[] = [];

/**
 * One render per page: the app keeps module state, so the gate loads a fresh page for each. Resolves
 * once the whole document is in the article, its fonts and reserved images are loaded and the
 * typesetter has considered every paragraph. The snapshot windows are the ones the gate has always scored.
 */
async function render(source: string, opts: GateRenderOpts): Promise<GateRenderResult> {
  if (rendered) throw new Error('gate render: one render per page; load gate.html again');
  rendered = true;
  assertCanObserveShift();

  const files: Record<string, Uint8Array> = {
    [DOCUMENT]: new TextEncoder().encode(source),
    [CONFIG]: new TextEncoder().encode(configToml(opts)),
    [FRAME]: new TextEncoder().encode(FOLDED),
  };
  if (opts.reopen !== undefined) files[SECOND] = new TextEncoder().encode(opts.reopen);
  const image = await imageBytes(opts);
  if (image !== null) files[IMAGE] = image;
  const shell = createMemoryShell(files);
  recorded = shell.calls;
  // The second open starts at the first document's `first_text` mark, and until the view next sets the article's `hidden`
  // (showing the second document) the article reads as hidden while it stays on screen. A hidden article's idle chunks
  // wait (render/progressive.ts), so the first document is still being mounted when the second replaces it however fast
  // the machine, and its typesetter goes on setting what is in. Waiting for `startApp` instead would come after the
  // launch, which a fast machine finishes after the first document's last chunk. The app handle is published before
  // the launch, so it is there at first text.
  let reopened: Promise<unknown> = Promise.resolve();
  if (opts.reopen !== undefined) {
    const mark = shell.mark.bind(shell);
    shell.mark = async (name, t, data) => {
      await mark(name, t, data);
      if (name !== 'first_text') return;
      const app = appHandle();
      const article = document.getElementById('doc');
      if (app === null || article === null) {
        reopened = Promise.reject(new Error('gate render: no app handle or #doc at first text'));
        return;
      }
      Object.defineProperty(article, 'hidden', {
        configurable: true,
        get: () => true,
        set(value: boolean) {
          Reflect.deleteProperty(article, 'hidden');
          article.hidden = value;
        },
      });
      reopened = app.open(SECOND);
    };
  }

  const main = document.getElementById('marxy-main');
  if (main === null) throw new Error('gate render: #marxy-main is missing');
  main.style.width = `${opts.width}px`;
  if (opts.theme) adoptRuntimeSheet(document, 'marxy-theme-override', opts.theme);

  const handle = await startApp(shell, { argv: [DOCUMENT] });
  await handle.ready;
  await reopened;
  // A large document is appended in idle chunks after first text; measure the whole article.
  await handle.contentComplete();

  const article = document.getElementById('doc');
  if (article === null) throw new Error('gate render: #doc is missing');
  const snaps: BlockRect[][] = [];
  await awaitArticleFonts(article);
  await awaitReservedImages(article);
  takeSnapshot(article, snaps);

  await document.fonts.ready;
  takeSnapshot(article, snaps);

  // A document with no text (11-empty.md) is the app's `no_text`: nothing is typeset, so nothing is done.
  await awaitMark(shell.calls, ['typeset_done', 'no_text']);
  // The typesetter's background passes are put on the grid by a coalesced snap: a timer of at most
  // SNAP_INTERVAL_MS (250 ms in app.ts), then a frame. A timer with a later deadline fires after it,
  // and the frames after that one follow the snap's frame, so the page measured is the settled page
  // whatever the load. Without this, a loaded machine measured 15-prose-volume.md before its last snap.
  await new Promise((resolve) => setTimeout(resolve, SNAP_SETTLE_MS));
  await frames();
  await frames();
  takeSnapshot(article, snaps);
  await frames();
  takeSnapshot(article, snaps);
  return { stats: finishShift(snaps) };
}

declare global {
  interface Window {
    marxyGate: {
      render: typeof render;
      /** The measurement helpers, for the gate's crafted layout-shift selftest on this page. */
      layoutShift: {
        snapshot: typeof snapshotBlocks;
        movedFraction: typeof movedFraction;
        assertCanObserve: typeof assertCanObserveShift;
        finishShift: typeof finishShift;
      };
      /** The memory shell's recorded calls for the render on this page, for tests. */
      calls(): readonly Call[];
      /** Whether the highlighter colours a fence in this language (the screenshot waits for those). */
      colourable: typeof colourable;
    };
  }
}

window.marxyGate = {
  render,
  layoutShift: { snapshot: snapshotBlocks, movedFraction, assertCanObserve: assertCanObserveShift, finishShift },
  calls: () => recorded,
  colourable,
};
