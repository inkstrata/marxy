// A kit's panel in the Side, as a kit is given it: drawn in the Side's column, in front of whatever is there, and gone
// when the kit lets go, with the Side as it was. The Side is the window's second column. With no document beside, the
// panel makes the column (a page of no content stands in it, `SIDE_PAGE`) and closes it again; with a document beside,
// the panel is a layer over that pane and the document is never touched: its tab, its store and any unsaved edits stay
// where they are, nothing asks to save or discard them, and it is shown again when the panel leaves. Whoever else
// borrows the Side (the glance) takes it through the owner (`side.ts`), which has the panel give it back first.
// The column's width is the panel's own, 300 to 560 px, the edge dragged as the divider is, and kept for the next time.
// Esc inside the panel gives the Side back; so does the window narrowing below two columns (`pane/narrow.ts` asks
// through `marxy:side-give`), and a document opened into the Side by the reader.
import type { AppHandle } from '../app-types.ts';
import { appPageLabel, isAppPage } from '../document/page-address.ts';
import { el } from '../frame/dom.ts';
import { intend } from '../frame/intent.ts';
import { notify } from '../notices/index.ts';
import { clampToMain, SIDE_WIDTH } from '../pane/divider.ts';
import type { AppPanes } from '../pane/index.ts';
import { basename } from '@marxy/core/src/index-model/paths.ts';
import type { KitContext } from './context.ts';
import { SIDE_PAGE, sideOwnerOf } from './side.ts';
import { composing } from '../keys/event.ts';

/** What a kit's side panel is: its name, and how it draws itself into the column it is given. */
export interface SidePanelDef {
  /** The panel's name: its head, and the layer's accessible name. */
  readonly title: string;
  /**
   * Draws the panel into `column`, an empty element it owns, with the kit context; gives back what lets go of what it
   * listened to. `column` is removed when the panel leaves, so nothing else needs undoing.
   */
  mount(column: HTMLElement, kit: KitContext): void | (() => void) | Promise<void | (() => void)>;
}

export interface KitSidePanel {
  /**
   * Draws `panel` (a kit's `KitDef.side`) in the Side, keeping the focus in it. Asked while another kit's panel is up, the
   * Side stays and the panel changes. False when the window has no room for a second column (the reader is told).
   */
  show(id: string, panel: SidePanelDef): Promise<boolean>;
  /** Gives the Side back as it was, and the focus to the pane that was in front. Nothing when no panel is up. */
  close(): Promise<void>;
  /** The keys go to the panel that is up; nothing when none is. */
  focus(): void;
  /** Whether a panel is up now. */
  isOpen(): boolean;
  /** The kit whose panel is up, or null. */
  id(): string | null;
}

export const KIT_SIDE_KEYS = ['show', 'close', 'focus', 'isOpen', 'id'] as const satisfies readonly (keyof KitSidePanel)[];


type Pane = AppPanes['panes'][number];

interface Up {
  id: string;
  readonly home: Pane;
  readonly side: Pane;
  /** The panel's column made the Side: closing the panel closes the pane too. */
  readonly made: boolean;
  /** The split's ratio before the panel set the Side's width. */
  readonly ratio: number;
  readonly layer: HTMLElement;
  readonly body: HTMLElement;
  readonly stop: AbortController;
  /** The children of the Side pane the panel made unreachable (inert), to be made reachable again. */
  readonly covered: Set<HTMLElement>;
  /** Marks what the pane adds later inert too. */
  readonly watch: MutationObserver;
  letGo: (() => void) | null;
  title: string;
}

/** The width the reader last dragged the Side to while a panel was in it, for the next panel to start from. */
const kept = new WeakMap<object, number>();

