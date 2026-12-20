// The grid's listeners: keys, clicks, scroll and size, and its menu, given to the right-click's owner. The observer and the
// call that takes the menu back are returned for the factory's teardown; the element listeners go with their elements when
// the lens's root is removed.
import type { ContextMenus } from '../../menu/context.ts';
import { isMac } from '../../platform.ts';
import type { Actions } from './actions.ts';
import { scale, viewLength, type Core } from './model.ts';
import { composing } from '../../keys/event.ts';

export function installEvents(m: Core, actions: Actions, menus: ContextMenus | null): { readonly resize: ResizeObserver; readonly offMenu: () => void } {
  const { fn, root, scroller, tbody, table } = m;
  const mac = isMac();
  const isMod = (e: KeyboardEvent | MouseEvent): boolean => (mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey);

  root.addEventListener('keydown', (event) => {
    if (composing(event)) return;
    if (event.target instanceof Element && event.target.closest('button') && (event.key === 'Enter' || event.key === ' ')) return;
    const page = Math.max(1, Math.floor((scroller.clientHeight - 60) / (m.rowH || 24)));
    const selected = m.selected;
    const at = selected ?? { pos: Math.floor((scroller.scrollTop * scale(m)) / (m.rowH || 24)), col: 0 };
    const select = fn.select;
    let handled = true;
    if (event.key === 'Escape' && !event.altKey && !isMod(event)) void m.lens.close();
    else if (event.key === 'ArrowDown' && !isMod(event)) select(selected ? at.pos + 1 : at.pos, at.col);
    else if (event.key === 'ArrowUp' && !isMod(event)) select(at.pos - 1, at.col);
    else if (event.key === 'ArrowRight' && !isMod(event)) select(at.pos, selected ? at.col + 1 : at.col);
    else if (event.key === 'ArrowLeft' && !isMod(event)) select(at.pos, at.col - 1);
    else if (event.key === 'PageDown') select(at.pos + page, at.col);
    else if (event.key === 'PageUp') select(at.pos - page, at.col);
    else if (event.key === 'Home') select(isMod(event) ? 0 : at.pos, 0);
    else if (event.key === 'End') select(isMod(event) ? viewLength(m) - 1 : at.pos, m.columns - 1);
    else if ((event.key === 'c' || event.key === 'C') && isMod(event) && !event.altKey) {
      const native = document.getSelection();
      // A drag across the grid is `derived-text`: the webview copies it as displayed.
      if (!event.shiftKey && native && !native.isCollapsed && root.contains(native.anchorNode)) {
        event.stopPropagation();
        return;
      }
      if (event.shiftKey) actions.openCopyAs();
      else if (selected) void actions.copyValue();
      else handled = false;
    } else if (event.key === 'Enter' && selected) {
      actions.openCellMenu();
    } else handled = false;
    if (!handled) return;
    event.preventDefault();
    event.stopPropagation();
  });

  const cellAt = (target: EventTarget | null): { pos: number; col: number } | null => {
    const td = target instanceof Element ? target.closest<HTMLElement>('tbody td[data-col]') : null;
    const tr = td?.closest<HTMLElement>('tr[data-record]');
    if (!td || !tr) return null;
    const pos = Number(tr.getAttribute('aria-rowindex')) - 2;
    return { pos, col: Number(td.dataset.col) };
  };

  tbody.addEventListener('click', (event) => {
    const at = cellAt(event.target);
    const native = document.getSelection();
    if (!at || (native && !native.isCollapsed)) return;
    fn.select(at.pos, at.col, false);
    table.focus({ preventScroll: true });
  });
  // A right-click on a cell selects it and opens its menu there; anywhere else in the lens it is not the lens's. From the
  // keyboard, the selected cell's menu, or nothing.
  const offMenu = menus?.provideMenu(root, ({ target, point }) => {
    if (point === null) return actions.cellMenu();
    const at = tbody.contains(target) ? cellAt(target) : null;
    if (!at) return undefined;
    fn.select(at.pos, at.col, false);
    return actions.cellMenu(point);
  }) ?? (() => {});
  scroller.addEventListener('scroll', fn.scheduleDraw, { passive: true });
  const resize = new ResizeObserver(() => {
    if (scroller.clientWidth !== m.fittedTo && m.columns > 0) fn.fitWidths();
    // The scale depends on the height: keep the row that was on top. scrollTop is whole pixels, each worth k of the
    // table's, so the old virtual top divided by the new scale may round into the row before or after.
    const k = scale(m);
    if (m.drawnK > 0 && k !== m.drawnK) {
      const h = m.rowH || 24;
      const row = Math.floor((m.drawnTop * m.drawnK) / h);
      const near = Math.round((m.drawnTop * m.drawnK) / k);
      scroller.scrollTop = Math.floor((near * k) / h) === row ? near : Math.ceil((row * h) / k);
    }
    fn.scheduleDraw();
  });
  resize.observe(scroller);
  return { resize, offMenu };
}
