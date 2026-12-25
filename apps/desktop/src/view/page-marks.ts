// What a pane's page gets as its blocks go on it, and not before, so it costs what is on the page: the names in its text
// (names/written.ts), and the marks of a report (render/findings.ts), which it can also gain or lose later. The names are
// told first: a report cuts a name in a table's cell into the pieces it may break between. Those of blocks that go in a whole
// page at once, far above the reader, are told a little later (names/late.ts), but for a report's tables, for that reason.
import { createLateNames, tooLong, type LateNames } from '../names/late.ts';
import { tellNames } from '../names/written.ts';
import { markFindings, unmarkFindings } from '../render/findings.ts';

export interface PageMarks {
  /** What blocks get as they go on the page, by the kind the pane has then. */
  entering(blocks: ParentNode & Node, far?: boolean): void;
  /** The names still to be told in blocks that are on the page. */
  readonly late: LateNames;
  /** The pane's kind was decided again with its page up: the marks go in or come out, and the page is set again. */
  kindChanged(): Promise<void>;
}

/** `up` says whether `article` holds a file's own page now; `setAgain` measures and sets that page once its marks have changed;
 * `textChanged` hears that text on the page was cut for the names in it. */
export function createPageMarks(article: HTMLElement, kind: () => string | null, up: () => boolean, setAgain: () => Promise<void>, textChanged: () => void): PageMarks {
  const isReport = (): boolean => kind() === 'report';
  const late = createLateNames(article, textChanged);
  return {
    late,
    entering(blocks, far = false) {
      if ((far || tooLong(blocks)) && !(isReport() && blocks.querySelector('table') !== null)) late.owe(blocks);
      else tellNames(blocks);
      if (isReport()) markFindings(blocks);
    },
    async kindChanged() {
      if (isReport()) await late.told();
      if (!up()) return;
      if (isReport()) markFindings(article);
      else unmarkFindings(article);
      await setAgain();
    },
  };
}
