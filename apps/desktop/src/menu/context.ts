// The one owner of the right-click. One `contextmenu` listener hears every right-click in the window: outside a text field it
// never lets WebKit's own menu show, and it walks up from what was clicked to the nearest element a surface gave a menu
// with `provideMenu`, and asks it. The menu key and Shift+F10 are a command (`menu.open`, commands/menu.ts) that asks the
// same way from what has the focus. Every menu is drawn by the verb menu (selection/verb-menu.ts). The composition root
// makes one per app and hands it to the surfaces through their deps (`AppHandle.contextMenus`); nothing here is global.
//
// Nothing is dead: where no surface answers, the window's menu opens (frame/window-menu.ts, given by the composition
// root), and in a sheet or a dialog, the dialog's own (dialog-menu.ts).
import type { AppContext } from '../commands/registry.ts';
import { openVerbMenu, type MenuAnchor, type VerbMenuRow } from '../selection/verb-menu.ts';
import { dialogMenu } from './dialog-menu.ts';

/** What a surface is asked: what was right-clicked and where, or, from the keyboard, what has the focus and no point. */
export interface MenuAsk {
  readonly target: Element;
  /** The pointer, in the viewport; null when the keyboard asked. */
  readonly point: { readonly x: number; readonly y: number } | null;
}

/** What a surface opens: the rows of the verb menu and what they are for. */
export interface ContextMenu {
  /** What the menu acts on: its head, and what a screen reader announces ("Cell", "plan.md"). */
  readonly label: string;
  readonly rows: readonly VerbMenuRow[];
  /** Where it opens; by default at the pointer, or under what has the focus. */
  readonly at?: MenuAnchor;
  /** The context a row's command runs with; by default the app's, as it is when the menu opens. */
  readonly context?: AppContext;
  /** What the "All actions…" row (a row with no command and no `run`) opens: the Line. Without it, that row lists only the rows that wait. */
  readonly allActions?: () => void;
  /** Called when a row of it, or of a second menu it opened, has run and no menu is up. */
  readonly ran?: () => void;
}

/**
 * A surface's answer: a menu to open; null when the right-click is the surface's and nothing opens (it is still never
 * WebKit's); undefined when it is not the surface's, and the next surface out is asked.
 */
export type MenuProvider = (ask: MenuAsk) => ContextMenu | null | undefined;

export interface ContextMenus {
  /** `el` and what is inside it, short of a nearer surface, answer a right-click with `provider`. Returns the call that takes it back. */
  provideMenu(el: Element, provider: MenuProvider): () => void;
  /** Opens the menu of what has the focus (the row its `aria-activedescendant` names, if any), under it. Whether one opened. */
  openAtFocus(): boolean;
  /** The window's menu, for a surface whose own rows come first and the window's after (the rail's empty stretch, the foot). */
  windowMenu(): ContextMenu | null;
}

export interface ContextMenuDeps {
  readonly document: Document;
  /** The app's context, for a menu that brings none. */
  readonly context: () => AppContext;
  /** The app's lifetime: the listener goes with it. */
  readonly signal: AbortSignal;
  /** The window's menu: what opens where no surface answers. */
  readonly windowMenu?: () => ContextMenu | null;
}

/** A field, or text that can be typed in: its right-click is still WebKit's. */
function inField(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select') !== null);
}

/** Under `el`, at its left edge: where a menu opened from the keyboard goes when its surface names no place. */
function under(el: Element): MenuAnchor {
  const box = el.getBoundingClientRect();
  return { x: Math.round(box.left), y: Math.round(box.bottom), top: Math.round(box.top) };
}

export function createContextMenus(deps: ContextMenuDeps): ContextMenus {
  const doc = deps.document;
  // The surfaces, by the element each gave. A map of this instance, not of the module, and weak, so an element a surface
  // dropped without taking its menu back does not stay in memory; the walk up from a target asks it of each ancestor.
  const providers = new WeakMap<Element, MenuProvider>();

  /**
   * The first answer from `from` outward: a menu, or null (taken, nothing opens). Where no surface answers, the window's
   * menu; in a sheet or a dialog, the dialog's, never the window's behind it.
   */
  function ask(from: Element, point: MenuAsk['point']): ContextMenu | null | undefined {
    for (let el: Element | null = from; el !== null; el = el.parentElement) {
      const provider = providers.get(el);
      if (provider === undefined) continue;
      const answer = provider({ target: from, point });
      if (answer !== undefined) return answer;
    }
    const sheet = from.closest<HTMLElement>('dialog[open], [role="dialog"][aria-modal="true"]');
    if (sheet !== null) return dialogMenu(sheet);
    return deps.windowMenu?.() ?? undefined;
  }

  function open(menu: ContextMenu, at: MenuAnchor): boolean {
    return openVerbMenu(menu.at ?? at, menu.context ?? deps.context(), {
      registered: [],
      ...(menu.allActions ? { allActions: menu.allActions } : {}),
      ...(menu.ran ? { ran: menu.ran } : {}),
      rows: menu.rows,
      label: menu.label,
    });
  }

  doc.addEventListener(
    'contextmenu',
    (event) => {
      if (inField(event.target)) return;
      event.preventDefault();
      if (!(event.target instanceof Element)) return;
      const point = { x: event.clientX, y: event.clientY };
      const menu = ask(event.target, point);
      if (menu) open(menu, point);
    },
    { signal: deps.signal },
  );

  return {
    provideMenu(el, provider) {
      providers.set(el, provider);
      return () => {
        if (providers.get(el) === provider) providers.delete(el);
      };
    },
    openAtFocus() {
      const active = doc.activeElement ?? doc.documentElement;
      const id = active.getAttribute('aria-activedescendant');
      const row = id ? doc.getElementById(id) : null;
      const from = row !== null && active.contains(row) ? row : active;
      const menu = ask(from, null);
      return menu ? open(menu, under(from)) : false;
    },
    windowMenu: () => deps.windowMenu?.() ?? null,
  };
}
