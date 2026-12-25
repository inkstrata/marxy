// The Foot: one strip under a viewer's page, drawn by the pane for any kind that offers one (a database's tables and
// views, the folder's pictures). The kind says what the strip holds, which item is current and when it shows
// (`PaneViewer.foot`); this module places it after the pane's viewer mount, lifts the mount's bottom edge by the Foot's
// height (`data-marxy-foot` on the pane), and draws it one height and one look for every kind.
//
// A folder of thousands of pictures or a database of hundreds of tables is drawn a window at a time: each item's width
// is worked out once per list (a picture's is fixed, a word's measured on a canvas, never laid out), its left edge is a
// running sum, and only the items within the strip's view, plus the current one, are in the DOM. The panel's row window
// (`left/row-window.ts`) stacks rows of one height downwards; this one lays items of many widths sideways.
import { el } from '../frame/dom.ts';
import type { ContextMenus } from '../menu/context.ts';
import type { VerbMenuRow } from '../selection/verb-menu.ts';
import type { PaneViewer, StripItem, ViewerStrip, ViewMode } from '../viewers/types.ts';

/** A picture item's width: its tile and the room either side (frame.css's `.marxy-foot-tile`). */
const PICTURE_W = 76;
/** A word item's room either side of its words (frame.css's `.marxy-foot-item`). */
const WORD_PAD = 24;
/** Between a word and its count. */
const COUNT_GAP = 5;
/** A group's label: its margins, the first label's left one dropped. */
const LABEL_BEFORE = 10;
const LABEL_AFTER = 6;
/** The least room before the items set apart at the end. */
const GAP_MIN = 16;
/** The strip's padding at either end. */
const END_PAD = 12;
/** Drawn past each edge of the view, so a short scroll shows items already made. */
const OVER = 240;
/** The strip's items its menu lists, from the one under the pointer (or the current one) on. */
const MENU_ITEMS = 4;

interface Cell {
  readonly kind: 'label' | 'item' | 'gap';
  left: number;
  width: number;
  /** For an item, its place in the strip's items. */
  readonly index: number;
  readonly text: string;
}

export interface Foot {
  /** The viewer's strip in `mode` under its page, when it offers one; heard again whenever the viewer says it changed. */
  show(viewer: PaneViewer, mode: ViewMode): void;
  /** No Foot: the page goes, or shows a mode the viewer does not draw. */
  hide(): void;
  destroy(): void;
}

/**
 * The Foot for the pane whose viewer mount is `mount`: placed after it, inside the same pane. Its right-click (`menus`)
 * lists a few of its items, from the one under the pointer, then the window's menu.
 */
