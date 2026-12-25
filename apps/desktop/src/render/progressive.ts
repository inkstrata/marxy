// The article, mounted progressively. One per article: the per-article view
// (`RenderedView`) owns it as it stands, and until then app.ts keeps the one for
// `#doc` beside the typesetter.
//
// A large document is still parsed and rendered once; what changes is how much of the
// rendered HTML is in the page before first text. Only the blocks that fill the first screens (or the
// screens from a landing byte down) go in at once; the rest is appended below in idle-time chunks, and
// the grid pass, the typesetter and the reading position work on the part that is there. The reason is
// the style and layout of the whole article, which at 1 MB cost seconds before anything could paint,
// and the restyle the bundled fonts force when they arrive, which scales with what is in the article when they do.
//
// A page can also be mounted before the rest of it is made (`arriving`): what comes is added to the blocks still to be
// appended (`add`), and the page is whole once its maker says no more is coming (`end`) and every block is in.
//
// Under the threshold, which every corpus file but the long reference is, the HTML is assigned in one
// step exactly as before and `complete` resolves at once.

import { Abandoned } from '@marxy/core';
import { whenIdle } from '../startup/idle-work.ts';
import { appendAll, pushAll } from '@marxy/core/src/util/spread.ts';

export interface ProgressiveMount {
  /** Resolves when every top-level block is in the article, or when the mount is cancelled. */
  readonly complete: Promise<void>;
  /** True when the whole document is in the article. */
  isComplete(): boolean;
  /**
   * Appends synchronously until the block containing `byte` and `screens` screens below it are in. A Markdown page's
   * view asks this only through its geometry table (`view/mounted-set.ts`), the one way its blocks are mounted.
   */
  ensureThrough(byte: number): void;
  /** Stops appending; nothing more is added (a new open, a teardown). */
  cancel(): void;
  /**
   * The inert container holding the blocks not yet in the article, in order, or null when every one is in.
   * A reload that replaces blocks (render/incremental.ts) edits it as it edits the article, so what is
   * appended later is the new page's.
   */
  pending(): HTMLElement | null;
  /** A page mounted `arriving`: the next blocks of it, sanitised and prepared, go behind those still to be appended. */
  add(parsed: HTMLElement): void;
  /** A page mounted `arriving`: every block of it has been added. */
  end(): void;
  /** Gives `blocks`, about to take the place of some on the page, what the mount's own get (`ProgressiveOptions.entering`). */
  entering(blocks: ParentNode & Node): void;
  /** Whether there is more of the page than the article and `pending` hold: `end` has not been called. */
  arriving(): boolean;
}

export interface ProgressiveOptions {
  /**
   * Under this `html.length` the whole of it is assigned in one step, as before. Despite the name it
   * counts UTF-16 code units of the rendered HTML, not source bytes: 64 KiB of HTML is about 53 KB of
   * prose source (15-prose-volume.md renders to 62,496 and stays under), and every corpus file but
   * 32-long-reference.md (478,964) is under it.
   */
  readonly thresholdBytes?: number;
  /** How many screens of blocks go in before first text, below the landing block when there is one. */
  readonly screens?: number;
  /** A byte offset that must be in the first append, with `screens` screens below its block. */
  readonly landing?: number;
  /**
   * Run once on the parsed blocks before any of them reaches the page (the image pass that drops a
   * `src` that is not a local asset, so nothing is fetched). Under the threshold it runs on the article.
   */
  readonly prepare?: (parsed: HTMLElement) => void;
  /**
   * Run on each block just before it is on the page, so what it costs is what went in, not what the file holds. Under the
   * threshold it runs once, on the article. `far` says the block lies more than `FAR_BYTES` above the place the page is
   * filled to: all of those go in at once, nearest that place first, and what can wait should.
   */
  readonly entering?: (blocks: ParentNode & Node, far?: boolean) => void;
  /** Idle chunks start only once this settles (the app holds them until first text has painted). */
  readonly start?: Promise<unknown>;
  /** After each append past the first: the top-level elements it added, in order. */
  readonly onChunk?: (added: readonly HTMLElement[]) => void;
  /**
   * The document already parsed in an inert body, `prepare` already run on it (`parseInertInSlices`),
   * when the caller built it a slice at a time. `html` then only says how large the document is.
   */
  readonly parsed?: HTMLElement;
  /**
   * True while the article is not on screen. The idle chunks wait while it is and go on when it is not: what is
   * appended to a hidden article is typeset and put on the grid by passes that resolve every paragraph's style from
   * nothing (a hidden element keeps none), which on a long page is most of a minute of the main thread. A caller
   * that asks for blocks (`ensureThrough`) is served as ever. Polled.
   */
  readonly hold?: () => boolean;
  /** Only the beginning of the page is here (`parsed`): the rest comes through `add`, until `end`. */
  readonly arriving?: boolean;
}

