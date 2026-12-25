// A big page's first screen, drawn before the rest of the page is made. The parse worker answers with the document's
// first part (core's `parseFirstPart`) and goes on with the whole; the view shows the part, and what is here joins the
// rest to it: the whole document is rendered and sanitised in slices, as any big page is, and each piece goes behind the
// blocks already there.
//
// The finished page is the whole render's, node for node, by construction. The whole render begins with the same blocks
// the part does, and each node of it is compared with the part's own (a copy kept from before the page was typeset): where
// they are equal the element on the page stays, with the reader on it, and where they are not (a reference whose definition
// was still to come) the whole's takes its place. Both went through the one pipeline: nothing is put in the page that the
// sanitiser has not seen.
//
// Until the rest is in, whoever needs it asks `coming`: for the parse (a key that moves the cursor), or for a byte of the
// page (a landing further down). The join belongs to one store, one version of its bytes and one mount, and stops when any
// of them is gone. Where the whole cannot be made in pieces (raw HTML that leaves an element open) the page is set whole.

import { Abandoned, renderDocumentSafeHtmlInSlices, type Document, type Policy, type RenderResult } from '@marxy/core';
import type { DocumentStore } from '../document/store.ts';
import type { NodeMap } from '../render/post.ts';
import { parseInertInSlices, type ProgressiveMount } from '../render/progressive.ts';
import { yieldToEventLoop } from '../startup/yield.ts';

/** What an open hands the view when the file's first part was parsed ahead of the rest of it. */
export interface FirstPart {
  /** The part: `ast.src.end` is the byte it was cut at. */
  readonly ast: Document;
  readonly nodeMap: NodeMap;
  /** Settles once the store has the whole parse; rejects when it was given up. */
  readonly whole: Promise<void>;
}

/** The part made ready to mount, and the copy of its nodes the whole render is held to. */
export interface PreparedPart {
  readonly result: RenderResult;
  readonly parsed: HTMLElement;
  /** The policy it was sanitised under. */
  readonly policy: Policy;
}

/** What the join asks of the view it is joining the page of. */
export interface JoinHost {
  readonly article: HTMLElement;
  readonly mount: ProgressiveMount;
  /** False once the page is no longer this one: another store, another mount. */
  shown(): boolean;
  /** `shown`, and of the bytes the join began with. A new name for them (Save As, a rename) is the same page. */
  current(): boolean;
  policy(): Policy;
  /** The passes a parsed page gets before any of it is mounted, over the blocks of `ast`. */
  prepare(parsed: HTMLElement, ast: Document): void;
  /** The store has the whole parse: the page is that document's from here on, though most of its blocks are to come. */
  parsed(): void;
  /** Runs `change`, which replaces blocks of the page by those of the whole render, with the reader kept in place. */
  replace(change: () => readonly HTMLElement[]): void;
  /** More of the page is here: a landing that waited for it can be made. */
  grew(): void;
  /** Every block has been given to the mount: the page is `result`'s. */
  joined(result: RenderResult): void;
  /** The page cannot be joined in pieces: set it whole, the reader kept in place. */
  setWhole(): void;
}

export interface Join {
  /**
   * What the page still waits for: with no `byte`, the store's parse; with one, the block that holds it. Null when it is
   * here. The promise resolves when it is, and also when the join stops short: whoever waited looks again.
   */
  coming(byte?: number): Promise<void> | null;
}

/** The part through the pipeline and parsed in an inert document, in slices; null when it cannot be made on its own. */
export async function preparePart(
  part: FirstPart,
  policy: Policy,
  prepare: (parsed: HTMLElement) => void,
  aborted: () => boolean,
): Promise<PreparedPart | null> {
  const result = await renderDocumentSafeHtmlInSlices(part.ast, { policy, yieldNow: yieldToEventLoop, aborted, part: true });
  if (result === null) return null;
  return { result, parsed: await parseInertInSlices(result.pieces, prepare, yieldToEventLoop, undefined, aborted), policy };
}

/**
 * Joins the rest of the page to `part`, whose `parsed` body is about to be mounted: call this first, while its nodes are
 * as the pipeline made them, then `begin` with the mount.
 */
