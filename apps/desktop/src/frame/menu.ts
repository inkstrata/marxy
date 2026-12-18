// A menu of plain actions at an element, in the verb menu's chrome and keys.
import { appHandle } from '../commands/app-handle.ts';
import type { ContextMenu } from '../menu/context.ts';
import { buildAppContext } from '../selection/bind.ts';
import { openVerbMenu, type MenuAnchor, type MenuGroup, type VerbMenuRow } from '../selection/verb-menu.ts';

export interface MenuItem {
  readonly title: string;
  readonly run?: () => void | Promise<void>;
  readonly chord?: string;
  readonly detail?: string;
  /** Says something and does nothing. */
  readonly note?: boolean;
  /** Its group in the menu's one order; by default the first. */
  readonly group?: MenuGroup;
  /** It may wait behind "All actions…" when the menu is full. */
  readonly wait?: boolean;
}

export function anchorBelow(el: Element): MenuAnchor {
  const box = el.getBoundingClientRect();
  return { x: Math.round(box.left), y: Math.round(box.bottom + 4), top: Math.round(box.top) };
}

function rowsOf(items: readonly MenuItem[]): VerbMenuRow[] {
  return items.map((item, i) => ({
    command: null,
    title: item.title,
    chord: item.chord,
    detail: item.detail,
    note: item.note || item.run === undefined,
    key: `frame.menu.${i}`,
    run: item.run,
    ...(item.group === undefined ? {} : { group: item.group }),
    ...(item.wait === true ? { wait: true } : {}),
  }));
}

/** The same menu, for a surface to give the right-click's owner (menu/context.ts); at `at`, or where the owner puts it. */
export function menuOf(label: string, items: readonly MenuItem[], at?: MenuAnchor): ContextMenu {
  return { label, rows: rowsOf(items), ...(at === undefined ? {} : { at }) };
}

export function openMenu(at: MenuAnchor, label: string, items: readonly MenuItem[]): boolean {
  return openVerbMenu(at, buildAppContext(appHandle()), { registered: [], rows: rowsOf(items), label });
}
