// Whether what the reader asked of the left section may still be done. A panel takes the keys, walks the page to a hit, sets
// Find's words or lays a lens only once its code is loaded and its own reading is done, and by then the reader may have asked
// for something else: that is the newer, and the page, the keys and Find are left to it. The panel still shows itself.
import type { AppHandle } from '../app-types.ts';
import { keyOwner } from '../keys/owner.ts';

/** Taken when the reader asks for something, and asked later: is it still the last thing they asked for? */
export type Claim = () => boolean;

/** Is the focused pane the same one, with nothing opened or asked for in it since? */
export function pageClaim(handle: Pick<AppHandle, 'panes'>): Claim {
  const pane = handle.panes().focused;
  const asks = pane.content.asks();
  return () => handle.panes().focused === pane && pane.content.asks() === asks;
}

export interface SectionClaims {
  /**
   * What the section was asked for: stands until the keys leave it (Escape or Tab back to the page, Find, the Line, a press
   * on the page), or a field or a control in it is used, or it is asked for something else. The keys are given to the
   * section before it is taken, a panel still loading included: that they left is how the rest is known.
   */
  keys(): Claim;
  /** The same, and `pageClaim` too: for what is done to the page in front. */
  page(): Claim;
  /** Keys lent to the section while what was asked for loads: the reader has not used it since, nor asked it for anything else. */
  lent(): Claim;
  /** The reader asked for something else: every claim taken so far falls. */
  end(): void;
}

export function sectionClaims(handle: Pick<AppHandle, 'panes'>, drawer: HTMLElement, signal: AbortSignal): SectionClaims {
  let turn = 0;
  let uses = 0;
  const end = (): void => {
    turn++;
    uses++;
  };
  /** A menu opened on a row has the keys for the section, and gives them back. */
  const inside = (): boolean => drawer.contains(document.activeElement) || keyOwner() === 'menu';
  drawer.addEventListener('focusout', (e) => {
    const to = e.relatedTarget;
    // Said at once: the Line may be closed again, and the keys back here, before any later look.
    if (to instanceof Element) {
      if (!drawer.contains(to) && to.closest('[role="menu"]') === null) turn++;
      return;
    }
    // To nothing: a press on the page, or a draw making the focused control again, which has the keys back in the same task.
    setTimeout(() => {
      if (!inside()) turn++;
    }, 0);
  }, { signal });
  // Captured, so a claim that the press itself takes is the newer.
  drawer.addEventListener('input', end, { capture: true, signal });
  drawer.addEventListener('click', (e) => e.target instanceof Element && e.target.closest('button, .marxy-l-prow') && end(), { capture: true, signal });
  const keys = (): Claim => {
    const asked = turn;
    // Asked with the keys left where they were (a press on the rail): they are not looked for here.
    const held = inside();
    return () => turn === asked && (!held || inside());
  };
  return {
    keys,
    page() {
      const here = keys();
      const page = pageClaim(handle);
      return () => here() && page();
    },
    lent() {
      const asked = ++uses;
      return () => uses === asked;
    },
    end,
  };
}
