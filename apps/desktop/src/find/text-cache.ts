// Rendered find's block cache: the text each top-level block of the page shows, kept per block, and the page's one
// searchable string joined from them. Find matches against that string, not the DOM; the DOM is read only to put a Range
// on a match, and only in the block the match is in.
//
// A block's text is `collectText` over its own element, the same function and the same skip rule (`NON_CONTENT`) the
// page walk uses, so there is one rule and the cache equals the walk by construction (test/find-text-cache.test.mjs
// holds it on the fixtures), apart from `BLOCK_SEPARATOR` after each block that has text, which keeps a match inside one block. The blocks are the article's children and, while a long document is still mounting, the
// children of the inert container of those not yet appended (`pendingBlocks`): appending a block only moves it, so its
// entry stays right and the page's text is the whole file's from the first key.
//
// Whole-page work:
// - Once per version of the bytes. An entry is made once per block element and kept until the page's text changes: a
//   post-pass (math, the code pass, invisible-character markers), a reload, a refresh (`invalidate`). The typesetter
//   splits text nodes and changes no text, so it costs nothing here. A query typed over the same page joins strings and
//   searches; it walks no DOM.
// - In slices. `warm` makes the entries a slice (a few milliseconds) at a time, on the background lane, and stops
//   when the page's text changes or find closes. Whatever it has not reached is made when a walk asks (the first
//   query before it finished), so an answer is never partial.
// - Never stale where it is read. A Range is put on live nodes of one block; if that block's nodes no longer read as its
//   entry says (a change nothing announced), the entry is dropped and `onStale` is called so find matches again.

import { buildBlockTextIndex, type BlockTextIndex } from '@marxy/core';
import { pendingBlocks } from '../render/progressive.ts';
import { runSliced, yieldToMain } from '../scheduler/index.ts';
import { buildTextIndex, type TextIndex } from './text-index.ts';
import { collectText, NON_CONTENT, whereIn, type Walked, type Where } from './walk.ts';

/** A top-level block of the page: an element, or a text node that is a direct child of the article. */
type Block = Element | Text;

export interface BlockCacheStats {
  /** Blocks whose text was read from the DOM, since the cache was made. */
  made: number;
  /** Times the cache was cleared because the page's text changed. */
  cleared: number;
}

export interface BlockCache {
  readonly stats: BlockCacheStats;
  /** The page's text now, the blocks still to be appended included: the entries not yet made are made here. */
  walk(): Walked;
  /** Makes every entry in slices, so the first query finds them made. Resolves when done or cancelled. */
  warm(): Promise<'done' | 'cancelled'>;
  /** The page's text changed (a post-pass, a reload): every entry is dropped and a warm in flight stops. */
  invalidate(): void;
  /** Stops a warm in flight; entries kept. */
  cancel(): void;
  /**
   * Starts watching the page: a change inside a block (lines hidden or shown in place, a piece filtered as it arrives, a
   * transcript's fold) marks that block, and its text is read again at the next walk, kept when it reads the same (a typesetter
   * pass changes the nodes and not the text). Whatever changes a block's DOM is covered, signalled or not.
   */
  watch(): void;
  /** Stops watching; what was marked is dropped with the entries. */
  unwatch(): void;
}

export interface BlockCacheOptions {
  /** Called when a block read for a Range no longer reads as its entry says. */
  readonly onStale?: () => void;
}

/**
 * Put after every block that has text, so a query cannot match across two blocks (a heading into the next paragraph): no
 * query the reader types compiles to it. It is in the page's one string and nowhere in the DOM, so a Range never meets it.
 */
export const BLOCK_SEPARATOR = '\u0000';

/** The page's index: block texts, each followed by the separator when it has text. Block `i` is part `2 * i`. */
export function buildPageIndex(texts: readonly string[]): BlockTextIndex & { readonly separators: readonly number[] } {
  /** Where each separator is in the joined text: `findAll` trims a match at these, not at the character, so a file's own NUL still matches. */
  const separators: number[] = [];
  let total = 0;
  const parts = new Array<string>(texts.length * 2);
  for (let i = 0; i < texts.length; i += 1) {
    const text = texts[i]!;
    parts[2 * i] = text;
    parts[2 * i + 1] = text.length > 0 ? BLOCK_SEPARATOR : '';
    if (text.length > 0) {
      total += text.length;
      separators.push(total);
      total += 1;
    }
  }
  const inner = buildBlockTextIndex(parts);
  return {
    text: inner.text,
    count: texts.length,
    separators,
    locate(offset, end) {
      const at = inner.locate(offset, end);
      const block = at.block >> 1;
      // An offset on a separator (the end of the page lands on the last) is the end of the block's text, never past it.
      return { block, offset: (at.block & 1) === 1 ? texts[block]!.length : at.offset };
    },
  };
}

/** The text a block shows: the walk's own function over its element. */
export function blockText(block: Block): string {
  if (block.nodeType === Node.TEXT_NODE) return (block as Text).data;
  const el = block as Element;
  if (el.matches(NON_CONTENT)) return '';
  return collectText(el as HTMLElement).pieces.join('');
}

