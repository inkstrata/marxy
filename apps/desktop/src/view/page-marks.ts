// What a pane's page gets as its blocks go on it, and not before, so it costs what is on the page: the names in its text
// (names/written.ts), and the marks of a report (render/findings.ts), which it can also gain or lose later. The names are
// told first: a report cuts a name in a table's cell into the pieces it may break between.
import { tellNames } from '../names/written.ts';
import { markFindings, unmarkFindings } from '../render/findings.ts';

export interface PageMarks {
  /** What blocks get as they go on the page, by the kind the pane has then. */
  entering(blocks: ParentNode & Node): void;
  /** The pane's kind was decided again with its page up: the marks go in or come out, and the page is set again. */
  kindChanged(): Promise<void>;
}

/** `up` says whether `article` holds a file's own page now; `setAgain` measures and sets that page once its marks have changed. */
export function createPageMarks(article: HTMLElement, kind: () => string | null, up: () => boolean, setAgain: () => Promise<void>): PageMarks {
  const isReport = (): boolean => kind() === 'report';
  return {
    entering(blocks) {
      tellNames(blocks);
      if (isReport()) markFindings(blocks);
    },
    async kindChanged() {
      if (!up()) return;
      if (isReport()) markFindings(article);
      else unmarkFindings(article);
      await setAgain();
    },
  };
}
