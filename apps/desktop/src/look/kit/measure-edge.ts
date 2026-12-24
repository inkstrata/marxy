// The measure's edge on the page itself: a dashed line down the end of the column with a grip that sets the measure where it
// is seen, drawn only while Look is open and only on a page that has a measure (prose; code and tables run to the edge). It
// stands over the window at the pane's own box and moves no layout: one box read after a paint, nothing while the page rests.
import { el } from '../../frame/dom.ts';
import type { LookPainter } from '../paint.ts';
import type { LookCtx } from './context.ts';

/** The app holds the column to these many characters. */
const MIN = 45;
const MAX = 80;

export interface MeasureEdge {
  /** Shows `chars` at the edge while a dial is held; null lets it go. */
  hold(chars: number | null): void;
  destroy(): void;
}

export function mountMeasureEdge(painter: LookPainter, ctx: LookCtx): MeasureEdge {
  const rule = el('div', 'marxy-lk-measure');
  const label = el('span', 'marxy-lk-measure-n');
  const grip = el('div', 'marxy-lk-measure-handle');
  grip.title = 'Drag to set the measure';
  grip.setAttribute('role', 'slider');
  grip.setAttribute('aria-label', 'Measure');
  grip.setAttribute('aria-valuemin', String(MIN));
  grip.setAttribute('aria-valuemax', String(MAX));
  rule.append(label, grip);
  rule.hidden = true;
  document.body.append(rule);
  let held: number | null = null;

  /** A paragraph of the page that is laid out: its width is the column's. */
  const paragraph = (): HTMLElement | null => painter.page().drawn.querySelector<HTMLElement>(':scope > .marxy-article:not([hidden]) > p');

  function place(): void {
    const { host, unset } = painter.page();
    const res = ctx.resolved();
    // A look tried, or the page as it was found, has a measure of its own that the grip would not be setting.
    const seen = ctx.seeing()?.kind;
    const p = unset || seen === 'look' || seen === 'before' || res.facts.chars === null ? null : paragraph();
    const box = p?.getBoundingClientRect();
    if (!box || box.width === 0) {
      rule.hidden = true;
      return;
    }
    const head = host.querySelector(':scope > .marxy-head')?.getBoundingClientRect();
    const pane = host.getBoundingClientRect();
    const top = Math.max(0, head?.bottom ?? pane.top);
    // A pane too narrow for the column shows no edge past its own.
    rule.hidden = box.right > pane.right;
    rule.style.left = `${Math.round(box.right)}px`;
    rule.style.top = `${Math.round(top)}px`;
    rule.style.height = `${Math.max(0, Math.round(Math.min(window.innerHeight, pane.bottom) - top))}px`;
    const chars = held ?? res.facts.chars ?? 0;
    grip.setAttribute('aria-valuenow', String(chars));
    label.textContent = `${chars} characters`;
    rule.toggleAttribute('data-marxy-held', held !== null);
  }

  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const p = paragraph();
    const shown = ctx.resolved().facts.chars;
    if (!p || !shown) return;
    try {
      grip.setPointerCapture(e.pointerId);
    } catch {
      /* a synthetic pointer has nothing to capture */
    }
    const startX = e.clientX;
    const start = ctx.look().measure;
    const perChar = p.getBoundingClientRect().width / shown;
    const drag = new AbortController();
    const move = (ev: PointerEvent): void => {
      held = Math.round(Math.min(MAX, Math.max(MIN, start + (ev.clientX - startX) / perChar)));
      ctx.set('measure', held);
    };
    const up = (): void => {
      drag.abort();
      held = null;
      place();
    };
    grip.addEventListener('pointermove', move, { signal: drag.signal });
    grip.addEventListener('pointerup', up, { signal: drag.signal });
    grip.addEventListener('pointercancel', up, { signal: drag.signal });
  });

  // A change of type sets the page again a moment after it is painted: the column's end is read once more when it has moved.
  const moved = new ResizeObserver(() => place());
  let watched: HTMLElement | null = null;
  const off = ctx.onPaint(() => {
    const p = paragraph();
    if (p !== watched) {
      moved.disconnect();
      if (p) moved.observe(p);
      watched = p;
    }
    place();
  });
  // Where the column sits changes no size: the frame after the setting is applied reads it.
  const attrs = new MutationObserver(() => place());
  attrs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-marxy-column'] });

  return {
    hold(chars) {
      held = chars;
      place();
    },
    destroy() {
      off();
      moved.disconnect();
      attrs.disconnect();
      rule.remove();
    },
  };
}
