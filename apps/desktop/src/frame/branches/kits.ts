// Kits: every kit in one list, in the rail's order, where the rail is arranged. A move is made on the rail at once (the
// rail is beside the drawer, so it is seen twice) and written to config.toml's `rail` a moment after the last one, so a
// run of moves is one write. A kit's proposal is switched here too, written in `proposals` as Settings writes it. The
// list holds its own keys while it has the focus; Escape with nothing open gives the drawer back, as in every branch.
import { proposalsAfter } from '@marxy/theme';
import { kitOn, onRail, railNamed, setRail } from '../../kits/rail.ts';
import type { Keymap } from '../../keys/keymap.ts';
import { fullOrder, moveKit, placeKit, placesOf, PLACES, railToml, ruleAbove, RULE, toggleOnRail, toggleRule } from '../../kits/arrange.ts';
import { KITS } from '../../kits/registry.ts';
import type { KitDef } from '../../kits/types.ts';
import { notify } from '../../notices/index.ts';
import { onProposals, proposalOn } from '../../proposals/state.ts';
import { readConfigNow, writeAndApply } from '../../theme/live-config.ts';
import { chordText } from '../branch-info.ts';
import { el, plural, toggle } from '../dom.ts';
import { railIcon } from '../icons.ts';
import type { BranchContext } from '../../left/host-branch.ts';
import type { ContextMenu } from '../../menu/context.ts';
import type { MenuGroup, VerbMenuRow } from '../../selection/verb-menu.ts';
import { runCommand } from './run.ts';
import { composing, mayAct } from '../../keys/event.ts';
import { carryHold } from '../../keys/held.ts';

/** How long after the last move the order is written. */
const WRITE_AFTER = 250;
/** How long a row whose Alt+N moved shows the one it had. */
const MOVED_FOR = 1600;
/** The list's keys that do a thing once, however long they are held; the others move the cursor, a fold or the row. */
const ONCE: ReadonlySet<string> = new Set(['Enter', 'Escape', ' ', '-', 's', '0']);

type Section = 'rail' | 'off-rail' | 'off' | 'foot' | 'none';