/** How far above the place a page is filled to a block is still near it: many screens, whatever is in them. */
const FAR_BYTES = 200_000;

/** Each article's mount, so what reads the whole page (find, a copy of all of it) can read the blocks still waiting too. */
const mounts = new WeakMap<HTMLElement, ProgressiveMount>();

/**
 * The blocks of `article`'s document not yet appended, in order (the inert container), or null when the whole document
 * is in. Their text is the rest of the page's text: appending them only moves them.
 */
export function pendingBlocks(article: HTMLElement): HTMLElement | null {
  return mounts.get(article)?.pending() ?? null;
}

/** Whether `article` shows the beginning of a page the rest of which is not made yet, not even among `pendingBlocks`. */
export function stillArriving(article: HTMLElement): boolean {
  return mounts.get(article)?.arriving() ?? false;
}

export const DEFAULT_THRESHOLD = 65_536;
const DEFAULT_SCREENS = 2;
/** Blocks moved between height reads while the first screens fill: one layout per batch, not per block. */
const FILL_BATCH = 16;
/**
 * Each idle chunk's budget for its moves and for what its blocks get as they go in (the layout they cost is paid in the frame
 * after, and bounded by CHUNK_NODES).
 */
const CHUNK_MS = 8;
/**
 * Elements an idle chunk brings in at most: a frame's style and layout of what it added. A chunk always brings one block,
 * however large.
 */
export const CHUNK_NODES = 3_000;
/** The longest a chunk waits for the next frame: a window that draws no frames (minimised) still gets its page whole. */
const FRAME_WAIT_MS = 100;
/** How often a held mount (`ProgressiveOptions.hold`) looks again. */
const HOLD_POLL_MS = 250;

