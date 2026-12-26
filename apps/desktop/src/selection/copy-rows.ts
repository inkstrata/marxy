// The text and the markup of all of a page that keeps only the rows near the screen (a long table, a big file's lines):
// what a copy of the whole page and Export's web page and plain text are made of. Each row is drawn once more, some at a
// time in a document where nothing loads, and cleaned as a copy of the page is, so what comes out is what the same page
// would give with every row on it, and the window is never held for long.
import { everyRowIn, eachRow, rowsStill, type EveryRow } from '../view/every-row.ts';
import { linesViewIn } from '../view/reading-lines.ts';
import { htmlFromFragment, htmlFromRange } from './copy-html.ts';
import { articleOf, inertDocument, selectsAll, textFromFragment, textFromRange } from './copy-text.ts';

export interface RowsCopy {
  /** The rows as text, a newline between them and none after the last. */
  readonly text: string;
  readonly html: string;
}

/** What `page` says under its table of what the table leaves out ("The first 100 columns of 130; Table view has them all."). */
export const saidLeftOut = (page: Element | null): string[] =>
  [...(page?.querySelectorAll('.marxy-reading-foot:not([data-marxy-sort-note], [data-marxy-rows-more], [hidden])') ?? [])].map((el) => el.textContent ?? '').filter((t) => t !== '');

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Every row of a page as text or as markup: a table with its head, and the page's line about columns it leaves out; lines
 * as preformatted text, as a file that is not open is set. `after` holds what is set after a line of the file (a note); once
 * `signal` is aborted no more is read, and what comes back is not all of it.
 */
export async function copyOfRows(every: EveryRow, as: 'text' | 'html' | 'both', o: { readonly after?: ReadonlyMap<number, string>; readonly signal?: AbortSignal } = {}): Promise<RowsCopy> {
  const { after } = o;
  const lines = every.unit === 'line';
  const texts: string[] = [];
  const html: string[] = [];
  let pre: string[] = [];
  const closePre = (): void => {
    // The first newline after the tag is not the text's.
    if (pre.length > 0) html.push(`<pre>\n${pre.join('\n')}</pre>`);
    pre = [];
  };
  const table = every.stand.closest('table');
  if (table?.tHead) {
    const head = document.createRange();
    head.selectNode(table.tHead);
    texts.push(textFromRange(head, true));
    html.push(`<table>${htmlFromRange(head, true)}<tbody>`);
  }
  await eachRow(
    every,
    inertDocument(),
    (rows, last) => {
      const text = lines || as !== 'html' ? textFromFragment(rows, 'shown') : '';
      if (as !== 'html') texts.push(text);
      if (as === 'text') return;
      if (!lines) {
        html.push(htmlFromFragment(rows));
        return;
      }
      pre.push(esc(text));
      const set = after?.get(every.lineOf!(last));
      if (set === undefined) return;
      closePre();
      html.push(set);
    },
    { signal: o.signal, ...(lines && after?.size ? { ends: (k: number) => after.has(every.lineOf!(k)) } : {}) },
  );
  closePre();
  if (table) html.push('</tbody></table>');
  for (const said of table ? saidLeftOut(table.closest('.marxy-reading')) : []) {
    texts.push(said);
    html.push(`<p>${esc(said)}</p>`);
  }
  return { text: texts.join('\n'), html: html.join('') };
}

/**
 * What a copy of `range` holds: all of the page when it is select all, though only a part of it is drawn; else what is
 * selected. Null when the page went while its rows were read. A big file's lines are copied as their text and no more, as
 * a code file is.
 */
export async function copyOfRange(range: Range, as: 'text' | 'both'): Promise<RowsCopy | null> {
  const article = articleOf(range);
  const lines = article !== null && linesViewIn(article) !== null;
  if (article !== null && selectsAll(range, article)) {
    await rowsStill(article);
    if (!selectsAll(range, article)) return null;
    const every = everyRowIn(article);
    if (every) return copyOfRows(every, lines ? 'text' : as);
  }
  return { text: textFromRange(range), html: lines || as === 'text' ? '' : htmlFromRange(range) };
}