const ROWS: readonly KitDef[] = KITS;
const byId = new Map(ROWS.map((k) => [k.id, k]));
/** The chord a kit's command is shown with now (a button's Alt+N moves with its place), as the keymap says; null for none. */
const kitChord = (km: Keymap, id: string): string | null => {
  const k = byId.get(id);
  return k === undefined ? null : (km.shown(k.command) ?? null);
};
const isGroupKit = (k: KitDef): boolean => k.rail?.at === 'group';
const shown = (id: string): boolean => {
  const k = byId.get(id);
  return k !== undefined && kitOn(k);
};
/** "the rail, the drawer and a page": the last two joined by "and". */
const listed = (words: readonly string[]): string => (words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
const sameOrder = (a: readonly string[] | null, b: readonly string[] | null): boolean =>
  a === b || (a !== null && b !== null && a.length === b.length && a.every((x, i) => x === b[i]));

export function mount(body: HTMLElement, ctx: BranchContext): () => void {
  const { handle } = ctx;
  let order = fullOrder(railNamed());
  /** Set while a move waits to be written: the rail heard from a write in between is not the reader's latest. */
  let writeTimer = 0;
  let movedTimer = 0;
  /** Each row whose Alt+N a move changed, and the one it had. */
  let moved = new Map<string, string | null>();
  let cursor: string | null = null;
  let opened: string | null = null;
  let gone = false;

  const list = el('div', 'marxy-kits');
  list.tabIndex = 0;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Kits');
  body.append(list);

  const sectionOf = (k: KitDef): Section => {
    if (k.proposal !== undefined && !proposalOn(k.proposal)) return 'off';
    if (isGroupKit(k)) return order.includes(k.id) ? 'rail' : 'off-rail';
    return k.rail?.at === 'foot' ? 'foot' : 'none';
  };

  /** Every row in the order drawn: the rail's buttons in its order, then the rest in the table's. */
  const drawnIds = (): string[] => {
    const onRail = order.filter((id) => id !== RULE && shown(id));
    const rest = (s: Section): string[] => ROWS.filter((k) => sectionOf(k) === s).map((k) => k.id);
    return [...onRail, ...rest('off-rail'), ...rest('off'), ...rest('foot'), ...rest('none')];
  };

  // ---- writing --------------------------------------------------------------------------------------------------------

  const writeSoon = (): void => {
    clearTimeout(writeTimer);
    writeTimer = window.setTimeout(() => {
      writeTimer = 0;
      const written = [...order];
      void writeAndApply(handle, 'rail', railToml(written), { relayout: false }).then(() => {
        // Moved again while that write ran: the rail keeps the latest, and the next write records it.
        if (!gone && !sameOrder(order, written)) setRail(order);
      });
    }, WRITE_AFTER);
  };

  /** A new order: on the rail now, in the file a moment after the last change. */
  function arrange(next: readonly string[] | null): void {
    if (next === null || sameOrder(next, order)) return;
    const was = ctx.handle.keymap();
    const before = new Map(order.filter((id) => id !== RULE).map((id) => [id, kitChord(was, id)]));
    order = [...next];
    setRail(order);
    const now = ctx.handle.keymap();
    const changed = new Map<string, string | null>();
    for (const [id, key] of before) if (kitChord(now, id) !== key && key !== null) changed.set(id, key);
    if (changed.size > 0) {
      moved = changed;
      clearTimeout(movedTimer);
      movedTimer = window.setTimeout(() => {
        moved = new Map();
        draw();
      }, MOVED_FOR);
    }
    draw();
    writeSoon();
  }

  async function ownOrder(): Promise<void> {
    clearTimeout(writeTimer);
    writeTimer = 0;
    order = fullOrder(null);
    setRail(null);
    draw();
    await writeAndApply(handle, 'rail', null, { relayout: false });
    notify({ kind: 'done', text: 'The rail is in Marxy’s own order', transient: true });
  }

  async function switchKit(k: KitDef, on: boolean): Promise<void> {
    if (k.proposal === undefined) return;
    const config = await readConfigNow(handle);
    if (!config || gone) return;
    const toml = proposalsAfter(config.proposalsNamed, k.proposal, on);
    await writeAndApply(handle, 'proposals', toml, { relayout: false });
  }

  // ---- drawing --------------------------------------------------------------------------------------------------------

  const tick = (k: KitDef): HTMLElement => {
    const on = order.includes(k.id);
    const t = el('span', 'marxy-kits-tick');
    t.setAttribute('role', 'checkbox');
    t.setAttribute('aria-checked', String(on));
    t.setAttribute('aria-label', `${k.name} on the rail`);
    t.title = on ? 'On the rail · Space takes it off' : 'Not on the rail · Space puts it back';
    t.addEventListener('click', (e) => {
      e.stopPropagation();
      cursor = k.id;
      arrange(toggleOnRail(order, k.id, shown));
    });
    return t;
  };

  function row(k: KitDef, s: Section): HTMLElement {
    const r = el('div', 'marxy-ditem marxy-kits-row');
    r.id = `marxy-kit-${k.id}`;
    r.dataset.marxyKit = k.id;
    r.setAttribute('role', 'option');
    r.setAttribute('aria-selected', String(cursor === k.id));
    if (s === 'off') r.classList.add('marxy-dim');
    const glyph = el('span', 'marxy-kits-glyph');
    if (k.rail) glyph.append(railIcon(k.rail.glyph));
    const words = el('span', 'marxy-kits-words');
    words.append(el('span', 'marxy-ditem-name', k.name), el('span', 'marxy-kits-line', k.line ?? ''));
    const places = placesOf(k);
    const marks = el('span', 'marxy-kits-places');
    marks.title = PLACES.filter(([m]) => places.has(m)).map(([, name]) => name).join(', ');
    for (const [m] of PLACES) marks.append(el('span', places.has(m) ? 'marxy-kits-lit' : '', m));
    const key = el('span', 'marxy-ditem-sub marxy-kits-key');
    const now = s === 'rail' ? kitChord(ctx.handle.keymap(), k.id) : null;
    const was = moved.get(k.id);
    if (was) key.append(el('s', '', chordText(was)), ' ');
    if (now) key.append(chordText(now));
    r.append(glyph, words, marks, key);
    if (isGroupKit(k) && s !== 'off') r.append(tick(k));
    else if (k.proposal !== undefined) {
      const sw = toggle(`${k.name} switched on`, s !== 'off', (on) => void switchKit(k, on));
      sw.tabIndex = -1;
      r.append(sw);
    } else r.append(el('span', 'marxy-kits-tick marxy-kits-none'));
    r.addEventListener('click', () => {
      cursor = k.id;
      opened = opened === k.id ? null : k.id;
      draw();
      list.focus({ preventScroll: true });
    });
    if (s === 'rail') r.addEventListener('pointerdown', (e) => startDrag(e, k.id, r));
    return r;
  }

  function details(k: KitDef, s: Section): HTMLElement {
    const d = el('div', 'marxy-kits-open');
    const places = placesOf(k);
    const where = PLACES.filter(([m]) => places.has(m)).map(([, name]) => name.toLowerCase());
    const chord = s === 'rail' ? kitChord(ctx.handle.keymap(), k.id) : null;
    const said = [
      s === 'rail' ? `A button in the rail${chord ? `, ${chordText(chord)}` : ''}.` : s === 'off-rail' ? 'Not on the rail: its command is in the Line and its keys work.' : s === 'off' ? 'Switched off: no button, no command and no keys until it is switched on.' : s === 'foot' ? 'At the rail’s foot, which is the app’s.' : 'No button: shown by its command.',
      where.length > 0 ? `It takes ${listed(where.map((w) => `the ${w}`))}${k.page ? `, and opens ${k.page}` : ''}.` : '',
    ];
    for (const line of said) if (line) d.append(el('p', 'marxy-dnote', line));
    const verbs = el('div', 'marxy-kits-verbs');
    if (s !== 'off' && k.id !== 'kits') {
      const show = el('button', 'marxy-kits-verb', 'Show it');
      show.type = 'button';
      show.tabIndex = -1;
      show.addEventListener('click', () => void runCommand(handle, k.command));
      verbs.append(show);
    }
    if (verbs.childElementCount > 0) d.append(verbs);
    return d;
  }

  function draw(): void {
    if (gone) return;
    const ids = drawnIds();
    if (cursor === null || !ids.includes(cursor)) cursor = ids[0] ?? null;
    list.replaceChildren();
    const onRail = order.filter((id) => id !== RULE && shown(id));
    const heads: Record<Section, [string, string]> = {
      rail: ['On the rail', plural(onRail.length, 'button')],
      'off-rail': ['Not on the rail', 'in the Line, and by their keys'],
      off: ['Switched off', 's switches'],
      foot: ['At the foot', 'the app’s own'],
      none: ['Without a button', 'by their commands'],
    };
    let last: Section | null = null;
    for (const id of ids) {
      const k = byId.get(id)!;
      const s = sectionOf(k);
      if (s !== last) {
        const head = el('div', 'marxy-dlab marxy-kits-head');
        head.append(el('span', '', heads[s][0]), el('small', '', heads[s][1]));
        list.append(head);
        last = s;
      }
      if (s === 'rail' && ruleAbove(order, id, shown)) list.append(el('div', 'marxy-kits-rule'));
      list.append(row(k, s));
      if (opened === id) list.append(details(k, s));
    }
    if (cursor) list.setAttribute('aria-activedescendant', `marxy-kit-${cursor}`);
    // scale: one lookup in a list of a dozen kits
    list.querySelector<HTMLElement>(`[data-marxy-kit="${cursor}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  // ---- dragging -------------------------------------------------------------------------------------------------------

  function startDrag(e: PointerEvent, id: string, r: HTMLElement): void {
    if (e.button !== 0 || (e.target as Element).closest('.marxy-kits-tick, .marxy-switch')) return;
    const y0 = e.clientY;
    let dragging = false;
    let before: string | null = null;
    const rows = (): HTMLElement[] => [...list.querySelectorAll<HTMLElement>('.marxy-kits-row')].filter((x) => sectionOf(byId.get(x.dataset.marxyKit!)!) === 'rail');
    const clear = (): void => {
      for (const x of list.querySelectorAll('.marxy-kits-drop')) x.classList.remove('marxy-kits-drop', 'marxy-kits-drop-end');
    };
    const onMove = (ev: PointerEvent): void => {
      if (!dragging && Math.abs(ev.clientY - y0) < 4) return;
      if (!dragging) {
        dragging = true;
        r.classList.add('marxy-kits-dragged');
      }
      clear();
      const all = rows();
      const at = all.find((x) => {
        const box = x.getBoundingClientRect(); // scale: one row per kit on the rail, nine today
        return ev.clientY < box.top + box.height / 2;
      });
      before = at?.dataset.marxyKit ?? null;
      if (at) at.classList.add('marxy-kits-drop');
      else all.at(-1)?.classList.add('marxy-kits-drop', 'marxy-kits-drop-end');
    };
    const onUp = (): void => {
      r.removeEventListener('pointermove', onMove);
      r.removeEventListener('pointerup', onUp);
      r.removeEventListener('pointercancel', onUp);
      clear();
      r.classList.remove('marxy-kits-dragged');
      if (!dragging) return;
      // The click a drag ends in is not a press on the row.
      r.addEventListener('click', (c) => c.stopImmediatePropagation(), { capture: true, once: true });
      cursor = id;
      arrange(placeKit(order, id, before));
    };
    r.setPointerCapture(e.pointerId);
    r.addEventListener('pointermove', onMove);
    r.addEventListener('pointerup', onUp);
    r.addEventListener('pointercancel', onUp);
  }

  // ---- keys -----------------------------------------------------------------------------------------------------------

  function onKey(e: KeyboardEvent): void {
    if (e.target !== list || e.ctrlKey || e.metaKey || composing(e)) return;
    const ids = drawnIds();
    const at = cursor === null ? -1 : ids.indexOf(cursor);
    const k = cursor === null ? undefined : byId.get(cursor);
    const s = k ? sectionOf(k) : null;
    const done = (): void => {
      e.preventDefault();
      e.stopPropagation();
    };
    const go = (i: number): void => {
      cursor = ids[Math.max(0, Math.min(ids.length - 1, i))] ?? cursor;
      draw();
    };
    if (e.altKey) {
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && k && s === 'rail') {
        arrange(moveKit(order, k.id, e.key === 'ArrowUp' ? -1 : 1, shown));
        done();
      }
      return;
    }
    // Held, what is not a move is done once, or Space would take the kit off the rail and put it back at its end.
    if (ONCE.has(e.key)) {
      if (!mayAct(e)) return done();
      carryHold(e);
    }
    switch (e.key) {
      case 'ArrowDown':
      case 'j':
        go(at + 1);
        return done();
      case 'ArrowUp':
      case 'k':
        go(at - 1);
        return done();
      case 'Home':
        go(0);
        return done();
      case 'End':
        go(ids.length - 1);
        return done();
      case 'Enter':
      case 'l':
        if (k) {
          opened = opened === k.id && e.key === 'Enter' ? null : k.id;
          draw();
        }
        return done();
      case 'h':
        opened = null;
        draw();
        return done();
      case 'Escape':
        // Open: it folds. Nothing open: the drawer's own Escape gives the keys back.
        if (opened !== null) {
          opened = null;
          draw();
          done();
        }
        return;
      case ' ':
        if (k && isGroupKit(k) && s !== 'off') arrange(toggleOnRail(order, k.id, shown));
        return done();
      case '-':
        if (k && s === 'rail') arrange(toggleRule(order, k.id));
        return done();
      case 's':
        if (k?.proposal !== undefined) void switchKit(k, s === 'off');
        return done();
      case '0':
        void ownOrder();
        return done();
    }
  }
  list.addEventListener('keydown', onKey);

  // A hand edit of `rail`, or a proposal switched elsewhere: the list follows, unless a move of the reader's waits to be written.
  const offRail = onRail(() => {
    if (writeTimer !== 0) return;
    const named = railNamed();
    if (!sameOrder(fullOrder(named), order)) order = fullOrder(named);
    draw();
  });
  const offProposals = onProposals(() => draw());

  // ---- the menu -------------------------------------------------------------------------------------------------------

  /**
   * A kit's row, right-clicked or under the cursor with the menu key: the row's keys as one menu, each verb only where its
   * key would act. The right-click puts the cursor on the row and opens nothing.
   */
  function rowMenu(k: KitDef): ContextMenu {
    const s = sectionOf(k);
    const item = (title: string, chord: string | undefined, group: MenuGroup, run: () => void): VerbMenuRow => ({ command: null, title, ...(chord === undefined ? {} : { chord }), key: `kits.${title}`, group, run });
    const rows: VerbMenuRow[] = [];
    if (s !== 'off' && k.id !== 'kits') rows.push(item('Open', kitChord(handle.keymap(), k.id) ?? undefined, 'do', () => void runCommand(handle, k.command)));
    if (s === 'rail') {
      if (moveKit(order, k.id, -1, shown) !== null) rows.push(item('Up', 'Alt+ArrowUp', 'change', () => arrange(moveKit(order, k.id, -1, shown))));
      if (moveKit(order, k.id, 1, shown) !== null) rows.push(item('Down', 'Alt+ArrowDown', 'change', () => arrange(moveKit(order, k.id, 1, shown))));
      rows.push(item(order[order.indexOf(k.id) - 1] === RULE ? 'No rule above' : 'Rule above', '-', 'change', () => arrange(toggleRule(order, k.id))));
    }
    if (isGroupKit(k) && s !== 'off') rows.push(item(s === 'rail' ? 'Off the rail' : 'On the rail', 'Space', 'change', () => arrange(toggleOnRail(order, k.id, shown))));
    if (k.proposal !== undefined) rows.push(item(s === 'off' ? 'Switch on' : 'Switch off', 's', 'change', () => void switchKit(k, s === 'off')));
    rows.push(item('Marxy’s order', '0', 'view', () => void ownOrder()));
    return { label: k.name, rows };
  }
  const offMenu = handle.contextMenus().provideMenu(list, ({ target, point }) => {
    const r = target.closest<HTMLElement>('.marxy-kits-row');
    const k = r ? byId.get(r.dataset.marxyKit ?? '') : undefined;
    // Below the last row, the panel's own menu (the drawer's head menu), as any panel's empty body opens.
    if (!k) return undefined;
    if (point !== null && cursor !== k.id) {
      cursor = k.id;
      draw();
    }
    list.focus({ preventScroll: true });
    return rowMenu(k);
  });

  const ownBtn = el('button', 'marxy-kits-own', 'Marxy’s order');
  ownBtn.type = 'button';
  ownBtn.title = 'Puts the rail back in Marxy’s own order (0)';
  ownBtn.addEventListener('click', () => void ownOrder());
  ctx.foot.append(el('span', '', `Alt ↑↓ moves · “-” a rule · Space on or off the rail${ROWS.some((k) => k.proposal) ? ' · s switches' : ''} `), ownBtn);

  draw();
  return () => {
    gone = true;
    // A move still waiting is written now: closing the drawer does not lose it.
    if (writeTimer !== 0) {
      clearTimeout(writeTimer);
      void writeAndApply(handle, 'rail', railToml(order), { relayout: false });
    }
    clearTimeout(movedTimer);
    list.removeEventListener('keydown', onKey);
    offMenu();
    offRail();
    offProposals();
  };
}
