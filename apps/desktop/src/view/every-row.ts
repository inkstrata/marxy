// Every row of a page that keeps only the ones near the screen (a long table, a big file's lines), for what leaves the
// page: a print, an exported file, a copy of all of it. The rows are those the reader has, in the order and with the
// filter or level they see, held as they were when asked for: a sort or a reload that comes while they are being
// written does not mix two orders in one file. The two views say what their rows are; whoever wants them all asks here.
import { runSliced } from '../scheduler/index.ts';
import { linesViewIn, type LinesView } from './reading-lines.ts';
import { rowsViewIn, type RowsView } from './reading-rows.ts';

export interface EveryRow {
  readonly unit: 'row' | 'line';
  /** The box on the page that holds the ones drawn: the table's body, or the lines' own. */
  readonly stand: HTMLElement;
  readonly count: number;
  /** The view that has them all, where a paper has only the first of them; Read, unless it says. */
  readonly where?: string;
  /** The `k`-th as the page draws it. */
  html(k: number): string;
  /** The file's line the `k`-th is, from 0, where the rows are lines. */
  lineOf?(k: number): number;
  /** What stands for `stand` on paper, for a view whose own boxes would not hold them all there (Source, its table). */
  sheet?(): PaperSheet;
}

/** A page made for the paper alone. */
export interface PaperSheet {
  /** The page, dressed as Read's is. */
  readonly page: HTMLElement;
  /** The box in it that takes the rows. */
  readonly rows: HTMLElement;
}

/** A view that keeps only some of its rows drawn, as whoever wants them all asks it. */
export interface KeptRows {
  /** Every row it has, as it is now; null when all of them are on the page. */
  every(): EveryRow | null;
  /** Resolves when they are all known and in the order asked for; `most` is how many will be taken, where that is less. */
  still(most?: number): Promise<void>;
}

const viewIn = (article: Element): RowsView | LinesView | null => rowsViewIn(article) ?? linesViewIn(article);

/** The rows of the page in `article` that keeps only some of them drawn; null for a page that is all there. */
export const everyRowIn = (article: Element): EveryRow | null => viewIn(article)?.every() ?? null;

/**
 * Resolves when the page in `article` is wholly in it (`complete` says when) and every row or line of it is known and in
 * the order asked for, so all of them can be taken. A file written again meanwhile has its page set anew, and that one's
 * rows are waited for.
 */
export async function rowsStill(article: Element, complete: () => Promise<void> = () => Promise.resolve()): Promise<void> {
  let waited: RowsView | LinesView | null;
  do {
    await complete();
    waited = viewIn(article);
    await waited?.still();
  } while (viewIn(article) !== waited);
}

/** Rows made at once, and the markup of them in UTF-16 units: a few milliseconds of work, whichever comes first. */
const AT_ONCE = 50;
const UNITS_AT_ONCE = 16_000;

/**
 * Hands `take` every row, drawn in `doc` as the page draws them, some at a time and in order, with which was the last of
 * them; the loop is given back between slices. `ends(k)` closes a run at the `k`-th, for what is set after that row; `signal` stops it.
 */
export async function eachRow(
  every: EveryRow,
  doc: Document,
  take: (rows: DocumentFragment, last: number) => void,
  o: { readonly ends?: (k: number) => boolean; readonly signal?: AbortSignal } = {},
): Promise<void> {
  const box = doc.createElement('template');
  let k = 0;
  await runSliced((slice) => {
    while (k < every.count) {
      const parts: string[] = [];
      for (let units = 0; k < every.count && parts.length < AT_ONCE && units < UNITS_AT_ONCE; ) {
        const row = every.html(k++);
        parts.push(row);
        units += row.length;
        if (o.ends?.(k - 1)) break;
      }
      box.innerHTML = parts.join('');
      take(box.content, k - 1);
      if (slice.expired()) return 'more';
    }
    return 'done';
  }, { signal: o.signal });
}
