// What Look asks of the window beyond the page it paints, as a kit is given it: the documents open in tabs (to try a look
// on), the reader's Column setting and own colours for a language (both config.toml's, so their writers are the app's),
// whether the drawer can stand beside the Side, a row's menu, and the keys handed on. Look's panels hold no app handle.
import type { ColumnPlace } from '@marxy/theme';
import type { AppHandle } from '../app-types.ts';
import { byLanguage } from '../frame/branches/look-by-language.ts';
import { writeColumn } from '../frame/branches/look-column.ts';
import type { MenuGroup } from '../selection/verb-menu.ts';
import { documentName } from '../document/untitled.ts';
import { appPageLabel, isAppPage, SIDE_STAND_IN } from '../document/page-address.ts';

/** A document open in a tab. */
export interface OpenTab {
  readonly path: string;
  readonly name: string;
  /** The focused pane shows it now. */
  readonly shown: boolean;
}

/** One row of a menu: its words, the key that does the same, and its act. */
export interface MenuVerb {
  readonly title: string;
  readonly key?: string;
  readonly group?: MenuGroup;
  run(): void;
}

export interface RowMenu {
  /** Opens the menu of the row with the focus, under it; false when it has none. */
  open(): boolean;
  /** Takes the menu back. */
  off(): void;
}

export interface KitLook {
  /** The tabs, in the row's order; the page that stands in for the Side is not among them. */
  tabs(): readonly OpenTab[];
  /** Puts the tab of `path` in the focused pane. */
  showTab(path: string): Promise<void>;
  /** Writes `column` in config.toml and moves the column (the default takes the key out). */
  setColumn(place: ColumnPlace): void;
  /** The reader's own colours for each language, as a section; `redraw` is called when one was written. */
  ownColours(redraw: () => void): HTMLElement;
  /** Whether a window this wide holds the drawer beside the page and the Side. */
  drawerBeside(): boolean;
  /** Whether the drawer shows the looks now. */
  inDrawer(): boolean;
  /** The looks leave the drawer, which goes back to its panel; the Side is not touched. */
  leaveDrawer(): void;
  /** The keys go back to the page. */
  toPage(): void;
  /** Rows inside `el` have a menu, for a right-click, the menu key and `open`; `at` names the row's, or null where none is. */
  rowMenu(el: Element, at: (target: Element) => { readonly label: string; readonly verbs: readonly MenuVerb[] } | null): RowMenu;
}

export const KIT_LOOK_KEYS = ['tabs', 'showTab', 'setColumn', 'ownColours', 'drawerBeside', 'inDrawer', 'leaveDrawer', 'toPage', 'rowMenu'] as const satisfies readonly (keyof KitLook)[];

export function lookOf(handle: AppHandle): KitLook {
  const left = () => handle.frame().left;
  return Object.freeze({
    tabs() {
      const now = handle.panes().focused.path();
      return handle
        .frame()
        .tabs.model.tabs.filter((t) => t.path !== SIDE_STAND_IN)
        .map((t) => ({ path: t.path, name: isAppPage(t.path) ? (appPageLabel(t.path) ?? t.path) : documentName(t.path), shown: t.path === now }));
    },
    async showTab(path: string) {
      const tabs = handle.frame().tabs;
      const tab = tabs.model.byPath(path);
      if (tab) await tabs.show(tab.id, { slot: handle.panes().focused.slot, alone: true });
    },
    setColumn: (place: ColumnPlace) => writeColumn(handle, place),
    ownColours: (redraw: () => void) => byLanguage(handle, redraw),
    drawerBeside: () => left().docksBeside(),
    inDrawer: () => left().extra() === 'look',
    leaveDrawer: () => left().dropExtra('look'),
    toPage() {
      left().toPage();
      // From the Side the drawer had no keys to give back: the page takes them from there too.
      handle.panes().focus(handle.panes().focused);
    },
    rowMenu(el: Element, at: (target: Element) => { readonly label: string; readonly verbs: readonly MenuVerb[] } | null) {
      const menus = handle.contextMenus();
      const off = menus.provideMenu(el, ({ target }) => {
        const menu = at(target);
        if (!menu) return undefined;
        return { label: menu.label, rows: menu.verbs.map((v) => ({ command: null, title: v.title, group: v.group ?? 'do', run: v.run, ...(v.key ? { chord: v.key } : {}) })) };
      });
      return { open: () => menus.openAtFocus(), off };
    },
  });
}
