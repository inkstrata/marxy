// The reader's place in a page of the app's own that scrolls as one (an HTML file, a mail message): kept as how far down the
// scroll range the page is, in positions.json as a book's place is, and put back when the page is drawn again after a
// launch, Back or a tab click. The page has no byte ranges to name, so the place is byte 0 and the fraction is the scroll's.
import type { ViewerMemory } from './types.ts';

/** What the places file holds with a scroll fraction, so a place kept for a text document of the same name is not taken for it. */
export const SCROLL_STAMP = 'scroll';

/** How long a place put back is held while the page grows under it (a frame sizing itself to its page, pictures). */
const HOLD_MS = 2000;

/** How far down its range a scroller is, 0 to 1; 0 where it does not scroll. */
export function scrollFraction(s: Pick<HTMLElement, 'scrollTop' | 'scrollHeight' | 'clientHeight'>): number {
  const range = s.scrollHeight - s.clientHeight;
  return range > 0 ? Math.min(1, Math.max(0, s.scrollTop / range)) : 0;
}

/** The scroll offset a fraction names on a scroller of this size. */
export function scrollTopFor(fraction: number, s: Pick<HTMLElement, 'scrollHeight' | 'clientHeight'>): number {
  return Math.round(Math.min(1, Math.max(0, fraction)) * Math.max(0, s.scrollHeight - s.clientHeight));
}

export interface PagePlace {
  /**
   * The page was drawn into `scroller`: its scrolls are kept, and when `land` the place kept from before is put back
   * (once positions.json is read), held while the page grows, until the reader moves it.
   */
  watch(scroller: HTMLElement, land: boolean): void;
  destroy(): void;
}

export function createPagePlace(remember: ViewerMemory | undefined, length: () => number): PagePlace {
  let off: (() => void) | null = null;
  let gone = false;
  function watch(scroller: HTMLElement, land: boolean): void {
    off?.();
    // The offset this view last put the page at: a scroll that finds another is the reader's.
    let set = scroller.scrollTop;
    let held = land && remember !== undefined;
    let observer: ResizeObserver | null = null;
    let timer = 0;
    let frame = 0;
    const release = (): void => {
      held = false;
      observer?.disconnect();
      clearTimeout(timer);
    };
    const onScroll = (): void => {
      if (held && scroller.scrollTop !== set) release();
      if (!remember || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        remember.note({ byteOffset: 0, fraction: scrollFraction(scroller) }, SCROLL_STAMP);
      });
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    off = () => {
      scroller.removeEventListener('scroll', onScroll);
      release();
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      off = null;
    };
    if (!held || !remember) return;
    void remember.stored(length(), SCROLL_STAMP).then((kept) => {
      if (!kept || !held || gone || kept.fraction <= 0 || scroller.scrollTop !== set) return release();
      const put = (): void => {
        scroller.scrollTop = scrollTopFor(kept.fraction, scroller);
        set = scroller.scrollTop;
      };
      put();
      const col = scroller.firstElementChild;
      if (col && typeof ResizeObserver === 'function') {
        observer = new ResizeObserver(() => {
          if (held) put();
        });
        observer.observe(col);
      }
      timer = window.setTimeout(release, HOLD_MS);
    });
  }
  return {
    watch,
    destroy() {
      gone = true;
      off?.();
    },
  };
}