export function createFoot(mount: HTMLElement, menus?: ContextMenus | null): Foot {
  const life = new AbortController();
  const root = el('nav', 'marxy-foot');
  const track = el('div', 'marxy-foot-track');
  root.append(track);
  let strip: ViewerStrip | null = null;
  let items: readonly StripItem[] | null = null;
  let cells: Cell[] = [];
  let width = 0;
  /** The cell each item is drawn in. */
  let cellOf: Int32Array = new Int32Array(0);
  /** Each item's place in the list, by its id. */
  let placeOf = new Map<string, number>();
  /** The gap before the items set apart, or -1. */
  let gapAt = -1;
  const drawn = new Map<number, HTMLElement>();
  let current: string | null = null;
  let off: (() => void) | null = null;
  let focusFrame = 0;
  let canvas: CanvasRenderingContext2D | null = null;
  const resize = new ResizeObserver(() => {
    if (!strip) return;
    spread();
    paint();
  });

  const pane = (): HTMLElement | null => mount.parentElement;

  function attach(): void {
    if (root.parentElement) return;
    mount.after(root);
    pane()?.setAttribute('data-marxy-foot', '');
    resize.observe(root);
  }

  function detach(): void {
    cancelAnimationFrame(focusFrame);
    if (!root.parentElement) return;
    resize.disconnect();
    pane()?.removeAttribute('data-marxy-foot');
    root.remove();
  }

  /** What a font draws `text` as, wide: read on a canvas, so no element is laid out per item. */
  function fontOf(probe: HTMLElement): { font: string; spacing: number } {
    const cs = getComputedStyle(probe);
    return { font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, spacing: Number.parseFloat(cs.letterSpacing) || 0 };
  }

  /** Each item's cell and width, once per list: the window needs every left edge, and the DOM needs none of them. */
  function layout(list: readonly StripItem[]): void {
    // One probe of each kind of text, read once: the words, the counts and the labels are drawn in three fonts.
    const probe = el('span', 'marxy-foot-probe');
    const name = el('span', 'marxy-foot-name', 'x');
    const count = el('small', 'marxy-foot-count', '0');
    const label = el('span', 'marxy-foot-label', 'X');
    probe.append(name, count, label);
    root.append(probe);
    const fonts = { name: fontOf(name), count: fontOf(count), label: fontOf(label) };
    probe.remove();
    canvas ??= document.createElement('canvas').getContext('2d');
    const measure = (text: string, f: { font: string; spacing: number }): number => {
      if (!canvas) return text.length * 8;
      canvas.font = f.font;
      return canvas.measureText(text).width + f.spacing * text.length;
    };
    const out: Cell[] = [];
    const at = new Int32Array(list.length);
    const places = new Map<string, number>();
    let x = END_PAD;
    let group: string | undefined;
    let apart = false;
    gapAt = -1;
    // scale: once per list the kind offers, never per scroll or key; arithmetic and a canvas measure per item
    for (let i = 0; i < list.length; i++) {
      const item = list[i]!;
      if (item.apart && !apart) {
        apart = true;
        gapAt = out.length;
        out.push({ kind: 'gap', left: x, width: GAP_MIN, index: -1, text: '' });
        x += GAP_MIN;
      }
      if (item.group !== undefined && item.group !== group) {
        group = item.group;
        const before = out.length === 0 ? 0 : LABEL_BEFORE;
        const w = Math.ceil(before + measure(item.group.toUpperCase(), fonts.label) + LABEL_AFTER);
        out.push({ kind: 'label', left: x, width: w, index: -1, text: item.group });
        x += w;
      }
      const w = item.picture !== undefined || item.badge !== undefined
        ? PICTURE_W
        : Math.ceil(WORD_PAD + measure(item.text, fonts.name) + (item.count ? COUNT_GAP + measure(item.count, fonts.count) : 0));
      at[i] = out.length;
      places.set(item.id, i);
      out.push({ kind: 'item', left: x, width: w, index: i, text: item.text });
      x += w;
    }
    cells = out;
    cellOf = at;
    placeOf = places;
    width = x + END_PAD;
    for (const node of drawn.values()) node.remove();
    drawn.clear();
  }

  /** The gap before the items set apart takes what room the strip has to spare, so they sit at its end. */
  function spread(): void {
    const gap = gapAt;
    if (gap < 0) {
      track.style.width = `${width}px`;
      return;
    }
    const room = root.clientWidth;
    const fixed = width - cells[gap]!.width;
    const w = Math.max(GAP_MIN, room - fixed);
    const by = w - cells[gap]!.width;
    if (by !== 0) {
      cells[gap]!.width = w;
      // scale: the items after the gap, which are the few set apart at the end
      for (let i = gap + 1; i < cells.length; i++) cells[i]!.left += by;
      width += by;
      for (const [i, node] of drawn) node.style.left = `${cells[i]!.left}px`;
    }
    track.style.width = `${width}px`;
  }

  function make(i: number): HTMLElement {
    const cell = cells[i]!;
    if (cell.kind !== 'item') {
      const node = el('span', cell.kind === 'gap' ? 'marxy-foot-gap' : 'marxy-foot-label', cell.kind === 'gap' ? undefined : cell.text);
      node.style.left = `${cell.left}px`;
      node.style.width = `${cell.width}px`;
      return node;
    }
    const item = items![cell.index]!;
    const on = item.id === current;
    const tabs = strip!.keys === 'tabs';
    const b = el('button', 'marxy-foot-item');
    b.type = 'button';
    b.setAttribute('role', tabs ? 'tab' : 'option');
    b.setAttribute('aria-selected', String(on));
    b.setAttribute('aria-posinset', String(cell.index + 1));
    b.setAttribute('aria-setsize', String(items!.length));
    b.setAttribute('data-marxy-foot-item', item.id);
    if (tabs) b.tabIndex = on ? 0 : -1;
    b.style.left = `${cell.left}px`;
    b.style.width = `${cell.width}px`;
    if (item.picture !== undefined || item.badge !== undefined) {
      b.title = item.text;
      const tile = el('span', 'marxy-foot-tile');
      const badge = (): void => tile.replaceChildren(el('span', 'marxy-foot-badge', item.badge ?? '?'));
      const url = item.picture?.() ?? null;
      if (url !== null) {
        const img = el('img');
        img.alt = '';
        img.decoding = 'async';
        img.draggable = false;
        img.addEventListener('error', badge, { once: true });
        img.src = url;
        tile.append(img);
      } else badge();
      b.append(tile);
    } else {
      b.append(el('span', 'marxy-foot-name', item.text));
      if (item.count) b.append(el('small', 'marxy-foot-count', item.count));
    }
    return b;
  }

  /** The first cell whose right edge is past `x`. */
  function firstPast(x: number): number {
    let lo = 0;
    let hi = cells.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cells[mid]!.left + cells[mid]!.width <= x) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /** Draws the cells in the strip's view, and the current item's wherever it is, so Tab always finds the tab list. */
  function paint(): void {
    if (!strip || !items) return;
    const from = root.scrollLeft - OVER;
    const to = root.scrollLeft + root.clientWidth + OVER;
    const want = new Set<number>();
    // scale: the cells within the view and a margin either side, bounded by the strip's width on screen
    for (let i = firstPast(from); i < cells.length && cells[i]!.left < to; i++) want.add(i);
    const now = current === null ? undefined : placeOf.get(current);
    if (now !== undefined) want.add(cellOf[now]!);
    for (const [i, node] of drawn) {
      if (want.has(i)) continue;
      node.remove();
      drawn.delete(i);
    }
    // New cells go in list order, before the next one already drawn, so the DOM order is the list's order.
    // scale: the cells within the view and a margin either side, bounded by the strip's width on screen
    const order = [...want].sort((a, b) => b - a);
    let after: HTMLElement | null = null;
    for (const i of order) {
      let node = drawn.get(i);
      if (!node) {
        node = make(i);
        drawn.set(i, node);
        track.insertBefore(node, after);
      }
      after = node;
    }
  }

  /** The current item brought into the strip's view, as the image strip always did when a picture opened. */
  function bring(): void {
    if (!items || current === null) return;
    const now = placeOf.get(current);
    if (now === undefined) return;
    const cell = cells[cellOf[now]!]!;
    const view = root.clientWidth;
    if (cell.left - END_PAD < root.scrollLeft) root.scrollLeft = Math.max(0, cell.left - END_PAD);
    else if (cell.left + cell.width + END_PAD > root.scrollLeft + view) root.scrollLeft = cell.left + cell.width + END_PAD - view;
  }

  function apply(next: ViewerStrip | null): void {
    if (!next) {
      strip = null;
      items = null;
      current = null;
      detach();
      return;
    }
    const was = strip;
    strip = next;
    root.setAttribute('role', next.keys === 'tabs' ? 'tablist' : 'listbox');
    root.setAttribute('aria-label', next.label);
    root.setAttribute('aria-orientation', 'horizontal');
    attach();
    const relaid = items !== next.items || was?.keys !== next.keys;
    if (relaid) {
      items = next.items;
      current = next.current;
      layout(next.items);
      spread();
      bring();
    } else if (current !== next.current) {
      const before = current;
      current = next.current;
      // Only the two items whose mark changes are drawn again.
      for (const [i, node] of drawn) {
        const id = node.getAttribute('data-marxy-foot-item');
        if (id !== before && id !== current) continue;
        // Drawn again where it stands, and the keyboard stays on the item it was on.
        const held = node === document.activeElement || node.contains(document.activeElement);
        const fresh = make(i);
        node.replaceWith(fresh);
        drawn.set(i, fresh);
        if (held) fresh.focus();
      }
      bring();
    }
    paint();
  }

  root.addEventListener(
    'click',
    (e) => {
      const b = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-marxy-foot-item]') : null;
      const id = b?.getAttribute('data-marxy-foot-item');
      if (strip && id != null) {
        b?.focus();
        strip.pick(id);
      }
    },
    { signal: life.signal },
  );
  root.addEventListener('scroll', () => paint(), { passive: true, signal: life.signal });
  // The strip has no scrollbar of its own to take its height: the wheel scrolls it sideways when it does not fit.
  root.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || root.scrollWidth <= root.clientWidth) return;
      e.preventDefault();
      root.scrollLeft += e.deltaY;
    },
    { passive: false, signal: life.signal },
  );
  // A tab list: ← and → pick along it, Home and End its ends, and the pick keeps the keyboard on the strip. A list of
  // pictures leaves its keys to the page (the image page's ← and → go round the folder).
  root.addEventListener(
    'keydown',
    (e) => {
      if (!strip || !items || strip.keys !== 'tabs') return;
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
      const target = e.target instanceof Element ? e.target.closest('[data-marxy-foot-item]') : null;
      if (!target) return;
      const at = placeOf.get(target.getAttribute('data-marxy-foot-item') ?? '');
      if (at === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      const last = items.length - 1;
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? last : Math.max(0, Math.min(last, at + (e.key === 'ArrowRight' ? 1 : -1)));
      const id = items[next]?.id;
      if (id === undefined) return;
      strip.pick(id);
      cancelAnimationFrame(focusFrame);
      focusFrame = requestAnimationFrame(() => root.querySelector<HTMLElement>('[data-marxy-foot-item][aria-selected="true"]')?.focus());
    },
    { signal: life.signal },
  );

  function hide(): void {
    off?.();
    off = null;
    apply(null);
  }

  const offMenu = menus?.provideMenu(root, ({ target }) => {
    if (!strip || !items) return undefined;
    const shown = strip;
    const under = target.closest('[data-marxy-foot-item]')?.getAttribute('data-marxy-foot-item') ?? current;
    const from = (under === null ? undefined : placeOf.get(under)) ?? 0;
    const own: VerbMenuRow[] = items.slice(from, from + MENU_ITEMS).map((item, i) => ({
      command: null,
      title: item.text,
      key: `foot.item.${from + i}`,
      group: 'parts',
      ...(item.id === current ? { detail: 'shown' } : item.count ? { detail: item.count } : {}),
      run: () => shown.pick(item.id),
    }));
    // The window's rows after the strip's own: past the menu's twelve, they are the ones that wait.
    const win = menus.windowMenu();
    const rows = [...own, ...(win?.rows ?? []).map((r) => ((r.group ?? 'do') === 'do' ? r : { ...r, wait: true }))];
    return { label: shown.label, rows, ...(win?.allActions ? { allActions: win.allActions } : {}) };
  });

  return {
    show(viewer, mode) {
      off?.();
      off = null;
      const feed = viewer.foot;
      if (!feed) {
        apply(null);
        return;
      }
      off = feed.heard(() => apply(feed.strip(mode)));
      apply(feed.strip(mode));
    },
    hide,
    destroy() {
      hide();
      offMenu?.();
      life.abort();
      resize.disconnect();
    },
  };
}