export function joinRest(part: FirstPart, prepared: PreparedPart, store: DocumentStore, start: Promise<unknown> | undefined) {
  const live = [...prepared.parsed.childNodes];
  const pristine = [...(prepared.parsed.cloneNode(true) as HTMLElement).childNodes];
  let over = false;
  let hasParse = false;
  /** Every byte before this is in the article or among the mount's blocks still to be appended. */
  let through = part.ast.src.end;
  const waiting: { readonly byte: number | undefined; readonly go: () => void }[] = [];

  const here = (byte: number | undefined): boolean => over || (byte === undefined ? hasParse : byte < through);
  function tell(): void {
    // scale: what waits on one page: a landing, a key
    for (let i = waiting.length - 1; i >= 0; i--) if (here(waiting[i]!.byte)) waiting.splice(i, 1)[0]!.go();
  }
  function stop(): void {
    over = true;
    tell();
  }

  function coming(byte?: number): Promise<void> | null {
    return here(byte) ? null : new Promise((go) => waiting.push({ byte, go }));
  }

  async function join(host: JoinHost): Promise<void> {
    const { mount } = host;
    const aborted = (): boolean => !host.current();
    await part.whole;
    if (aborted()) return;
    const { ast } = store.snapshot(); // unfolded: the page is drawn from the store's own parse
    hasParse = true;
    host.parsed();
    tell();
    // The first screens are painted before the thread is given to the rest.
    await start?.catch(() => undefined);
    await yieldToEventLoop();
    if (aborted()) return;

    /** The next node of the whole render, counted from its first. */
    let at = 0;
    const take = (html: string): void => {
      const holder = prepared.parsed.ownerDocument.createElement('div');
      // Each piece has been through the sanitiser; `innerHTML` in a document that loads and runs nothing.
      holder.innerHTML = at === 0 ? html : `\n${html}`;
      host.prepare(holder, ast);
      const swaps: [ChildNode, ChildNode][] = [];
      while (at < pristine.length && holder.firstChild !== null) {
        const node = holder.firstChild;
        node.remove();
        if (!pristine[at]!.isEqualNode(node)) swaps.push([live[at]!, node]);
        at++;
      }
      if (swaps.length > 0) host.replace(() => swapped(host, swaps));
      if (holder.firstChild === null) return;
      at += holder.childNodes.length;
      const end = lastByte(holder);
      mount.add(holder);
      if (end <= through) return;
      through = end;
      tell();
      host.grew();
    };
    const policy = host.policy();
    const result = policy.name === prepared.policy.name ? await renderDocumentSafeHtmlInSlices(ast, { policy, yieldNow: yieldToEventLoop, aborted, onPiece: take }) : null;
    if (aborted()) return;
    // Declined, sanitised under two grants, or shorter than its own first part: none is a page made of these pieces.
    if (result === null || host.policy().name !== policy.name || at < pristine.length) return host.setWhole();
    through = ast.src.end;
    mount.end();
    stop();
    host.grew();
    host.joined(result);
  }

  /** Starts the join behind `host.mount`; it reports to the host, and never rejects. */
  function begin(host: JoinHost): void {
    void join(host)
      .catch((error: unknown) => {
        if (error instanceof Abandoned || !host.current()) return;
        console.warn(`marxy: the rest of the page could not be joined to its first part; setting it whole: ${String(error)}`);
        host.setWhole();
      })
      .finally(() => {
        stop();
        if (!host.mount.arriving()) return;
        // Whatever stopped the join, no more is coming to this mount: what waits for the whole page is let go. A page still
        // on screen is never left cut: it is set whole.
        host.mount.cancel();
        if (host.shown()) host.setWhole();
      });
  }

  return { coming, begin } satisfies Join & { begin(host: JoinHost): void };
}

/** Puts each new node in its old one's place; the elements now in the article. A page that lost one of them is not the part's. */
function swapped(host: JoinHost, swaps: readonly [ChildNode, ChildNode][]): HTMLElement[] {
  const pending = host.mount.pending();
  const drawn: HTMLElement[] = [];
  for (const [old] of swaps) if (old.parentNode !== host.article && old.parentNode !== pending) throw new Error('a block of the first part is no longer where it was mounted');
  // What the mount does to a block as it goes on the page (a report's marks), before these go on it.
  const going = host.article.ownerDocument.createDocumentFragment();
  for (const [, now] of swaps) going.append(now);
  host.mount.entering(going);
  for (const [old, now] of swaps) {
    const inPage = old.parentNode === host.article;
    old.replaceWith(now);
    if (inPage && now instanceof HTMLElement) drawn.push(now);
  }
  return drawn;
}

/** The byte the last block of `parsed` that has a range ends at, or 0. */
function lastByte(parsed: HTMLElement): number {
  // scale: back over the few nodes at the end that carry no range
  for (let el = parsed.lastElementChild; el !== null; el = el.previousElementSibling) {
    const end = el.getAttribute('data-marxy-e');
    if (end !== null) return Number(end);
  }
  return 0;
}