export function mountProgressively(article: HTMLElement, html: string, opts: ProgressiveOptions = {}): ProgressiveMount {
  const threshold = opts.thresholdBytes ?? DEFAULT_THRESHOLD;
  if (html.length < threshold && opts.parsed === undefined) {
    article.innerHTML = html;
    opts.prepare?.(article);
    opts.entering?.(article);
    const made = whole();
    mounts.set(article, made);
    return made;
  }
  // An inert document: nothing in it loads, runs or is styled until it is moved into the page.
  let parsed = opts.parsed;
  if (parsed === undefined) {
    parsed = document.implementation.createHTMLDocument('').body;
    parsed.innerHTML = html;
    opts.prepare?.(parsed);
  }
  article.replaceChildren();
  // A reading set in runs (core's prose, verse and as written past RUN_BLOCKS): its root goes in empty and its runs are
  // the blocks appended to it, so the root's own head and runs are what the mount counts, measures and moves.
  let from: HTMLElement = parsed;
  let into: HTMLElement = article;
  const root = parsed.firstElementChild;
  if (root instanceof HTMLElement && root === parsed.lastElementChild && root.classList.contains('marxy-reading-runs')) {
    into = root.cloneNode(false) as HTMLElement;
    article.appendChild(into);
    from = root;
  }

  const screens = opts.screens ?? DEFAULT_SCREENS;
  let cancelled = false;
  let done = false;
  let arriving = opts.arriving === true;
  /** The idle chunks ran out of blocks before the page did: a chunk's worth of them, or the end, starts them again. */
  let parked = false;
  /** Blocks have been added: what is here now is soon followed by more. */
  let joining = false;
  let resolveComplete!: () => void;
  const complete = new Promise<void>((resolve) => { resolveComplete = resolve; });
  /** Every block there is has been appended: the page is whole, unless more of it is coming. */
  const finish = (): void => {
    if (done || arriving) return;
    done = true;
    resolveComplete();
  };

  /**
   * Moves nodes into the article in one insertion, from the next one on, until `more` (asked after each element) says
   * stop or none is left; returns the elements moved. One insertion for many blocks: WebKit checks the theme's `:has()`
   * rules at each insertion into the article's long row of blocks, in time that grows with the row (0.1 ms a block at six
   * thousand), and does it once for a fragment. Each block gets what it gets on entering before `more` is asked about it, so
   * a chunk is cut by what the block then holds and what that took.
   */
  const moveWhile = (more: (el: HTMLElement) => boolean): HTMLElement[] => {
    const batch = from.ownerDocument.createDocumentFragment();
    const alone = from.ownerDocument.createDocumentFragment();
    const added: HTMLElement[] = [];
    while (from.firstChild !== null) {
      const node = from.firstChild;
      const block = node instanceof HTMLElement ? node : null;
      if (block !== null && opts.entering !== undefined) {
        alone.appendChild(block);
        opts.entering(alone);
      }
      batch.appendChild(node);
      if (block !== null) {
        added.push(block);
        if (!more(block)) break;
      }
    }
    into.appendChild(batch);
    return added;
  };

  /**
   * Moves the blocks up to and with the one holding `byte` into the article in one insertion; returns the elements moved.
   * Each gets what it gets on entering, from that block upwards.
   */
  const moveThrough = (byte: number): HTMLElement[] => {
    const going: ChildNode[] = [];
    for (let node = from.firstChild; node !== null; node = node.nextSibling) {
      going.push(node);
      if (node instanceof HTMLElement && reaches(node, byte)) break;
    }
    const batch = from.ownerDocument.createDocumentFragment();
    const alone = from.ownerDocument.createDocumentFragment();
    const added: HTMLElement[] = [];
    for (let i = going.length - 1; i >= 0; i--) {
      const node = going[i]!;
      if (node instanceof HTMLElement) {
        added.push(node);
        alone.appendChild(node);
        opts.entering?.(alone, Number(node.getAttribute('data-marxy-e') ?? byte) < byte - FAR_BYTES);
      }
      batch.prepend(node);
    }
    into.appendChild(batch);
    return added.reverse();
  };

  /** The top-level element holding `byte`: the first whose range ends past it (a gap lands on the next). */
  const reaches = (el: HTMLElement, byte: number): boolean => {
    const end = el.getAttribute('data-marxy-e');
    return end !== null && Number(end) > byte;
  };

  /**
   * Appends until the block holding `byte` (or the article's start) is in with `screens` screens of
   * blocks below it. Up to that block nothing is measured; past it, one height read per batch.
   */
  const fill = (byte: number | undefined): HTMLElement[] => {
    const added: HTMLElement[] = [];
    let target: HTMLElement | null = null;
    if (byte !== undefined) {
      // Already in? Then that block is the target and only the screens below it may be missing.
      for (const el of into.children) {
        if (el instanceof HTMLElement && reaches(el, byte)) {
          target = el;
          break;
        }
      }
      if (target === null) {
        pushAll(added, moveThrough(byte));
        const last = added[added.length - 1];
        if (last !== undefined && reaches(last, byte)) target = last;
      }
    }
    const need = screens * window.innerHeight;
    while (from.firstChild !== null) {
      const last = into.lastElementChild;
      if (last !== null) {
        // scale: stops once `screens` of height is filled; a pass moves FILL_BATCH blocks
        const top = (target ?? article).getBoundingClientRect().top;
        // scale: same bound: the screen fill
        if (last.getBoundingClientRect().bottom - top >= need) break;
      }
      let n = 0;
      added.push(...moveWhile(() => ++n < FILL_BATCH)); // scale: at most FILL_BATCH blocks
    }
    return added;
  };

  fill(opts.landing);
  if (from.firstChild === null) finish();

  // Each chunk is cut by the elements it brings, which is what its style and layout cost, and by the time its moves take;
  // nothing in it reads the layout. A chunk sized by a layout read after it paid for the whole article's layout, which
  // grows with every chunk already in: the chunks shrank to a few blocks as the page grew, so there were ever more of
  // them, each dearer than the last. One chunk a frame, so the frame's style and layout is one chunk's.
  const step = (): void => {
    if (cancelled || done) return;
    if (opts.hold?.() === true) {
      setTimeout(step, HOLD_POLL_MS);
      return;
    }
    const t0 = performance.now();
    // The elements in, and in the block that would come next: a chunk takes no block that would carry it past the budget,
    // and always takes one.
    let nodes = 0;
    let next = 0;
    const added = moveWhile((el) => {
      nodes += sizeOf(el);
      const following = from.firstElementChild;
      if (following === null) return false;
      next = sizeOf(following);
      return nodes + next <= CHUNK_NODES && performance.now() - t0 < CHUNK_MS;
    });
    if (added.length > 0) opts.onChunk?.(added);
    if (from.firstChild === null || (joining && arriving && !chunkful())) {
      parked = arriving;
      finish();
    }
    // After a frame, the idle queue; when no frame came (a hidden or minimised window), the step at once: a window that
    // throttles timers would otherwise charge two throttled waits a chunk.
    else void nextFrame().then((framed) => (framed ? whenIdle(step) : step()));
  };
  /** Whether the blocks waiting hold as many elements as a chunk takes. */
  const chunkful = (): boolean => {
    let nodes = 0;
    // scale: stops at CHUNK_NODES elements
    for (let el = from.firstElementChild; el !== null && nodes < CHUNK_NODES; el = el.nextElementSibling) nodes += sizeOf(el);
    return nodes >= CHUNK_NODES;
  };
  const unpark = (): void => {
    parked = false;
    void whenIdle(step);
  };
  if (!done) void Promise.resolve(opts.start).then(() => whenIdle(step), () => whenIdle(step));

  const made: ProgressiveMount = {
    complete,
    isComplete: () => done && !cancelled,
    ensureThrough(byte) {
      if (cancelled || done) return;
      const added = fill(byte);
      if (added.length > 0) opts.onChunk?.(added);
      if (from.firstChild === null) finish();
    },
    cancel() {
      if (done) return;
      cancelled = true;
      arriving = false;
      parsed.replaceChildren();
      finish();
    },
    pending: () => (done ? null : from),
    add(more) {
      if (cancelled || !arriving) return;
      joining = true;
      appendAll(from, more.childNodes);
      // A chunk costs a frame's layout of a page that grows, however little it brings: once what was here is in, the next
      // waits until there is a chunk's worth.
      if (parked && chunkful()) unpark();
    },
    end() {
      if (cancelled || !arriving) return;
      arriving = false;
      if (from.firstChild === null) finish();
      else if (parked) unpark();
    },
    entering: (blocks) => opts.entering?.(blocks),
    arriving: () => arriving,
  };
  mounts.set(article, made);
  return made;
}

