// When a pane's page gets the marks of a report (render/findings.ts), and when it loses them.
import { markFindings, unmarkFindings } from '../render/findings.ts';

export interface ReportMarks {
  /** What blocks get as they go on the page, by the kind the pane has then. */
  entering(blocks: ParentNode & Node): void;
  /** The pane's kind was decided again with its page up: the marks go in or come out, and the page is set again. */
  kindChanged(): Promise<void>;
}

/** `up` says whether `article` holds a file's own page now; `setAgain` measures and sets that page once its marks have changed. */
export function createReportMarks(article: HTMLElement, kind: () => string | null, up: () => boolean, setAgain: () => Promise<void>): ReportMarks {
  const isReport = (): boolean => kind() === 'report';
  return {
    entering(blocks) {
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
