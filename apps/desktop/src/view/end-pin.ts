/**
 * A page brought to its end stays there while its pieces take their real height. True from a scroll that lands at the very
 * end of a wholly mounted page until the reader scrolls up or a place is asked for: the end then follows the page as pieces
 * change height under it (they are split into lines and, being laid out only when near, take their real height as they
 * arrive), so a jump to the end stays at the end. One per view.
 */

/** How long after the reader's own input a scroll up is theirs, and how long after landing at the end the engine may move the page. */
const PIN_INPUT_MS = 600;
const PIN_SETTLE_MS = 3000;
const PIN_INPUT_TYPES = ['touchstart', 'pointerdown', 'mousedown', 'keydown'] as const;

export interface EndPinDeps {
  scroller(): HTMLElement;
  /** Whether Read is the mode on screen. */
  read(): boolean;
  /** Whether the page is wholly mounted: the end of a page still short of its height is not its end. */
  whole(): boolean;
  /** Whether an input is for this view's pane. */
  isOwnInput(event: Event): boolean;
  readonly signal: AbortSignal;
}

export interface EndPin {
  /** Whether the end is held now. */
  held(): boolean;
  /** Holds the end from here on (the page was just put there). */
  hold(): void;
  release(): void;
  /** The scroller moved; `own` when this view moved it. */
  scrolled(own: boolean): void;
  distance(): number;
  /** Puts the end back whenever `article` changes height under it, until `unwatch`. */
  watch(article: HTMLElement): void;
  unwatch(): void;
}

export function createEndPin(deps: EndPinDeps): EndPin {
  let pinned = false;
  let pinnedTop = 0;
  let pinnedAt = 0;
  let lastReaderInputAt = Number.NEGATIVE_INFINITY;
  let observer: ResizeObserver | null = null;

  const toEnd = (): void => {
    const sc = deps.scroller();
    sc.scrollTop = sc.scrollHeight;
  };

  /** Input that is the reader's, except the ones that take them to the end (those are what pins it). */
  const onInput = (event: Event): void => {
    if (event.type === 'keydown') {
      const key = event as KeyboardEvent;
      if (key.key === 'End' || (key.key === 'ArrowDown' && (key.metaKey || key.ctrlKey))) return;
    }
    if (deps.isOwnInput(event)) lastReaderInputAt = performance.now();
  };
  for (const type of PIN_INPUT_TYPES) window.addEventListener(type, onInput, { capture: true, passive: true, signal: deps.signal });

  const pin: EndPin = {
    held: () => pinned,
    hold() {
      pinned = true;
      pinnedTop = deps.scroller().scrollTop;
      pinnedAt = performance.now();
    },
    release() {
      pinned = false;
    },
    distance() {
      const sc = deps.scroller();
      return sc.scrollHeight - sc.clientHeight - sc.scrollTop;
    },
    /**
     * Whether this scroll is the reader at the end of the whole page, or away from it. A scroll up the reader did not
     * make, soon after they landed at the end, is the engine's (laying out a piece that has just come near the screen can
     * move the offset with the height unchanged): the end is put back. A scroll up after the reader's own input, or
     * after the settling time, is theirs and ends the pin. A scroll the view made (`own`, a restore) never pins: one
     * clamped on a page still short of its height would otherwise follow the end as the page grows (the relaunch fault).
     */
    scrolled(own) {
      const sc = deps.scroller();
      const top = sc.scrollTop;
      if (!own && top > 0 && pin.distance() <= 2 && deps.read() && deps.whole()) return pin.hold();
      if (!pinned || top >= pinnedTop - 1) return;
      const now = performance.now();
      // The reader's wheel is not listened for (a wheel listener makes WebKit repaint the whole page after every layout):
      // a wheel or a key moves the page a little, and what the engine did moved it by more than three screens.
      if (now - lastReaderInputAt < PIN_INPUT_MS || now - pinnedAt > PIN_SETTLE_MS || pinnedTop - top < sc.clientHeight * 3) pinned = false;
      else toEnd();
    },
    watch(article) {
      observer = new ResizeObserver(() => {
        if (pinned && !article.hidden && deps.read() && pin.distance() > 2) toEnd();
      });
      observer.observe(article);
    },
    unwatch() {
      observer?.disconnect();
      observer = null;
    },
  };
  return pin;
}
