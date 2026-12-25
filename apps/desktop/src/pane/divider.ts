// The hairline between two panes: one 1 px line, no handle, no label and no layout
// width. It exists exactly while two panes do (`PaneSet.onSplit`). Dragging it, the arrow keys on it and
// the palette's split commands all go through `PaneSet.setRatio`, clamped so neither column drops below
// the 45-character floor (`clampRatio`). Double-click and "Even split" make the
// panes even; Home does the same (there is no End). Arrow keys and Home are the whole keyboard.
// How it looks is `.marxy-divider` in the theme's base.css and three `--marxy-*` tokens. Its right-click (or the menu key
// on it) opens Panes: even them, widen or narrow the focused pane by a step, close the other pane.

import { DEFAULT_RATIO, clampRatio, minColumnWidth, type SplitMetrics } from '@marxy/core/src/layout/index.ts';
import type { ContextMenu, ContextMenus } from '../menu/context.ts';
import type { VerbMenuRow } from '../selection/verb-menu.ts';
import type { PaneContent, PaneSet } from './pane-set.ts';

/** How far one arrow key or one palette step moves the divider, as a share of the window. */
export const RATIO_STEP = 0.05;

/** The typography the clamp is measured in, read from the page: the theme's average character, body size and gutter. */
export function splitMetrics(main: HTMLElement): SplitMetrics {
  const root = getComputedStyle(document.documentElement);
  const article = main.querySelector<HTMLElement>('.marxy-pane .marxy-article');
  const gutter = article ? parseFloat(getComputedStyle(article).paddingLeft) : NaN;
  return {
    avgChar: parseFloat(root.getPropertyValue('--marxy-avg-char')),
    bodyPx: parseFloat(root.getPropertyValue('--marxy-size-body')),
    gutterPx: Number.isFinite(gutter) ? gutter : 0,
  };
}

/** The Side's width while a kit's panel is in it: where it starts, and how far its edge may be dragged. */
export const SIDE_WIDTH = { start: 340, min: 300, max: 560 } as const;

/**
 * `ratio` held to the floor for `main`'s width now. A column a kit's panel stands in (kits/context-side.ts) is no column of
 * text: it is held to a panel's own width, and only the other keeps the floor.
 */
export function clampToMain(main: HTMLElement, ratio: number): number {
  const side = main.querySelector('.marxy-pane > [data-marxy-side-panel]')?.parentElement;
  const width = main.getBoundingClientRect().width;
  if (side && width > 0) {
    const first = side.getAttribute('data-marxy-pane') === '0';
    const px = Math.min(SIDE_WIDTH.max, width - minColumnWidth(splitMetrics(main)), Math.max(SIDE_WIDTH.min, (first ? ratio : 1 - ratio) * width));
    return first ? px / width : 1 - px / width;
  }
  return clampRatio(ratio, main.getBoundingClientRect().width, splitMetrics(main));
}

export function createDivider<C extends PaneContent>(panes: PaneSet<C>, main: HTMLElement, menus?: ContextMenus | null): { el: HTMLElement; destroy(): void } {
  const el = document.createElement('div');
  el.className = 'marxy-divider';
  el.setAttribute('role', 'separator');
  el.setAttribute('aria-orientation', 'vertical');
  el.setAttribute('aria-label', 'Resize panes');
  el.tabIndex = 0;

  const place = (): void => {
    // The left pane's share of the window, 0 to 100. The floor is not advertised: it depends on each
    // column's own gutter, so it is not one stable number. `aria-valuenow` is clamped into the range anyway.
    el.setAttribute('aria-valuemin', '0');
    el.setAttribute('aria-valuemax', '100');
    el.style.left = `${panes.ratio * 100}%`;
    el.setAttribute('aria-valuenow', String(Math.min(100, Math.max(0, Math.round(panes.ratio * 100)))));
  };
  const set = (ratio: number): void => panes.setRatio(clampToMain(main, ratio));

  let dragging: number | null = null;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = e.pointerId;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (dragging !== e.pointerId) return;
    const rect = main.getBoundingClientRect();
    set((e.clientX - rect.left) / rect.width);
  });
  const release = (e: PointerEvent): void => {
    if (dragging !== e.pointerId) return;
    dragging = null;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('dblclick', () => set(DEFAULT_RATIO));
  el.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // Home evens the panes rather than going to the smallest column (the APG splitter's Home). The floor
    // depends on the column's own gutter (24 px or 16 px with its width), so a fixed minimum is not stable:
    // pressed twice it would move again. Evening is a fixed point, and matches double-click.
    const next = e.key === 'ArrowLeft' ? panes.ratio - RATIO_STEP : e.key === 'ArrowRight' ? panes.ratio + RATIO_STEP : e.key === 'Home' ? DEFAULT_RATIO : null;
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation();
    set(next);
  });

  /** Panes: each a step the divider's own keys and double-click take, left out where it would not move it. */
  function panesMenu(): ContextMenu {
    const rows: VerbMenuRow[] = [];
    const item = (title: string, key: string, run: () => void, group: VerbMenuRow['group'] = 'do'): void => {
      rows.push({ command: null, title, key, group, run });
    };
    const moves = (ratio: number): boolean => Math.abs(clampToMain(main, ratio) - panes.ratio) > 0.001;
    if (moves(DEFAULT_RATIO)) item('Even them', 'panes.even', () => set(DEFAULT_RATIO));
    // The focused pane is "this": the left one grows as the divider goes right, the right one as it goes left.
    const grow = panes.focused.slot === 0 ? RATIO_STEP : -RATIO_STEP;
    if (moves(panes.ratio + grow)) item('Widen this', 'panes.widen', () => set(panes.ratio + grow));
    if (moves(panes.ratio - grow)) item('Narrow this', 'panes.narrow', () => set(panes.ratio - grow));
    // A kit's panel in the Side is given back by its own button: closed as a pane, it could take the document's place.
    const giveBack = main.querySelector<HTMLButtonElement>('.marxy-pane > [data-marxy-side-panel] .marxy-sidepanel-head button');
    const other = panes.panes.find((p) => p !== panes.focused);
    if (giveBack) item(giveBack.textContent ?? '', 'panes.give-back', () => giveBack.click(), 'view');
    else if (other) item('Close the other pane', 'panes.close-other', () => void panes.close(other), 'view');
    return { label: 'Panes', rows };
  }
  const offMenu = menus?.provideMenu(el, () => panesMenu());

  // In DOM order between the panes, so Tab reaches it at the boundary it sits on (WCAG 2.4.3).
  main.insertBefore(el, panes.panes[1]?.host ?? null);
  place();
  const onResize = (): void => place();
  window.addEventListener('resize', onResize);
  const off = panes.onChange((e) => {
    if (e.kind === 'ratio') place();
  });
  return {
    el,
    destroy() {
      off();
      offMenu?.();
      window.removeEventListener('resize', onResize);
      el.remove();
    },
  };
}
