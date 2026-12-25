// A page that keeps only the rows near the screen (a long table, a big file's lines), on paper: a sheet has no scrollbar,
// so while the page is with the system's print its rows stand beside the ones on the screen, out of sight there and in
// their place on the sheet. The rows on the screen, and so the reader's place, are not touched; the others are let go
// when the print is over. A file longer than a print can bear is cut, and a line under the rows says so.

import { firstOf } from '@marxy/core';
import type { EveryRow } from './every-row.ts';

/** On the drawn rows' box while a print is on: the screen shows it, the paper does not. */
export const ON_SCREEN = 'data-marxy-paper-part';
/** On the box of rows drawn for the paper, and the line under them: the paper shows them, the screen does not. */
export const FOR_PAPER = 'data-marxy-paper-whole';

/** Puts the window back where the reader had it once the page has been laid out for paper, for each box with rows standing in its place. */
const backs = new WeakMap<Element, () => void>();

/**
 * Whether the system is laying the page out for paper now, with others standing for the rows drawn in `stand`: the window's
 * rows are out of the layout, and where it says they are and how wide is not the reader's place. Asked before anything is
 * drawn for the window, so the first to ask once the page is the window's again finds it where the reader had it.
 */
export function onPaper(stand: Element): boolean {
  if (!stand.hasAttribute(ON_SCREEN)) return false;
  backs.get(stand)?.();
  return matchMedia('print').matches;
}

/**
 * The most rows or lines drawn for paper: 320 sheets of a narrow table. Chromium's print of a table grows faster than the
 * table, and its page crashed at 20,000 rows of four columns.
 */
export const PAPER_MAX_ROWS = 10_000;
/** The most markup made of them, in UTF-16 units, which holds rows of many columns and very long lines to as much. */
export const PAPER_MAX_MARKUP = 4_000_000;

/** The first of `count` rows as markup, `at(k)` the k-th, to the bounds above and never none; and how many they are. */
export function markupFor(count: number, at: (k: number) => string): { readonly html: string; readonly drawn: number } {
  const parts: string[] = [];
  let units = 0;
  while (parts.length < Math.min(count, PAPER_MAX_ROWS)) {
    const row = at(parts.length);
    if (parts.length > 0 && units + row.length > PAPER_MAX_MARKUP) break;
    parts.push(row);
    units += row.length;
  }
  return { html: parts.join(''), drawn: parts.length };
}

/**
 * Puts the rows of a page beside its drawn ones, to stand in their place on paper; the function returned takes them away.
 * `back` puts the window back after paper (`onPaper`).
 */
export function standForPaper(every: EveryRow, back: () => void): () => void {
  const { stand } = every;
  const { html, drawn } = markupFor(every.count, every.html);
  const made = document.createElement('template');
  made.innerHTML = html;
  const rows = made.content;
  const whole = stand.cloneNode(false) as HTMLElement;
  whole.removeAttribute('id');
  // The page's blocks, the cursor's stops and its places are read from what carries bytes: these rows are none of them.
  for (const el of rows.querySelectorAll('[data-marxy-s]')) {
    el.removeAttribute('data-marxy-s');
    el.removeAttribute('data-marxy-e');
  }
  whole.append(rows);
  const added = [whole];
  if (drawn < every.count) {
    const line = document.createElement('div');
    line.className = 'marxy-reading-foot';
    line.textContent = firstOf(drawn, every.unit, every.count);
    added.push(line);
    (stand.closest('.marxy-reading-scroll') ?? stand).after(line);
  }
  for (const el of added) {
    el.hidden = true;
    el.setAttribute(FOR_PAPER, '');
  }
  stand.after(whole);
  stand.setAttribute(ON_SCREEN, '');
  backs.set(stand, back);
  return () => {
    for (const el of added) el.remove();
    stand.removeAttribute(ON_SCREEN);
  };
}
