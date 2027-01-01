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
 * Puts the rows of a page beside its drawn ones, to stand in their place on paper: `page` is the one made for them, where
 * the view's own would not hold them, and `letGo` takes them away.
 */
export function standForPaper(every: EveryRow): { readonly page: HTMLElement | null; letGo(): void } {
  const { stand } = every;
  const { html, drawn } = markupFor(every.count, every.html);
  const made = document.createElement('template');
  made.innerHTML = html;
  // The page's blocks, the cursor's stops and its places are read from what carries bytes: these rows are none of them.
  for (const el of made.content.querySelectorAll('[data-marxy-s]')) {
    el.removeAttribute('data-marxy-s');
    el.removeAttribute('data-marxy-e');
  }
  const sheet = every.sheet?.() ?? null;
  const rows = sheet?.rows ?? (stand.cloneNode(false) as HTMLElement);
  rows.removeAttribute('id');
  rows.append(made.content);
  rows.setAttribute(FOR_PAPER, '');
  const added: HTMLElement[] = [];
  let line: HTMLElement | null = null;
  if (drawn < every.count) {
    line = document.createElement('div');
    line.className = 'marxy-reading-foot';
    line.textContent = firstOf(drawn, every.unit, every.count, every.where);
  }
  if (sheet) {
    if (line) sheet.page.append(line);
    // In a box of its own: a page that is hidden itself still takes part in the window's layout (base.css).
    const box = document.createElement('div');
    box.append(sheet.page);
    added.push(box);
    stand.after(box);
  } else {
    if (line) {
      added.push(line);
      (stand.closest('.marxy-reading-scroll') ?? stand).after(line);
    }
    added.push(rows);
    stand.after(rows);
  }
  for (const el of added) {
    el.hidden = true;
    el.setAttribute(FOR_PAPER, '');
  }
  stand.setAttribute(ON_SCREEN, '');
  return {
    page: sheet?.page ?? null,
    letGo() {
      for (const el of added) el.remove();
      stand.removeAttribute(ON_SCREEN);
    },
  };
}