/**
 * `pieces` (sanitised html, top-level blocks, in order) parsed into an inert body a few milliseconds at a time,
 * with the event loop given back between slices: the body `mountProgressively` would have made of the
 * pieces joined by a newline, with `prepare` run on what each slice parsed. For a document too large to parse
 * in one frame while another pane is on screen.
 */
export async function parseInertInSlices(
  pieces: readonly string[],
  prepare: ((parsed: HTMLElement) => void) | undefined,
  yieldNow: () => Promise<void>,
  budgetMs = 3,
  aborted?: () => boolean,
): Promise<HTMLElement> {
  const inert = document.implementation.createHTMLDocument('');
  const parsed = inert.body;
  let at = 0;
  let chars = 24_000;
  while (at < pieces.length) {
    const t0 = performance.now();
    // As many pieces as the last slice's rate says the budget buys, with the newline `join('\n')` writes between them.
    let html = at === 0 ? pieces[at++]! : `\n${pieces[at++]!}`;
    while (at < pieces.length && html.length < chars) html += `\n${pieces[at++]!}`;
    const holder = inert.createElement('div');
    holder.innerHTML = html;
    prepare?.(holder);
    appendAll(parsed, holder.childNodes);
    chars = Math.max(4_000, Math.min(400_000, Math.round(html.length * (budgetMs / Math.max(performance.now() - t0, 0.25)))));
    if (at < pieces.length) {
      await yieldNow();
      if (aborted?.()) throw new Abandoned();
    }
  }
  return parsed;
}

/** A block and the elements inside it. */
const sizeOf = (el: Element): number => 1 + el.getElementsByTagName('*').length;

/** Resolves true at the next frame, or false after FRAME_WAIT_MS when none comes. */
function nextFrame(): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const go = (framed: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(framed);
    };
    const timer = setTimeout(() => go(false), FRAME_WAIT_MS);
    requestAnimationFrame(() => go(true));
  });
}

/** The whole document is already in: nothing to append. */
function whole(): ProgressiveMount {
  return {
    complete: Promise.resolve(),
    isComplete: () => true,
    ensureThrough() {},
    cancel() {},
    pending: () => null,
    add() {},
    end() {},
    entering() {},
    arriving: () => false,
  };
}
