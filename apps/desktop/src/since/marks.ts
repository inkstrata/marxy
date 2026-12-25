// The marks of what another program changed, drawn beside the page while the reader walks through them: a bar in the
// margin along each block, row or line that is new or changed, and a short tick where something was taken out. They sit
// in a layer of their own in the pane, so no block is touched, nothing moves, and a page set again keeps its marks.
//
// The layer follows the page: drawn again, once a frame, when blocks come in, change size or are set again, and only
// while the marks are up.
import type { SinceTracker } from './since.ts';
import { drawnBefore, elementsAt, footOf } from './elements.ts';
import type { DocumentStore } from '../document/store.ts';

const LAYER = 'marxy-since-layer';
/** The most places drawn, those round the one the reader is at; the spine shows as many, and the word says so. */
export const PLACES_MAX = 600;
/** How far into the margin a bar stands from the text, and from a page of lines, whose own gutter is narrow. */
const BAR_PX = 36;
const LINES_BAR_PX = 9;
const EDGE_PX = 3;
/** The rule of what was taken out is drawn this far above the part after it (frame.css), and as far below one it stands under. */
const RULE_PX = 6.5;

export interface SincePane {
  readonly host: HTMLElement;
  readonly article: HTMLElement;
  path(): string | null;
  readonly content: { store(): DocumentStore | null; onDocumentChange(cb: () => void): () => void };
  readonly view: { readonly mode: string; viewer(): unknown };
}

/** Whether `pane` shows a page its changes can be marked on: text set by Marxy, in Read. */
export const marksOn = (pane: SincePane): boolean => pane.view.mode === 'rendered' && pane.view.viewer() === null && !pane.article.hidden && pane.content.store() !== null;

/** Draws the marks of the file `pane` shows while they are up; returns the off switch. */
export function followSinceMarks(pane: SincePane, since: SinceTracker): () => void {
  let layer: HTMLElement | null = null;
  let frame = 0;
  let watching = false;

  const draw = (): void => {
    frame = 0;
    const path = pane.path();
    const now = path === null ? null : since.of(path);
    const store = pane.content.store();
    if (!now || now.at === null || !now.places || !store || !marksOn(pane)) return clear();
    watch();
    const { article, host } = pane;
    if (!layer) {
      layer = document.createElement('div');
      layer.className = LAYER;
      layer.setAttribute('aria-hidden', 'true');
    }
    // Before the notices region, which stays the pane's last child to pin to its foot (pane/dom.ts).
    if (layer.parentElement !== host) host.insertBefore(layer, host.querySelector(':scope > [role="status"]'));
    // unfolded: the marks stand beside the page as it is drawn, which is made from these bytes
    const bytes = store.snapshot().buffer.bytes;
    const origin = layer.getBoundingClientRect();
    const paneBox = host.getBoundingClientRect();
    const page = article.getBoundingClientRect();
    const style = getComputedStyle(article);
    const rtl = style.direction === 'rtl';
    const lines = article.getAttribute('data-marxy-page') === 'lines';
    const gap = lines ? LINES_BAR_PX : BAR_PX;
    // One column for the whole page, as a printed change bar has: beside the text's own edge, never past the pane's.
    const x = rtl
      ? Math.min(page.right - parseFloat(style.paddingRight) + gap - 3, paneBox.right - EDGE_PX - 3)
      : Math.max(page.left + parseFloat(style.paddingLeft) - gap, paneBox.left + EDGE_PX);
    const bars: { top: number; height: number; kind: string; at: boolean }[] = [];
    // Every box is read before any bar is written, so all of them cost one layout.
    const from = Math.max(0, Math.min(now.at - PLACES_MAX / 2, now.places.length - PLACES_MAX));
    for (const [k, place] of now.places.slice(from, from + PLACES_MAX).entries()) {
      const at = from + k === now.at;
      const found = elementsAt(article, place, bytes);
      if (found.length === 0) {
        // Taken out before text the page does not show, or at the file's end: it stood after the last part drawn before that.
        const before = place.kind === 'removed' ? drawnBefore(article, place.start) : null;
        if (before === null || before.getClientRects().length === 0) continue; // scale: at most PLACES_MAX places, reads only
        bars.push({ top: footOf(before) + 2 * RULE_PX, height: 0, kind: 'removed', at });
        continue;
      }
      const first = found[0]!.getBoundingClientRect(); // scale: at most PLACES_MAX places, reads only
      const last = found[found.length - 1]!.getBoundingClientRect(); // scale: as the line above
      if (first.height === 0 && last.height === 0) continue;
      const { top } = first;
      bars.push(place.kind === 'removed' ? { top, height: 0, kind: 'removed', at } : { top, height: last.bottom - top, kind: place.kind, at });
    }
    const made = document.createDocumentFragment();
    for (const b of bars) {
      const el = document.createElement('i');
      el.className = 'marxy-since-mark';
      el.setAttribute('data-marxy-since', b.kind);
      if (b.at) el.setAttribute('data-marxy-since-at', '');
      el.style.left = `${Math.round(x - origin.left)}px`;
      el.style.top = `${(b.top - origin.top).toFixed(1)}px`;
      if (b.kind !== 'removed') el.style.height = `${b.height.toFixed(1)}px`;
      made.append(el);
    }
    layer.replaceChildren(made);
  };
  const later = (): void => {
    frame ||= requestAnimationFrame(draw);
  };

  const resized = new ResizeObserver(later);
  const mounted = new MutationObserver(later);
  function watch(): void {
    if (watching) return;
    watching = true;
    resized.observe(pane.article);
    resized.observe(pane.host);
    mounted.observe(pane.article, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden', 'class'] });
  }
  function clear(): void {
    layer?.remove();
    layer = null;
    if (!watching) return;
    watching = false;
    resized.disconnect();
    mounted.disconnect();
  }

  const offSince = since.onChange((path) => {
    if (path === pane.path()) later();
  });
  const offDoc = pane.content.onDocumentChange(later);
  const modes = new MutationObserver(later);
  modes.observe(pane.host, { attributes: true, attributeFilter: ['data-marxy-mode', 'data-marxy-kind'] });
  modes.observe(pane.article, { attributes: true, attributeFilter: ['hidden'] });
  later();
  return () => {
    offSince();
    offDoc();
    modes.disconnect();
    cancelAnimationFrame(frame);
    clear();
  };
}
