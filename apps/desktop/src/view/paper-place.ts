// The reader's place in a view while the system lays its page out for paper. On paper the page has another width and
// another length, and the engine may take the window anywhere in it (WebKit to the top, Chromium to the end): none of that is
// the reader's. So while the page is on paper the view reads no place from it, and measures nothing and puts nothing
// back by it; what was asked for meanwhile waits. Once the page is the window's again it goes to one place, before anything
// of it is drawn or measured: the place asked for last while it was away, or the one the reader had. One per view.

export interface PaperPlaceDeps {
  scroller(): HTMLElement;
  /** The page is the window's again, at the reader's offset. `missed`: a pass was put off, and the page is to be set again. */
  back(missed: boolean): void;
  readonly signal: AbortSignal;
}

export interface PaperPlace {
  /** Whether the page is laid out for paper now. The first to ask once it no longer is finds the window back in its place. */
  up(): boolean;
  /** `up`, for a pass that sets the page: put off, it is made up for afterwards. */
  putsOff(): boolean;
  /** The reader's offset is `top` now. */
  at(top: number): void;
  /** Resolves when the page is the window's. */
  over(): Promise<void>;
}

export function createPaperPlace(deps: PaperPlaceDeps): PaperPlace {
  const { signal } = deps;
  const media = matchMedia('print');
  let top = deps.scroller().scrollTop;
  let away = false;
  let missed = false;
  let waiting: (() => void)[] = [];

  const up = (): boolean => {
    if (media.matches) return (away = true);
    if (!away) return false;
    away = false;
    const sc = deps.scroller();
    if (sc.scrollTop !== top) sc.scrollTop = top;
    const again = missed;
    missed = false;
    deps.back(again);
    const over = waiting;
    waiting = [];
    for (const go of over) go();
    return false;
  };
  // A print that begins and ends within one task is told of only here: what moved meanwhile was not the reader's doing.
  const turned = (): void => {
    away = true;
    up();
  };
  media.addEventListener('change', turned, { signal });
  window.addEventListener('afterprint', turned, { signal });
  window.addEventListener(
    'beforeprint',
    () => {
      // A scroll of this moment has had no event yet, and is the reader's.
      if (up()) return;
      top = deps.scroller().scrollTop;
      away = true;
    },
    { signal },
  );

  return {
    up,
    putsOff: () => up() && (missed = true),
    at: (to) => (top = to),
    over: () => (up() ? new Promise((resolve) => waiting.push(resolve)) : Promise.resolve()),
  };
}
