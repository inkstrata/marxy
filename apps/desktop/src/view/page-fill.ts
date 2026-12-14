// Whether Read's page for a file is its lines, drawn as code or as a log. Such a page fills the pane from the gutter, as
// Source does: the article carries `data-marxy-page="lines"` and base.css lifts the measure for it. The answer comes from
// the file's name, its kind and the reading already chosen, never from the page, so it costs the same for any size.
import type { Kind } from '@marxy/core';
import type { Reading } from '@marxy/core/src/reading/index.ts';
import { parserOfPath } from '../document/store.ts';

/** The article's attribute, and its value on a page of lines. */
export const PAGE_ATTRIBUTE = 'data-marxy-page';
export const LINES_PAGE = 'lines';

/**
 * Whether `path`, read as `kind`, is set as a run of lines: parsed as code (a log is code in the log language), and drawn
 * from that parse or as a big file's lines. A reading of another shape (a data tree, a table, records) and a big Markdown
 * file read as lines keep the column; so does plain text, which is prose more often than not.
 */
export function readsAsLines(path: string, kind: string | null, reading: Reading | null): boolean {
  if (parserOfPath(path, (kind ?? undefined) as Kind | undefined) !== 'code') return false;
  return reading === null || (reading.lines !== undefined && !reading.lines.markdown);
}

/** Puts the mark on the article, or takes it off; the same answer again writes nothing. */
export function markLinesPage(article: HTMLElement, lines: boolean): void {
  if ((article.getAttribute(PAGE_ATTRIBUTE) === LINES_PAGE) === lines) return;
  if (lines) article.setAttribute(PAGE_ATTRIBUTE, LINES_PAGE);
  else article.removeAttribute(PAGE_ATTRIBUTE);
}