export function sidePanelOf(handle: AppHandle, kit: () => KitContext): KitSidePanel {
  const owner = sideOwnerOf(handle);
  let up: Up | null = null;
  /** The Side's page is being opened: its `open` is the panel's own, not the reader's. */
  let opening = false;
  let queue: Promise<unknown> = Promise.resolve();
  const after = <T>(work: () => Promise<T>): Promise<T> => {
    const run = queue.then(work);
    queue = run.catch(() => undefined);
    return run;
  };

  const sideWidth = (side: Pane, main: HTMLElement, ratio: number): number => {
    const width = main.getBoundingClientRect().width;
    return side.slot === 0 ? ratio * width : (1 - ratio) * width;
  };
  const clampWidth = (px: number): number => Math.min(SIDE_WIDTH.max, Math.max(SIDE_WIDTH.min, px));

  async function leave(): Promise<void> {
    const u = up;
    if (!u) return;
    up = null;
    const panes = handle.panes();
    const main = u.side.host.parentElement;
    if (main && panes.panes.includes(u.side)) kept.set(handle, clampWidth(sideWidth(u.side, main, panes.ratio)));
    u.stop.abort();
    try {
      u.letGo?.();
    } catch (e) {
      console.warn('marxy: a side panel threw as it left', e);
    }
    u.layer.remove();
    u.watch.disconnect();
    for (const child of u.covered) child.removeAttribute('inert');
    const closing = u.made && panes.panes.includes(u.side) && u.side.path() === SIDE_PAGE;
    if (closing) await panes.close(u.side);
    if (u.made) {
      // The stand-in page's tab leaves the row once no pane shows it.
      const tabs = handle.frame().tabs;
      const gone = tabs.model.byPath(SIDE_PAGE);
      if (gone && !panes.panes.some((p) => p.path() === SIDE_PAGE)) {
        tabs.model.remove(gone.id);
        tabs.render();
      }
    }
    if (closing || !u.made) panes.setRatio(u.ratio);
    owner.free(u.id);
    if (panes.panes.includes(u.home)) panes.focus(u.home);
  }

  const holder = (id: string) => ({ id, give: () => after(leave) });

  async function mountInto(u: Up, panel: SidePanelDef): Promise<boolean> {
    u.title = panel.title;
    u.layer.setAttribute('aria-label', panel.title);
    u.layer.querySelector('.marxy-sidepanel-title')!.textContent = panel.title;
    u.body.replaceChildren();
    try {
      u.letGo = (await panel.mount(u.body, kit())) ?? null;
      return true;
    } catch (e) {
      notify({ kind: 'error', text: `${panel.title} could not be drawn · ${e instanceof Error ? e.message : String(e)}` });
      return false;
    }
  }

  return Object.freeze({
    show: (id: string, panel: SidePanelDef) => after(async () => {
      if (up) {
        // Another kit's panel asks while one is up (or the same one again): the Side stays, the panel changes.
        const u = up;
        try {
          u.letGo?.();
        } catch (e) {
          console.warn('marxy: a side panel threw as it changed', e);
        }
        u.letGo = null;
        owner.rename(u.id, id);
        u.id = id;
        u.layer.setAttribute('data-marxy-side-panel', id);
        const shown = await mountInto(u, panel);
        if (!shown) await leave();
        else u.layer.focus({ preventScroll: true });
        return shown;
      }
      await owner.take(holder(id));
      const panes = handle.panes();
      const home = panes.focused;
      let side = panes.panes.find((p) => p !== home);
      const under = side?.path() ?? null;
      let made = false;
      if (!side) {
        opening = true;
        const slot = home.slot === 0 ? 1 : 0;
        const opened = await panes.openIn(slot, SIDE_PAGE, {
          onCommitted: () => {
            const pane = panes.panes[slot];
            if (pane) intend(pane.host, SIDE_PAGE, 'glance');
          },
        }).finally(() => { opening = false; });
        if (!opened) {
          owner.free(id);
          notify({ kind: 'info', fades: true, text: `There is no room beside this page for ${panel.title} · make the window wider` });
          return false;
        }
        side = opened;
        made = true;
      }
      const host = side.host;
      const main = host.parentElement;
      const ratio = panes.ratio;
      // Everything the pane held is covered and made unreachable by the keyboard; none of it is changed.
      const layer = el('section', 'marxy-sidepanel');
      const covered = new Set<HTMLElement>();
      const cover = (): void => {
        for (const c of host.children) {
          if (c instanceof HTMLElement && c !== layer && !covered.has(c)) {
            covered.add(c);
            c.setAttribute('inert', '');
          }
        }
      };
      cover();
      // What the covered pane draws later (a reload, a mode drawn for the first time) is out of the keyboard's reach too.
      const watch = new MutationObserver(cover);
      watch.observe(host, { childList: true });
      layer.setAttribute('data-marxy-side-panel', id);
      layer.tabIndex = -1;
      const head = el('header', 'marxy-sidepanel-head');
      const title = el('h2', 'marxy-sidepanel-title', panel.title);
      const leaveButton = el('button', 'marxy-btn', 'Give back the Side');
      leaveButton.type = 'button';
      head.append(title, leaveButton);
      if (!made && under !== null && !isAppPage(under)) {
        head.append(el('p', 'marxy-sidepanel-under', `In front of ${basename(under)}, which comes back when ${panel.title} leaves the Side`));
      } else if (!made && under !== null) {
        head.append(el('p', 'marxy-sidepanel-under', `In front of ${appPageLabel(under) ?? 'the page beside'}, which comes back when ${panel.title} leaves the Side`));
      }
      const body = el('div', 'marxy-sidepanel-body');
      layer.append(head, body);
      const stop = new AbortController();
      const u: Up = { id, home, side, made, ratio, layer, body, stop, covered, watch, letGo: null, title: panel.title };
      layer.setAttribute('role', 'region');
      leaveButton.addEventListener('click', () => void after(leave), { signal: stop.signal });
      layer.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || e.defaultPrevented || composing(e)) return;
        e.preventDefault();
        e.stopPropagation();
        void after(leave);
      }, { signal: stop.signal });
      // The window narrowing below two columns asks the Side back before it gives a pane up (`pane/narrow.ts`); it asks while
      // the width is being observed, so the layout changes in a task of its own, not inside the observer's turn.
      host.addEventListener('marxy:side-give', (e) => {
        (e as CustomEvent<{ wait: Promise<void>[] }>).detail.wait.push(new Promise<void>((r) => setTimeout(r, 0)).then(() => after(leave)));
      }, { signal: stop.signal });
      host.append(layer);
      up = u;
      // With the panel in place, for the clamp to hold the Side to a panel's width and not to a column of text's.
      if (main) {
        const px = clampWidth(kept.get(handle) ?? SIDE_WIDTH.start);
        const width = main.getBoundingClientRect().width;
        if (width > 0) panes.setRatio(clampToMain(main, side.slot === 0 ? px / width : 1 - px / width));
      }
      const shown = await mountInto(u, panel);
      if (!shown) {
        await leave();
        return false;
      }
      layer.focus({ preventScroll: true });
      // What the reader does to the panes while a panel is up ends it: a pane closed, or a document opened into the Side.
      const off = panes.onChange((e) => {
        if (up !== u) return void off();
        const gone = !panes.panes.includes(u.side) || !panes.panes.includes(u.home);
        if (gone || (e.kind === 'open' && e.pane === u.side && !opening)) void after(leave);
      });
      stop.signal.addEventListener('abort', off, { once: true });
      return true;
    }),
    close: () => after(leave),
    focus: () => up?.layer.focus({ preventScroll: true }),
    isOpen: () => up !== null,
    id: () => up?.id ?? null,
  });
}
