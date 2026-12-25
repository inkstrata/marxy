// The left section: a rail of the kits' buttons (kits/registry.ts: eight panels in four groups, Look and Settings at its
// foot), and a drawer that shows one panel in one frame (head, top, body, and a foot that is the verb bar of the row under the
// panel cursor). The panel cursor has the page's keys; panels add no key listeners of their own. Contract:
// The frame (frame/frame.ts) places the rail and drawer; this draws them.
import { LEFT_PANELS, type CardId } from '@marxy/core/src/layout/frame-storage.ts';
import type { AppHandle } from '../app-types.ts';
import { commandChordText } from '../frame/branch-info.ts';
import { icon, railIcon } from '../frame/icons.ts';
import { anchorBelow, menuOf, type MenuItem } from '../frame/menu.ts';
import type { FrameStore } from '../frame/state.ts';
import type { Frame } from '../frame/types.ts';
import { notify } from '../notices/index.ts';
import { lineFor, reasonOf } from '../kits/applies.ts';
import { focusAt } from './focus-at.ts';
import { onRail, railGroups } from '../kits/rail.ts';
import type { KitContext } from '../kits/context.ts';
import { kitName, kitOf, railKits } from '../kits/registry.ts';
import type { KitDef } from '../kits/types.ts';
import type { ContextMenu } from '../menu/context.ts';
import { buildAppContext } from '../selection/bind.ts';
import { openVerbMenu } from '../selection/verb-menu.ts';
import { CARD_PANEL, addPanelCommands } from './registry.ts';
import type { ExtraId, Left, PanelContext, PanelDef, PanelId, RailBadge, RowEvent, RowOptions, Verb } from './types.ts';
import { describeBody, describeLit, describeRow, nameControls } from './aria.ts';
import { empty, enterOf, h, key as keyCap, onRowPress, rowOptions, scrollWithin } from './ui.ts';
import { hostExtra, type HostedBranch } from './host-branch.ts';
import { sectionClaims, type Claim } from './page-claim.ts';
import { panelContext } from './panel-context.ts';
import { windowOf } from './row-window.ts';
import { railButtonMenu } from './rail-menu.ts';
import { verbRows } from './verb-place.ts';
import { composing, mayAct } from '../keys/event.ts';
import { carryHold } from '../keys/held.ts';
import { keyOwner } from '../keys/owner.ts';

export interface LeftHost {
  readonly handle: AppHandle;
  /** The kit context the composition root built: spread into each panel's context, the one a page is given too. */
  readonly kit: KitContext;
  readonly frame: Frame;
  readonly store: FrameStore;
  /** The drawer was asked for: in a narrow window it comes over the page. */
  visit(): void;
  /** The visit is over (Escape, a press on the page). */
  leave(): void;
  /** Whether the drawer shows now, docked or over the page. */
  drawerShown(): boolean;
  /** Whether a window this wide holds the drawer, open, beside two columns: the page and a kit's panel in the Side. */
  docksBeside(): boolean;
}

export interface LeftView extends Left {
  readonly rail: HTMLElement;
  readonly drawer: HTMLElement;
  /** The focused pane's document or focus changed: the panel draws again on the next frame. */
  soon(): void;
  /** The frame laid the window out again: the rail's marks and the drawer follow. */
  sync(): void;
  /** `b`, `Mod+B`: open, the rail alone, hidden, open. */
  cycle(): void;
  /** `Tab` from the page: the keys go to the panel (opening it if it is not shown). */
  focusPanel(): void;
  /**
   * Look, Settings, Clip or Kits in the drawer, or back to the panel when it already shows. A kit with a panel in the Side
   * too (Look) is shown in both and closed as one; with another panel in the drawer and its Side up, it takes the drawer back.
   */
  toggleExtra(id: ExtraId, focus?: boolean): void;
  /** The branch shown and given the keys, never closed. */
  openExtra(id: ExtraId): void;
  /** Branch `id` leaves the drawer, which goes back to its panel; nothing when it is not the one shown. */
  dropExtra(id: ExtraId): void;
  docksBeside(): boolean;
  extra(): ExtraId | null;
  /** The keys go back to the page; a drawer over the page goes. */
  toPage(): void;
  /** The panel that holds `card`'s content, shown (the head's guess mark, the crumbs' Facts). */
  showCard(card: CardId): void;
  destroy(): void;
  /** A panel's state once it has been drawn, else undefined: what another panel reads of it (Export, Places' ticks). */
  stateOf(id: PanelId): unknown;
}

const isPanel = (id: string): id is PanelId => (LEFT_PANELS as readonly string[]).includes(id);
const visible = (el: Element): boolean => el.getClientRects().length > 0;
const depthOf = (el: HTMLElement): number => (el.classList.contains('marxy-l-gh') ? -1 : Number(el.style.getPropertyValue('--marxy-l-depth') || '0'));
/** A tip shows after this long at rest on a rail button; once one has shown, the next shows at once until the pointer has been off the rail this long. */
const TIP_REST = 400;
const TIP_COOL = 600;
const caps = (bind: string): string => (bind.length === 1 ? bind : bind.replace(/^Alt\+/, 'Alt ').replace('ArrowUp', '↑').replace('ArrowDown', '↓'));

