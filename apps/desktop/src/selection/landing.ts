// Landing on a fragment of the page in one pane: a heading or a cited line, on the page yet or not. While the page shows its
// first part, a heading nothing below can change is landed on at once, and another when the whole parse is in.

import { isMarkdownPath } from '@marxy/core';
import { readingLine } from '@marxy/core/src/position/blocks.ts';
import { fragmentIdCandidates, fragmentLanding, headingInPart, headingStartsById, lineFragment } from '@marxy/core/src/render/heading-ids.ts';
import { exposeAt } from '../depths/dress.ts';
import { byteOfLine, lineCount } from '../line/refs.ts';
import type { SelectionTarget } from './view.ts';

/** `scroller`: what the pane scrolls now. */
export function landingOn(page: SelectionTarget, scroller: () => HTMLElement): (fragment: string) => void {
  /** How many fragments this pane was asked to land on. */
  let landings = 0;

  /** Scroll the heading with `id` to the reading line of the pane; false when it is not on the page (yet). */
  const scrollToFragment = (fragment: string): boolean => {
    const { article } = page;
    const box = scroller();
    const ids = fragmentIdCandidates(fragment);
    if (ids.length === 0 || !page.store()) return true;
    let target: Element | null = null;
    for (const id of ids) {
      target = article.querySelector(`#${CSS.escape(id)}`); // scale: at most four candidate ids for one fragment
      if (target) break;
    }
    if (!(target instanceof HTMLElement)) return false;
    exposeAt(target);
    const top = target.getBoundingClientRect().top + box.scrollTop - readingLine(box.clientHeight);
    box.scrollTop = Math.max(0, top);
    return true;
  };

  /** Where the fragment lands in the parsed document, mounted or not: a cited line (`L12`) or a heading. */
  const fragmentTarget = (fragment: string): ReturnType<typeof fragmentLanding> => {
    const store = page.store();
    const snap = store?.snapshot(); // unfolded: a link is pressed on the page as it is drawn
    if (!store || !snap) return undefined;
    const bytes = snap.buffer.bytes;
    const lineByte = (line: number): number => byteOfLine(bytes, Math.min(line, lineCount(bytes))) ?? 0;
    // A data file or code has lines and no headings: asked for its tree, it would be parsed whole as Markdown.
    const starts = lineFragment(fragment) === undefined && (store.parsed() || isMarkdownPath(snap.path)) ? headingStartsById(snap.ast) : new Map<string, number>();
    return fragmentLanding(starts, fragment, lineByte);
  };

  /** As `fragmentTarget`, while the page's parse is coming: a line, or a heading of its first part that nothing below can change. */
  const landingInPart = (fragment: string): ReturnType<typeof fragmentLanding> => {
    const bytes = page.store()?.snapshot().buffer.bytes; // unfolded: the bytes the part was parsed from
    const part = page.part?.()?.ast;
    if (!bytes || !part) return undefined;
    if (lineFragment(fragment) !== undefined) return fragmentTarget(fragment);
    const hit = headingInPart(part, bytes, fragment);
    return hit === undefined ? undefined : { kind: 'heading', ...hit };
  };

  /**
   * Lands on `hit` through the view, as an open lands on a place: held while the page is set around it, and newer than a
   * place the view was still putting back (an open landing on its stored place when the link was followed).
   */
  const landAt = (hit: NonNullable<ReturnType<typeof fragmentLanding>>): void => {
    if (hit.kind === 'heading') {
      const el = page.article.querySelector(`#${CSS.escape(hit.id)}`);
      if (el instanceof HTMLElement) exposeAt(el);
    }
    page.landOn(hit.start);
  };

  /**
   * Land on a fragment. A long document mounts progressively, so the heading may not be on the page
   * yet: the view mounts through it, at once, and lands, holding it while the passes set the page until the reader
   * moves. Another id is scrolled to if it is on the page; an id with nothing to land on does nothing.
   */
  const landFragment = (fragment: string): void => {
    // Where it is, is read from the parse: a page that waits for that lands once it is in.
    const here = page.coming?.() ?? null;
    // The link followed last is where the reader wants to be: one that still waits is let go.
    const turn = ++landings;
    if (here !== null) {
      const store = page.store();
      const near = landingInPart(fragment);
      if (near !== undefined) {
        landAt(near);
        return;
      }
      void here.then(() => {
        if (page.store() === store && landings === turn) landFragment(fragment);
      });
      return;
    }
    const hit = fragmentTarget(fragment);
    if (hit !== undefined) landAt(hit);
    else scrollToFragment(fragment);
  };

  return landFragment;
}
