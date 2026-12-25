// Asks for a session's title when the row that names it comes into view, and only then: Places keeps thousands of rows in
// the page and the columns up to 300, and a session nobody has scrolled to is never read.
import { derivesTranscript } from '@marxy/core/src/index-model/session-title.ts';

export interface SessionRows {
  /** `ask` runs once, when `row` (a file's row, for `path`) is first in view; nothing for a file that holds no session. */
  watch(row: HTMLElement, path: string, ask: () => void): void;
  /** Lets go of every row, for a list drawn again. */
  stop(): void;
}

export function sessionRows(): SessionRows {
  const asks = new WeakMap<Element, () => void>();
  let seen: IntersectionObserver | null = null;
  return {
    watch(row, path, ask) {
      if (!derivesTranscript(path)) return;
      seen ??= new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          seen?.unobserve(e.target);
          asks.get(e.target)?.();
        }
      });
      asks.set(row, ask);
      seen.observe(row);
    },
    stop() {
      seen?.disconnect();
      seen = null;
    },
  };
}