/** The top-level blocks of the page, in order: the article's children, then those not yet appended. */
export function blocksOf(article: HTMLElement): Block[] {
  const out: Block[] = [];
  const take = (parent: ParentNode): void => {
    for (let n = parent.firstChild; n !== null; n = n.nextSibling) {
      if (n.nodeType === Node.ELEMENT_NODE || n.nodeType === Node.TEXT_NODE) out.push(n as Block);
    }
  };
  take(article);
  const pending = pendingBlocks(article);
  if (pending) take(pending);
  return out;
}

export function createBlockCache(article: HTMLElement, opts: BlockCacheOptions = {}): BlockCache {
  const stats: BlockCacheStats = { made: 0, cleared: 0 };
  /** A block's text, by the block's own node: appending a block moves it, so its entry follows. */
  let entries = new WeakMap<Block, string>();
  /** Bumped whenever an entry is made or dropped, so a joined text is reused only while nothing changed. */
  let version = 0;
  let memo: { readonly version: number; readonly blocks: readonly Block[]; readonly index: ReturnType<typeof buildPageIndex> } | null = null;
  let warming = 0;
  /** Blocks whose DOM changed since their entry was made: read again at the next walk. */
  const dirty = new Set<Block>();
  let observer: MutationObserver | null = null;
  const WATCHED: MutationObserverInit = { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class', 'style', 'aria-hidden'] };

  function entry(block: Block): string {
    let text = entries.get(block);
    if (text === undefined) {
      text = blockText(block);
      entries.set(block, text);
      stats.made += 1;
      version += 1;
    }
    return text;
  }

  function sameBlocks(a: readonly Block[], b: readonly Block[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
    return true;
  }

  function walkBlocks(): Walked {
    const pending = pendingBlocks(article);
    if (observer && pending) observer.observe(pending, WATCHED);
    for (const block of dirty) {
      const old = entries.get(block);
      if (old === undefined) continue;
      const now = blockText(block);
      if (now !== old) {
        entries.set(block, now);
        version += 1;
      }
    }
    dirty.clear();
    const blocks = blocksOf(article);
    const texts = blocks.map(entry);
    // The joined text is kept while nothing changed; the nodes below are read again for every walk, because the
    // typesetter splits text nodes between walks and a node kept across them may be half of what it was.
    const index = memo && memo.version === version && sameBlocks(memo.blocks, blocks) ? memo.index : buildPageIndex(texts);
    /** The live nodes of the blocks a Range was asked for, read once per walk. */
    const read = new Map<number, { nodes: Text[]; pieces: string[]; index: TextIndex } | null>();
    const nodesOf = (i: number): { nodes: Text[]; pieces: string[]; index: TextIndex } | null => {
      const held = read.get(i);
      if (held !== undefined) return held;
      const block = blocks[i]!;
      const collected = block.nodeType === Node.TEXT_NODE ? { nodes: [block as Text], pieces: [(block as Text).data] } : collectText(block as HTMLElement);
      const made = collected.pieces.join('') === texts[i] ? { ...collected, index: buildTextIndex(collected.pieces) } : null;
      read.set(i, made);
      if (made === null) {
        // Nothing announced this change: the entry is wrong, so drop it and have find match the page again.
        entries.delete(block);
        version += 1;
        opts.onStale?.();
      }
      return made;
    };
    const page = article.ownerDocument;
    const walked: Walked = {
      index,
      at(offset, end): Where | null {
        if (index.text.length === 0) return null;
        const at = index.locate(offset, end);
        const found = nodesOf(at.block);
        if (!found) return null;
        const first = found.nodes[0];
        return whereIn(found.nodes, found.pieces, found.index, at.offset, end, first !== undefined && first.ownerDocument === page);
      },
    };
    memo = { version, blocks, index };
    return walked;
  }

  return {
    stats,
    walk: walkBlocks,
    async warm() {
      const mine = ++warming;
      let blocks: Block[] = [];
      let at = 0;
      let started = false;
      // Not in the caller's task: find opening is not held up by it.
      await yieldToMain('background');
      return runSliced(
        (slice) => {
          if (!started) {
            started = true;
            blocks = blocksOf(article);
          }
          while (at < blocks.length) {
            entry(blocks[at]!);
            at += 1;
            if (slice.expired()) return 'more';
          }
          return 'done';
        },
        { lane: 'background', stale: () => warming !== mine },
      );
    },
    watch() {
      if (observer) return;
      observer = new MutationObserver((records) => {
        const pending = pendingBlocks(article);
        for (const record of records) {
          let node: Node | null = record.target;
          if (node === article || node === pending) continue;
          while (node !== null && node.parentNode !== article && node.parentNode !== pending) node = node.parentNode;
          if (node !== null) dirty.add(node as Block);
        }
      });
      observer.observe(article, WATCHED);
      const pending = pendingBlocks(article);
      if (pending) observer.observe(pending, WATCHED);
    },
    unwatch() {
      observer?.disconnect();
      observer = null;
      dirty.clear();
    },
    invalidate() {
      dirty.clear();
      warming += 1;
      entries = new WeakMap();
      version += 1;
      memo = null;
      stats.cleared += 1;
    },
    cancel() {
      warming += 1;
    },
  };
}