export function mountLeft(rail: HTMLElement, drawer: HTMLElement, host: LeftHost): LeftView {
  const { handle, store } = host;
  const { kit } = host;
  const defs = new Map<PanelId, PanelDef<any>>();
  const loading = new Map<PanelId, Promise<PanelDef<any> | null>>();
  const states = new Map<PanelId, unknown>();
  const contexts = new Map<PanelId, PanelContext<any>>();
  /** The cursor's row key in each panel, kept while the window lives. */
  const cursorOf = new Map<PanelId, string>();
  /**
   * A row a panel asked the cursor onto (`ctx.cursorTo`, the Line's Tab): put there once drawn, with the page following only
   * while its claim on the page stands (page-claim.ts). What the reader has asked for since is theirs, and the page is left to it.
   */
  const aimed = new Map<PanelId, { readonly key: string; readonly stands: Claim }>();
  let extra: { readonly id: ExtraId; readonly hosted: HostedBranch } | null = null;
  let gone = false;
  const listening = new AbortController();
  const claims = sectionClaims(handle, drawer, listening.signal);

  drawer.tabIndex = -1;
  const headEl = h('div', 'marxy-l-head');
  const topEl = h('div', 'marxy-l-top');
  const bodyEl = h('div', 'marxy-l-body');
  // Focusable by script only: with rows it holds the keys, so aria-activedescendant sits on a tree or listbox.
  bodyEl.tabIndex = -1;
  const footEl = h('div', 'marxy-l-foot');
  drawer.replaceChildren(headEl, topEl, bodyEl, footEl);

  const shownId = (): PanelId => store.state.leftPanel;

  // ---- the rail --------------------------------------------------------------------------------------------------
  const railButtons = new Map<string, HTMLButtonElement>();
  // One tip on <body>, not one per button: the rail is sticky with a z-index (a stacking context), so a tip inside it
  // went under the pane's head, the tab row and a drawer laid over the page, whatever its own z-index.
  const tip = h('span', 'marxy-l-tip');
  tip.hidden = true;
  tip.setAttribute('aria-hidden', 'true');
  document.body.append(tip);
  // Sweeping down the rail must not flicker a tip at every button: the first waits, the rest follow while it is warm.
  let warm = false;
  let restTimer = 0;
  let coolTimer = 0;
  const hideTip = (): void => {
    clearTimeout(restTimer);
    tip.hidden = true;
  };
  const showTip = (b: HTMLElement, m: KitDef): void => {
    clearTimeout(restTimer);
    tip.replaceChildren(h('span', 'marxy-l-tip-1', h('b', '', m.name), ' ', h('small', '', commandChordText(host.handle.keymap(), m.command))), ' ', h('span', 'marxy-l-tip-2', reasonOf(m, focusAt(handle)) ?? m.line ?? ''));
    const r = b.getBoundingClientRect();
    tip.style.left = `${Math.round(r.right + 6)}px`;
    tip.style.top = `${Math.round(r.top + r.height / 2)}px`;
    tip.hidden = false;
    warm = true;
  };
  const onRailEnter = (): void => clearTimeout(coolTimer);
  const onRailLeave = (): void => {
    clearTimeout(coolTimer);
    coolTimer = window.setTimeout(() => (warm = false), TIP_COOL);
  };
  rail.addEventListener('scroll', hideTip, { passive: true });
  rail.addEventListener('pointerenter', onRailEnter);
  rail.addEventListener('pointerleave', onRailLeave);
  /** Kits beside the rail, where it is arranged; left as it is when it already shows. */
  const arrangeRail = (): void => {
    if (extra?.id !== 'kits' || !host.drawerShown()) view.toggleExtra('kits', true);
  };
  // A right-click on a rail button, or the menu key on one, opens the button's menu; anywhere else on the rail (its empty
  // stretch) a right-click offers to arrange it, in Kits beside it.
  const offRailMenu = host.handle.contextMenus().provideMenu(rail, ({ target, point }) => {
    const b = target.closest<HTMLElement>('.marxy-l-rb');
    const kit = b?.dataset.marxyLeft !== undefined ? kitOf(b.dataset.marxyLeft as Parameters<typeof kitOf>[0]) : undefined;
    if (kit === undefined && point === null) return undefined;
    hideTip();
    if (kit !== undefined) return railButtonMenu(kit, { handle, open: openKit, arrange: arrangeRail });
    // The empty stretch: arranging the rail first, then the window's menu.
    const own = menuOf('Rail', [{ title: 'Arrange the rail…', run: arrangeRail }]);
    const win = host.handle.contextMenus().windowMenu();
    return win ? { ...win, label: own.label, rows: [...own.rows, ...win.rows] } : own;
  });
  const railButton = (m: KitDef, glyph: NonNullable<KitDef['rail']>['glyph'], run: () => void): HTMLButtonElement => {
    const b = h('button', 'marxy-l-rb');
    b.type = 'button';
    b.dataset.marxyLeft = m.id;
    b.setAttribute('aria-label', m.name);
    b.setAttribute('aria-pressed', 'false');
    b.append(railIcon(glyph));
    b.addEventListener('pointerenter', () => {
      clearTimeout(restTimer);
      if (warm) showTip(b, m);
      else restTimer = window.setTimeout(() => showTip(b, m), TIP_REST);
    });
    b.addEventListener('pointerleave', hideTip);
    b.addEventListener('focus', () => {
      if (b.matches(':focus-visible')) showTip(b, m);
    });
    b.addEventListener('blur', hideTip);
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => {
      hideTip();
      run();
    });
    railButtons.set(m.id, b);
    return b;
  };
  /** A kit that cannot act on the focused tab keeps its button, marked; its tip says why (kits/applies.ts). */
  function refusals(): void {
    const focus = focusAt(handle);
    for (const [id, b] of railButtons) {
      const why = reasonOf(kitOf(id as Parameters<typeof kitOf>[0]), focus);
      b.classList.toggle('marxy-l-rb-off', why !== null);
      // The reason is read with the button's name: a hidden node it points at, not an attribute a browser may not announce.
      b.querySelector('.marxy-l-why')?.remove(); // scale: one query inside one rail button, for each rail entry
      if (why === null) b.removeAttribute('aria-describedby');
      else {
        const note = h('span', 'marxy-l-why', why);
        note.id = `marxy-l-why-${id}`;
        b.append(note);
        b.setAttribute('aria-describedby', note.id);
      }
    }
  }
  const badgeKeys = new Map<PanelId, string>();
  /** The rail's marks for state the reader made: each panel read so far is asked, cheaply. */
  function badges(): void {
    if (gone) return;
    for (const id of LEFT_PANELS) {
      const b = railButtons.get(id);
      const def = defs.get(id);
      if (!b) continue;
      const mark: RailBadge | null = def?.badge ? safe(() => def.badge?.(contextOf(def)) ?? null, null) : null;
      const key = mark ? `${mark.tone ?? 'faint'}|${mark.text ?? ''}|${mark.say}` : '';
      if ((badgeKeys.get(id) ?? '') === key) continue;
      badgeKeys.set(id, key);
      // scale: one query inside one rail button, for each rail entry
      b.querySelector('.marxy-l-badge')?.remove();
      if (!mark) {
        b.setAttribute('aria-label', kitName(id));
        continue;
      }
      const dot = !mark.text;
      b.append(h('span', `marxy-l-badge marxy-l-${mark.tone ?? 'faint'}${dot ? ' marxy-l-dot' : ''}`, dot ? '' : mark.text));
      b.setAttribute('aria-label', `${kitName(id)}, ${mark.say}`);
    }
  }
  /** A rail button's press: a panel shows (or, shown, shuts to the rail), a branch toggles in the drawer. */
  const pressOf = (m: KitDef): (() => void) => {
    if (m.branch) return () => view.toggleExtra(m.id as ExtraId, true);
    const id = m.id as PanelId;
    return () => {
      if (shownId() === id && extra === null && host.drawerShown()) {
        if (drawer.contains(document.activeElement)) toPage();
        store.update({ leftMode: 'rail' });
      } else view.show(id, undefined, false);
    };
  };
  /** A kit shown as its button's press shows it, never shut: the button's menu's Open. */
  const openKit = (m: KitDef): void => {
    if (m.branch) view.openExtra(m.id as ExtraId);
    else if (m.panel) view.show(m.id as PanelId);
  };
  /** The rail from its order (config.toml's `rail`, or the table's own), Look and Settings at its foot; again when the order changes. */
  function drawRail(): void {
    hideTip();
    railButtons.clear();
    badgeKeys.clear();
    rail.replaceChildren();
    for (const { kit, gap } of railGroups()) {
      if (gap) rail.append(h('span', 'marxy-l-rule'));
      if (kit.rail) rail.append(railButton(kit, kit.rail.glyph, pressOf(kit)));
    }
    rail.append(h('span', 'marxy-rail-grow'));
    for (const m of railKits('foot')) if (m.rail) rail.append(railButton(m, m.rail.glyph, pressOf(m)));
    refusals();
    // A kit whose badge is why one looks at it is read now, so its badge is there before it is first shown.
    for (const { kit } of railGroups()) if (kit.badgeFirst && kit.panel) void ensure(kit.id as PanelId);
  }
  drawRail();
  const offRail = onRail(() => {
    if (gone) return;
    drawRail();
    view.sync();
  });

  // ---- panels ----------------------------------------------------------------------------------------------------
  function contextOf(def: PanelDef<any>): PanelContext<any> {
    const known = contexts.get(def.id);
    if (known) return known;
    if (!states.has(def.id)) states.set(def.id, def.init ? def.init() : {});
    // A kit's panel is typed to take KitPanelContext and is handed exactly that; the frame's calls keep one shape.
    const ctx = panelContext(def, handle, kit, {
      st: states.get(def.id),
      redraw: () => {
        // Not shown, its badge may still have changed (a note added from the page): the rail reads it again.
        if (shownId() === def.id) draw();
        else badges();
      },
      light: () => {
        if (shownId() === def.id) light();
      },
      cursorTo(key) {
        cursorOf.set(def.id, key);
        aimed.set(def.id, { key, stands: claims.page() });
      },
    }) as PanelContext<any>;
    contexts.set(def.id, ctx);
    return ctx;
  }

  function ensure(id: PanelId): Promise<PanelDef<any> | null> {
    const have = defs.get(id);
    if (have) return Promise.resolve(have);
    let wait = loading.get(id);
    if (!wait) {
      wait = kitOf(id).panel!().then(
        (m) => {
          view.register(m.default);
          addPanelCommands(safe(() => m.default.commands?.() ?? [], []));
          badges();
          return m.default;
        },
        (error: unknown) => {
          loading.delete(id);
          console.warn(`marxy: the ${id} panel could not be loaded`, error);
          notify({ kind: 'error', text: `${kitName(id)} could not be loaded · show it again to try once more.` });
          return null;
        },
      );
      loading.set(id, wait);
    }
    return wait;
  }

  const rows = (): HTMLElement[] => [...bodyEl.querySelectorAll<HTMLElement>('.marxy-l-prow')].filter(visible);
  /**
   * The rows the cursor walks, by place: a list drawn a window at a time (row-window.ts) is walked by its keys, each row
   * drawn and brought into view as the cursor reaches it; any other list is walked by the rows drawn.
   */
  function rowWalk(): { readonly n: number; at(i: number): HTMLElement | null; index(row: HTMLElement | null): number; depth(i: number): number } {
    const win = windowOf(bodyEl);
    if (win) return { n: win.keys.length, at: (i) => win.bring(i), index: (r) => (r ? win.indexOf(r.dataset.marxyLeftRow ?? '') : -1), depth: (i) => win.depthAt(i) };
    const rs = rows();
    return { n: rs.length, at: (i) => rs[i] ?? null, index: (r) => (r ? rs.indexOf(r) : -1), depth: (i) => (rs[i] ? depthOf(rs[i]) : 0) };
  }
  const curRow = (): HTMLElement | null => bodyEl.querySelector<HTMLElement>('.marxy-l-prow.marxy-l-cur');
  const keysHere = (): boolean => drawer.contains(document.activeElement);
  const keysEl = (): HTMLElement => (bodyEl.hasAttribute('role') ? bodyEl : drawer);
  function focusKeys(): void {
    keysEl().focus({ preventScroll: true });
  }
  /**
   * The keys to the section as the reader asks for them, before what they asked for is loaded: pressed meanwhile, a key is
   * not the page's, and Escape gives them back. `take`, once it is loaded, says whether the keys are still its to place.
   * They are not when it could not be loaded, or the reader has asked for something else: then keys that sit in the section
   * still, or were put back in it as the Line closed, go to the page. In a panel shown since, and once the reader has used
   * what the section shows, they are the reader's and stay. Asked again meanwhile, the newer one places them.
   */
  function askKeys(): { readonly stands: Claim; take(loaded: boolean): boolean } {
    const lent = claims.lent();
    focusKeys();
    const stands = claims.page();
    return {
      stands,
      take(loaded) {
        if (loaded && stands()) return true;
        if (!gone && lent() && drawer.contains(document.activeElement)) handle.panes().focus(handle.panes().focused);
        return false;
      },
    };
  }
  /** Points the focused element at the cursor row; the drawer holds the keys itself where there are no rows. */
  function point(row: HTMLElement | null): void {
    const holder = keysEl();
    for (const el of [drawer, bodyEl]) if (el !== holder || !row?.id) el.removeAttribute('aria-activedescendant');
    if (row?.id) holder.setAttribute('aria-activedescendant', row.id);
    if (holder !== drawer && document.activeElement === drawer) holder.focus({ preventScroll: true });
  }

  function verbsOf(row: HTMLElement): Verb[] {
    const o = rowOptions(row);
    if (!o) return [];
    const vs = (o.verbs?.() ?? []).filter((v): v is Verb => v !== null);
    if (o.run && !vs.some((v) => v[0] === 'o')) vs.unshift(['o', o.go ?? 'open', (e) => o.run?.(e as RowEvent | undefined)]);
    return vs;
  }

  function nameOf(row: HTMLElement): string {
    return rowOptions(row)?.what ?? (row.querySelector('.marxy-l-nm, b, .marxy-l-tx') ?? row).textContent?.trim() ?? '';
  }

  function drawFoot(): void {
    // A branch's foot is its own, and stays through the focus moving about in it.
    if (extra) return;
    footEl.replaceChildren();
    const row = curRow();
    if (!row || !keysHere()) {
      footEl.append(h('span', 'marxy-l-what marxy-l-rest', defs.get(shownId())?.rest ?? 'Tab comes here. J K move, Enter lists the verbs.'));
      return;
    }
    const vs = verbsOf(row);
    const what = nameOf(row);
    const w = h('span', 'marxy-l-what', what);
    w.title = what;
    footEl.append(w);
    for (const [bind, label, run] of vs.slice(0, 4)) footEl.append(verbButton(bind, label, (e) => run(e)));
    if (vs.length > 4 && !rowOptions(row)?.enter) footEl.append(verbButton('Enter', 'all', () => verbMenu(row)));
  }

  /** A verb in the foot: its key cap and word, pressed as the key is (on the row under the cursor), keeping the keys here. */
  function verbButton(bind: string, label: string, run: (e: MouseEvent) => void): HTMLButtonElement {
    const b = h('button', 'marxy-l-vb', keyCap(caps(bind)), ` ${label}`);
    b.type = 'button';
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', (e) => {
      if (curRow()) run(e);
    });
    return b;
  }

  /**
   * A row's menu: its own where it gives one (a file's: the file menu), else its verbs in groups (verb-place.ts), its name
   * at the head; a row that only folds, its fold. The one
   * menu of a row, whether Enter, the foot's "all", a right-click or the menu key asks for it.
   */
  function rowMenu(row: HTMLElement): ContextMenu | null {
    const o = rowOptions(row);
    const own = o?.menu ? safe(() => o.menu?.() ?? null, null) : null;
    if (own) return { label: own.label, rows: own.rows };
    const vs = verbsOf(row);
    if (vs.length > 0) return { label: nameOf(row), rows: verbRows(vs, ([, , run]) => run()) };
    if (!o?.toggle) return null;
    return menuOf(nameOf(row), [{ title: o.open ? 'Fold' : 'Unfold', run: () => o.toggle?.({}) }]);
  }

  function verbMenu(row: HTMLElement): void {
    const menu = rowMenu(row);
    if (menu) openVerbMenu(anchorBelow(row), buildAppContext(handle), { registered: [], rows: menu.rows, label: menu.label });
  }

  /**
   * The head's menu: the panel's own (its ⋯ button's), then the left section's: the rail alone, hidden, and the rail
   * arranged. A branch (Settings, Clip, Kits) has only the section's.
   */
  function headMenu(): ContextMenu {
    const def = extra ? undefined : defs.get(shownId());
    const own = def?.menu ? safe(() => def.menu?.(contextOf(def)) ?? null, null) : null;
    const leave = (mode: 'rail' | 'hidden') => (): void => {
      if (drawer.contains(document.activeElement)) toPage();
      store.update({ leftMode: mode, folded: false });
    };
    const items: MenuItem[] = [
      ...(own?.items ?? []),
      // Mod+B from an open drawer is the rail alone (then hidden, then open again).
      { title: 'The rail alone', group: 'view', chord: handle.keymap().shown('view.toggle-drawer'), run: leave('rail') },
      { title: 'Hide the left section', group: 'view', run: leave('hidden') },
      { title: 'Arrange the rail…', group: 'view', run: arrangeRail },
    ];
    return menuOf(kitName(extra?.id ?? shownId()), items);
  }

  /** With `alone`, the page does not follow. */
  function setCur(row: HTMLElement | null, alone = false): void {
    for (const r of bodyEl.querySelectorAll('.marxy-l-cur')) r.classList.remove('marxy-l-cur');
    windowOf(bodyEl)?.mark('marxy-l-cur', row?.dataset.marxyLeftRow ?? null, true);
    const id = shownId();
    aimed.delete(id);
    if (!row) {
      cursorOf.delete(id);
      point(null);
      drawFoot();
      return;
    }
    row.classList.add('marxy-l-cur');
    describeRow(row, row.getAttribute('role') === 'treeitem');
    point(row);
    if (row.dataset.marxyLeftRow !== undefined) cursorOf.set(id, row.dataset.marxyLeftRow);
    scrollWithin(row);
    drawFoot();
    if (!alone) rowOptions(row)?.at?.(claims.keys());
  }
  onRowPress((row) => {
    if (bodyEl.contains(row)) setCur(row, true);
  });

  function move(by: number): void {
    const w = rowWalk();
    if (w.n === 0) return;
    const at = w.index(curRow());
    const next = at < 0 ? (by > 0 ? 0 : w.n - 1) : Math.max(0, Math.min(w.n - 1, at + by));
    setCur(w.at(next));
  }

  /**
   * Shift J and Shift K from the cursor's row: to the next row with a tick of its own, or false where there is none. The
   * rows that share the tick just made (a file's hits, `tickOf`) are stepped over, and one of another file's stands for its file.
   */
  function moveTick(by: 1 | -1): boolean {
    const w = rowWalk();
    const tickOf = (row: HTMLElement | null): string | undefined => (row ? rowOptions(row)?.tickOf ?? row.dataset.marxyLeftRow : undefined);
    const row = curRow();
    const mine = tickOf(row);
    let i = w.index(row) + by;
    while (mine !== undefined && i >= 0 && i < w.n && tickOf(w.at(i)) === mine) i += by;
    if (i < 0 || i >= w.n) return false;
    const next = tickOf(w.at(i));
    while (i > 0 && w.at(i)?.dataset.marxyLeftRow !== next) i--;
    setCur(w.at(i));
    return true;
  }

  // A draw makes the panel's controls again. One between a press and its release takes the pressed button away under
  // the pointer, and its click is lost (a search's result landing as Aa or word is pressed): such a draw waits for the click.
  let pressed = false;
  let owed = false;
  const release = (): void => {
    if (!pressed) return;
    pressed = false;
    if (owed) {
      owed = false;
      draw();
    }
  };
  drawer.addEventListener('pointerdown', (e) => {
    if (e.button === 0) pressed = true;
  }, { signal: listening.signal });
  // On the window, bubbling: after the control's own click handler. A release with no click (dragged off) frees it a task later.
  window.addEventListener('click', release, { signal: listening.signal });
  window.addEventListener('pointerup', () => setTimeout(release, 0), { capture: true, signal: listening.signal });
  window.addEventListener('pointercancel', release, { capture: true, signal: listening.signal });
  window.addEventListener('blur', release, { signal: listening.signal });

  let drawing = false;
  function draw(): void {
    if (gone || drawing) return;
    if (pressed) {
      owed = true;
      return;
    }
    if (extra) return drawExtra();
    drawer.dataset.marxyLeft = shownId();
    delete drawer.dataset.marxyBranch;
    if (!host.drawerShown()) return;
    const id = shownId();
    const def = defs.get(id);
    if (!def) {
      headEl.replaceChildren(h('b', '', kitName(id)));
      topEl.replaceChildren();
      bodyEl.replaceChildren();
      describeBody(bodyEl, kitName(id));
      if (document.activeElement === bodyEl) drawer.focus({ preventScroll: true });
      point(null);
      drawFoot();
      void ensure(id).then((d) => {
        if (d && shownId() === id) draw();
      });
      return;
    }
    drawing = true;
    try {
      const ctx = contextOf(def);
      const act = document.activeElement;
      const inside = act instanceof HTMLElement && drawer.contains(act);
      const field = inside && act instanceof HTMLInputElement ? act.dataset.marxyLeftField : undefined;
      const caret = field !== undefined && act instanceof HTMLInputElement ? [act.selectionStart, act.selectionEnd] : null;
      // A kit that cannot act on this tab draws one line saying so, with no controls.
      const said = lineFor(kitOf(id), focusAt(handle));
      const same = bodyEl.dataset.marxyLeft === id;
      const scroll = bodyEl.scrollTop;
      headEl.replaceChildren(h('b', '', kitName(def.id)), h('span', 'marxy-l-subject', safe(() => def.subject(ctx), '')));
      for (const b of said !== null ? [] : safe(() => def.buttons?.(ctx) ?? [], []).slice(0, 2)) {
        const button = h('button', 'marxy-l-hb', b.icon ? icon(b.icon) : b.label);
        button.type = 'button';
        button.title = b.title;
        button.setAttribute('aria-label', b.title);
        if (b.pressed !== undefined) button.setAttribute('aria-pressed', String(b.pressed));
        button.addEventListener('click', (e) => b.run(e));
        headEl.append(button);
      }
      topEl.replaceChildren();
      bodyEl.replaceChildren();
      bodyEl.dataset.marxyLeft = id;
      try {
        if (said !== null) bodyEl.append(empty(said));
        else def.render(ctx, bodyEl, topEl);
      } catch (error) {
        bodyEl.append(h('div', 'marxy-l-empty', 'This panel could not be drawn.'));
        console.warn(`marxy: the ${id} panel could not be drawn`, error);
      }
      const win = windowOf(bodyEl);
      describeBody(bodyEl, kitName(def.id), win?.nests);
      // Rows coming or going moves the keys between the drawer and its list.
      if (document.activeElement === drawer || document.activeElement === bodyEl) focusKeys();
      nameControls(topEl);
      nameControls(bodyEl);
      bodyEl.scrollTop = same ? scroll : 0;
      win?.fill();
      const k = cursorOf.get(id);
      let back: HTMLElement | null | undefined;
      if (k !== undefined && win) {
        // The cursor's row is kept drawn by its mark, wherever the list is scrolled.
        const i = win.indexOf(k);
        if (i >= 0) win.mark('marxy-l-cur', k, true);
        back = i >= 0 ? win.drawn(i) : undefined;
      } else back = k === undefined ? undefined : rows().find((r) => r.dataset.marxyLeftRow === k);
      if (back) back.classList.add('marxy-l-cur');
      const aim = aimed.get(id);
      if (back && aim && aim.key === k) setCur(back, !aim.stands());
      point(curRow());
      if (field !== undefined) {
        const input = topEl.querySelector<HTMLInputElement>(`input[data-marxy-left-field="${CSS.escape(field)}"]`) ?? bodyEl.querySelector<HTMLInputElement>(`input[data-marxy-left-field="${CSS.escape(field)}"]`);
        if (input) {
          input.focus({ preventScroll: true });
          if (caret) input.setSelectionRange(caret[0], caret[1]);
        } else focusKeys();
      } else if (inside) {
        // A hosted control kept across the draw keeps focus; anything else hands it to the drawer.
        if (act.isConnected) act.focus({ preventScroll: true });
        else focusKeys();
      }
    } finally {
      drawing = false;
    }
    drawFoot();
    badges();
  }

  function drawExtra(): void {
    if (!extra) return;
    drawer.dataset.marxyBranch = extra.id;
    delete drawer.dataset.marxyLeft;
    delete bodyEl.dataset.marxyLeft;
    bodyEl.removeAttribute('role');
    bodyEl.removeAttribute('aria-label');
    if (document.activeElement === bodyEl) drawer.focus({ preventScroll: true });
    point(null);
    const subject = extra.hosted.subject() ?? (extra.id === 'settings' ? 'config.toml' : (handle.panes().focused.path()?.split(/[\\/]/).pop() ?? ''));
    headEl.replaceChildren(h('b', '', kitName(extra.id)), h('span', 'marxy-l-subject', subject));
    topEl.replaceChildren();
    if (extra.hosted.el.parentElement !== bodyEl) bodyEl.replaceChildren(extra.hosted.el);
    footEl.replaceChildren(extra.hosted.foot);
  }

  function light(): void {
    if (extra || !host.drawerShown()) return;
    const def = defs.get(shownId());
    if (def?.light) {
      const was = [...bodyEl.querySelectorAll<HTMLElement>('.marxy-l-prow.marxy-l-at')];
      safe(() => def.light?.(contextOf(def), bodyEl), undefined);
      describeLit(bodyEl, kitName(def.id), was, windowOf(bodyEl)?.nests);
    }
  }

  function closeExtra(): void {
    if (!extra) return;
    extra.hosted.dispose();
    extra = null;
    footEl.replaceChildren();
    bodyEl.replaceChildren();
  }

  /** The branch in the drawer, which is shown first: a layout run while it is still shut would take the branch away again. */
  function showExtra(id: ExtraId, focus: boolean): void {
    closeExtra();
    if (store.state.leftMode !== 'open' || store.state.folded) store.update({ leftMode: 'open', folded: false });
    host.visit();
    extra = { id, hosted: hostExtra(id, handle, host.frame, kit, () => extra?.id === id && drawExtra()) };
    view.sync();
    drawExtra();
    if (focus) focusExtra(extra.hosted);
  }

  /** The keys to a branch's first control, once the branch is there. */
  function focusExtra(hosted: HostedBranch): void {
    const keys = askKeys();
    hosted.focusSoon(keys.stands);
    void hosted.ready.then((loaded) => keys.take(loaded));
  }

  function hideExtra(): void {
    const had = drawer.contains(document.activeElement);
    closeExtra();
    draw();
    if (had) toPage();
    view.sync();
  }

  /** A kit whose branch stands with a panel in the Side is up: its branch shows, or its Side holds all of it. */
  const bothUp = (m: KitDef): boolean => {
    const shown = extra?.id === m.id && host.drawerShown();
    return shown || (kit.side.id() === m.id && !host.docksBeside());
  };
  let opening = false;
  /** Both of a kit's places: the Side first, as the drawer docks beside it or not by what is left; where the Side has no room, the drawer alone. */
  async function openBoth(m: KitDef, focus: boolean): Promise<void> {
    if (opening) return;
    opening = true;
    try {
      const id = m.id as ExtraId;
      if (store.state.folded) store.update({ folded: false });
      if (kit.side.id() !== id && kit.glance.room()) await kit.side.show(id, (await m.side!()).default);
      const up = kit.side.id() === id;
      if (gone) return;
      if (!up || host.docksBeside()) showExtra(id, focus);
      else {
        view.sync();
        if (focus) kit.side.focus();
      }
    } catch (error) {
      console.warn(`marxy: ${m.id} could not be shown`, error);
      notify({ kind: 'error', text: `${m.name} could not be loaded · show it again to try once more.` });
    } finally {
      opening = false;
    }
  }

  /** Focus to the panel's field (a hosted branch draws its own a moment later), else to its rows. */
  function focusFirst(id: PanelId, field: boolean, tries = 12): void {
    if (gone || shownId() !== id || extra) return;
    if (field) {
      const input = topEl.querySelector<HTMLInputElement>('input') ?? bodyEl.querySelector<HTMLInputElement>('input');
      if (input) {
        input.focus({ preventScroll: true });
        input.select();
        return;
      }
      if (tries > 0 && bodyEl.querySelector('.marxy-l-host')) {
        focusKeys();
        requestAnimationFrame(() => focusFirst(id, field, tries - 1));
        return;
      }
    }
    focusKeys();
    // A row aimed at and not drawn yet (results worked out after the list draws) keeps its claim on the cursor.
    if (!curRow() && !aimed.has(id)) setCur(rowWalk().at(0), true);
    else drawFoot();
  }

  function toPage(): void {
    claims.end();
    const had = drawer.contains(document.activeElement);
    host.leave();
    if (had || document.activeElement === document.body) handle.panes().focus(handle.panes().focused);
    drawFoot();
  }

  // ---- keys ------------------------------------------------------------------------------------------------------
  const keyOf = (e: KeyboardEvent): string => {
    const k = e.key === ' ' ? 'Space' : e.key;
    if (e.altKey) return `Alt+${e.shiftKey ? 'Shift+' : ''}${k}`;
    return e.shiftKey && k.length > 1 ? `Shift+${k}` : k;
  };

  /**
   * What a key that acts once does on `row`, or null when it is no key of the panel's (PageDown, a Space on a row with
   * nothing to tick). A letter is always the panel's: one with no verb does nothing, and never reaches the page.
   */
  function actOf(k: string, row: HTMLElement | null, o: RowOptions | undefined, e: KeyboardEvent): (() => void) | null {
    if (k === 'Escape' && extra) return () => extra && view.toggleExtra(extra.id);
    if (k === 'Escape' || k === 'Tab') return toPage;
    if (k === '/')
      return () => {
        const input = topEl.querySelector<HTMLInputElement>('input');
        input?.focus();
        input?.select();
      };
    const unheard = k.length > 1 ? null : (): void => {};
    if (!row || !o) return unheard;
    if (k === 'Space' && o.tick) return () => o.tick?.(e);
    if (k === 'Enter')
      return () => {
        if (o.enter) return o.enter(e);
        const vs = verbsOf(row);
        if (vs.length > 1) verbMenu(row);
        else if (vs[0]) vs[0][2](e);
        else o.toggle?.({});
      };
    if (k === 'O' && o.run) return () => o.run?.({ ctrlKey: true, beside: true });
    const verb = verbsOf(row).find((x) => x[0] === k);
    return verb ? () => verb[2](e) : unheard;
  }

  function onKey(e: KeyboardEvent): void {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || composing(e)) return;
    if (e.altKey && !/^Arrow/.test(e.key)) return;
    if (keyOwner() !== 'page') return;
    const stop = (): void => {
      e.preventDefault();
      e.stopPropagation();
    };
    // A held key does a thing once: its repeats are swallowed here, and wherever the focus goes until it is released (the
    // page, a file a row opened, a field a verb opened). What only moves goes on.
    const first = mayAct(e, { modifiers: true });
    const once = (act: () => void): void => {
      if (first) {
        carryHold(e);
        act();
      }
      stop();
    };
    const t = e.target;
    if (t instanceof HTMLInputElement && t.dataset.marxyLeftField !== undefined) {
      const enter = enterOf(t);
      const down = (): void => {
        focusKeys();
        if (!curRow()) move(1);
        else drawFoot();
      };
      if (e.key === 'Escape')
        once(() => {
          if (t.value) {
            t.value = '';
            t.dispatchEvent(new Event('input', { bubbles: true }));
          } else focusKeys();
        });
      else if (e.key === 'Enter') once(enter ? () => enter(e) : down);
      else if (e.key === 'ArrowDown') {
        down();
        stop();
      }
      return;
    }
    if (t !== drawer && t !== bodyEl) {
      // A control of a hosted page (a branch, a card): its own keys, but Escape gives the keys back. A field keeps it
      // while it has words to clear (Settings' "Find a setting" clears itself first); an empty one gives it back too.
      const holds = t instanceof HTMLElement && t.closest('textarea, select, [contenteditable]') !== null;
      const field = t instanceof HTMLInputElement && /^(text|search|url|email|tel|password)$/.test(t.type) && t.value !== '';
      if (e.key === 'Escape' && !holds && !field) once(() => (extra ? view.toggleExtra(extra.id) : toPage()));
      return;
    }
    const k = keyOf(e);
    const row = curRow();
    const o: RowOptions | undefined = row ? rowOptions(row) : undefined;
    // Shift+J and Shift+K tick and move on; Alt+arrow moves the row itself.
    const walks = /^(?:[jkhl]|Home|End|Arrow(?:Down|Up|Left|Right))$/.test(k) || (/^[JK]$/.test(k) && o?.tick !== undefined);
    if (!walks) {
      const act = actOf(k, row, o, e);
      if (!act) return;
      if (e.altKey) {
        act();
        stop();
      } else once(act);
      return;
    }
    if (k === 'j' || k === 'ArrowDown') move(1);
    else if (k === 'k' || k === 'ArrowUp') move(-1);
    else if (k === 'Home') setCur(rowWalk().at(0));
    else if (k === 'End') {
      const w = rowWalk();
      setCur(w.at(w.n - 1));
    } else if (!row || !o) {
      if (k.length > 1) return;
    } else if (k === 'J' || k === 'K') {
      o.tick?.(e);
      // Where there is no row to move to, the hold ends: the next repeat would untick this one. The hold may have come here
      // by a repeat, so it is handed over as the press it is.
      if (!moveTick(k === 'J' ? 1 : -1)) carryHold({ key: e.key, repeat: false });
    } else if (k === 'l' || k === 'ArrowRight') {
      if (o.toggle && !o.open) o.toggle({});
      else {
        const w = rowWalk();
        const i = w.index(row);
        if (i >= 0 && i + 1 < w.n && w.depth(i + 1) > w.depth(i)) setCur(w.at(i + 1));
      }
    } else if (o.toggle && o.open) o.toggle({});
    else {
      const w = rowWalk();
      const at = w.index(row);
      for (let i = at - 1; i >= 0; i--)
        if (w.depth(i) < w.depth(at)) {
          setCur(w.at(i));
          break;
        }
    }
    stop();
  }
  drawer.addEventListener('keydown', onKey);
  // A right-click on a panel's row makes it the cursor row, as arrowing to it would (nothing opens), and opens its menu;
  // the menu key opens the cursor row's. The head and the empty body open the head's menu; the foot, the cursor row's.
  // A branch's rows are its own (Kits, Clip and Settings give theirs); its head, and anywhere else in it, the section's rows.
  const offDrawerMenu = handle.contextMenus().provideMenu(drawer, ({ target, point }) => {
    if (point === null && target.closest('input, textarea, select')) return undefined;
    if (extra) return point === null && !headEl.contains(target) ? undefined : headMenu();
    const row = target.closest<HTMLElement>('.marxy-l-prow');
    if (row && bodyEl.contains(row)) {
      if (point !== null && !row.classList.contains('marxy-l-cur')) {
        focusKeys();
        setCur(row);
      }
      return rowMenu(row) ?? headMenu();
    }
    if (footEl.contains(target)) {
      const cur = curRow();
      return (cur ? rowMenu(cur) : null) ?? headMenu();
    }
    return headMenu();
  });
  drawer.addEventListener('focusin', () => drawFoot());
  drawer.addEventListener('focusout', () => setTimeout(() => !gone && drawFoot(), 0));
  // The drawer's head, panel title and foot are not scroll containers, so `overscroll-behavior` cannot keep a wheel
  // there from the page: cancel any wheel that no box under the pointer can scroll that way (zoom is left alone).
  drawer.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey || (e.target instanceof Element && e.target.closest('.marxy-l-body'))) return; // a panel body keeps its own wheel (overscroll-behavior: contain)
    const vertical = Math.abs(e.deltaY) >= Math.abs(e.deltaX);
    const delta = vertical ? e.deltaY : e.deltaX;
    if (delta === 0) return;
    for (let n = e.target instanceof Element ? e.target : null; n && n !== drawer.parentElement; n = n.parentElement) {
      const style = getComputedStyle(n); // scale: walks the pointer's ancestors up to the drawer, a handful of boxes
      const mode = vertical ? style.overflowY : style.overflowX;
      if (mode !== 'auto' && mode !== 'scroll') continue;
      const room = vertical ? n.scrollHeight - n.clientHeight : n.scrollWidth - n.clientWidth; // scale: same bounded ancestor walk
      const at = vertical ? n.scrollTop : n.scrollLeft;
      if (delta > 0 ? at < room - 1 : at > 0) return;
    }
    e.preventDefault();
  }, { passive: false, signal: listening.signal });
  // A press on a row keeps the keys in the panel; a field or a hosted control takes focus as usual.
  drawer.addEventListener('mousedown', (e) => {
    if (e.target instanceof Element && e.target.closest('.marxy-l-prow') && !e.target.closest('input, textarea, select, button')) {
      e.preventDefault();
      focusKeys();
    }
  });

  // ---- what makes the panel draw again ---------------------------------------------------------------------------
  let queued = false;
  const later = (): void => {
    if (queued || gone) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      draw();
      refusals();
      badges();
    });
  };
  const scrollOffs = new Map<unknown, () => void>();
  const followScroll = (): void => {
    const panes = handle.panes().panes;
    const live = new Set<unknown>(panes);
    // A closed pane's subscription goes with it.
    for (const [p, off] of scrollOffs) {
      if (live.has(p)) continue;
      off();
      scrollOffs.delete(p);
    }
    for (const p of panes) {
      if (scrollOffs.has(p)) continue;
      let q = false;
      scrollOffs.set(
        p,
        p.view.onScroll(() => {
          if (q) return;
          q = true;
          requestAnimationFrame(() => {
            q = false;
            light();
          });
        }),
      );
    }
  };
  followScroll();
  // Versions acts with nothing open while something from an earlier start waits.
  const offLeft = handle.panes().left()?.onLeft(later);

  const view: LeftView = {
    rail,
    drawer,
    register(def) {
      defs.set(def.id, def);
    },
    show(id, arg, focus = true) {
      closeExtra();
      host.visit();
      store.update({ leftPanel: id, leftMode: 'open', folded: false });
      // Asked for now: the panel's code may come only after the reader has asked for something else, which keeps the page and the keys.
      claims.end();
      const keys = focus ? askKeys() : null;
      const stands = keys?.stands ?? claims.page();
      void ensure(id).then((def) => {
        const takes = keys?.take(def !== null) ?? false;
        if (!def || shownId() !== id || extra) return;
        aimed.delete(id);
        if (arg !== undefined && def.take) safe(() => def.take?.(contextOf(def), arg, stands), undefined);
        // A take that named a row gives the keys to the rows, not the field: the result is under the cursor.
        const aim = aimed.get(id);
        if (aim) aimed.set(id, { ...aim, stands });
        const toRow = aim !== undefined;
        if (toRow && takes) focusKeys();
        draw();
        if (takes) focusFirst(id, arg !== undefined && def.field === true && !toRow);
      });
    },
    shown: () => (extra || !host.drawerShown() ? null : shownId()),
    draw,
    soon: later,
    sync() {
      followScroll();
      const shown = host.drawerShown();
      for (const [id, b] of railButtons) b.setAttribute('aria-pressed', String(shown && (extra ? extra.id === id : id === shownId()) || kit.side.id() === id));
      if (shown) draw();
      else if (extra) closeExtra();
      refusals();
      badges();
    },
    cycle() {
      const mode = store.state.leftMode;
      if (mode === 'open' && !host.drawerShown() && !store.state.folded) {
        host.visit();
        return;
      }
      if (drawer.contains(document.activeElement)) toPage();
      store.update({ leftMode: mode === 'open' ? 'rail' : mode === 'rail' ? 'hidden' : 'open', folded: false });
    },
    focusPanel() {
      // Look has the keys pass through it: the looks where the drawer shows them, else its panel in the Side.
      if (extra && kitOf(extra.id).side && host.drawerShown()) return focusExtra(extra.hosted);
      if (!host.drawerShown() && kit.side.isOpen()) return kit.side.focus();
      if (!host.drawerShown() || extra) {
        view.show(shownId());
        return;
      }
      const keys = askKeys();
      void ensure(shownId()).then((def) => keys.take(def !== null) && focusFirst(shownId(), false));
    },
    toggleExtra(id, focus = true) {
      const m = kitOf(id);
      if (m.side) {
        if (!bothUp(m)) return void openBoth(m, focus);
        if (extra?.id === id) hideExtra();
        if (kit.side.id() === id) void kit.side.close().then(() => view.sync());
        return;
      }
      if (extra?.id === id && host.drawerShown()) hideExtra();
      else showExtra(id, focus);
    },
    openExtra(id) {
      const m = kitOf(id);
      const shown = extra?.id === id && host.drawerShown();
      if (shown && extra) focusExtra(extra.hosted);
      else if (m.side && bothUp(m)) kit.side.focus();
      else view.toggleExtra(id, true);
    },
    dropExtra(id) {
      if (extra?.id === id) hideExtra();
    },
    docksBeside: () => host.docksBeside(),
    extra: () => extra?.id ?? null,
    toPage,
    showCard(card) {
      view.show(CARD_PANEL[card], { card }, false);
    },
    destroy() {
      gone = true;
      offRail();
      offLeft?.();
      listening.abort();
      clearTimeout(idle);
      clearTimeout(restTimer);
      clearTimeout(coolTimer);
      closeExtra();
      for (const off of scrollOffs.values()) off();
      drawer.removeEventListener('keydown', onKey);
      rail.removeEventListener('scroll', hideTip);
      rail.removeEventListener('pointerenter', onRailEnter);
      rail.removeEventListener('pointerleave', onRailLeave);
      offRailMenu();
      offDrawerMenu();
      tip.remove();
      rail.replaceChildren();
      drawer.replaceChildren();
    },
    stateOf: (id) => states.get(id),
  };
  // A panel named by the saved state is read now, so the first draw has it.
  if (isPanel(shownId())) void ensure(shownId()).then(() => later());
  // Every panel is read once the window is idle, so their commands are in the Line from then on.
  const idle = setTimeout(() => {
    if (!gone) for (const id of LEFT_PANELS) void ensure(id);
  }, 1500);
  return view;
}

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch (error) {
    console.warn('marxy: a panel failed', error);
    return fallback;
  }
}
