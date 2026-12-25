// The looks as a list: every look a row of two lines, its name and what it is, drawn in itself (its own page, its own
// heading and body faces, its own ink) and in the appearance it is known by, so a dark one is dark on the list whatever the
// hour. The reader's own first, then dark, then light; then the documents open in tabs, to try a look on, and the specimen
// and Fit. The arrows move and the page shows the look under the cursor; so does the pointer at rest on a row. `l` or a
// click wears it, Enter opens the row's verbs, `n` keeps the look the page wears under a name. One list, wherever it stands:
// in the drawer, or at the top of the dials where the drawer has no room beside them.
import { LOOK_GROUPS, allLooks, isTweaked, lookById, removeMine, reset as resetLook, resolve, shownScheme, toFile, type Look } from '@marxy/theme';
import { btn, el } from '../../frame/dom.ts';
import type { MenuVerb } from '../../kits/context-look.ts';
import { composing, mayAct } from '../../keys/event.ts';
import { lookState } from '../store.ts';
import { holdBefore } from './before.ts';
import type { LookCtx } from './context.ts';

/** The pointer at rest this long on a row shows it: sweeping down the list paints nothing. */
export const REST_MS = 120;

export interface Shelf {
  readonly el: HTMLElement;
  /** The keys go to the row of the look the window wears, or where they last were. */
  focus(): void;
  destroy(): void;
}

interface Row {
  readonly key: string;
  readonly row: HTMLElement;
  readonly look: Look | null;
  readonly marks: HTMLElement | null;
  act(): void;
}

export function mountShelf(host: HTMLElement, ctx: LookCtx, o: { readonly tab: 'on' | 'natural' }): Shelf {
  const root = el('div', 'marxy-lk-shelf');
  const list = el('div', 'marxy-lk-rows');
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Looks');
  const foot = el('div', 'marxy-lk-shelf-foot');
  root.append(list, foot);
  host.append(root);

  let rows: Row[] = [];
  /** The row the keys are on, by its key: it survives the rows being made again. */
  let cursor: string | null = null;
  /** The look the arrows are showing: the pointer leaving the list goes back to it. */
  let byKeys: string | null = null;
  let rest: ReturnType<typeof setTimeout> | undefined;
  let saving = false;
  let madeOf = '';
  let drawnFrom = '';

  const rowNow = (): Row | undefined => rows.find((r) => r.row === document.activeElement);
  const wear = (id: string): void => {
    clearTimeout(rest);
    byKeys = null;
    ctx.wear(id);
  };

  // ---- the rows -------------------------------------------------------------------------------------------------------
  function make(): void {
    const looks = allLooks(lookState());
    const tabs = ctx.tabs();
    const own = ctx.ownPage();
    const of = JSON.stringify([looks.map((l) => [l.id, l.name, l.blurb]), tabs, own]);
    if (of === madeOf) return;
    madeOf = of;
    drawnFrom = '';
    const had = list.contains(document.activeElement);
    rows = [];
    const groups: HTMLElement[] = [];
    const group = (name: string, note: string): HTMLElement => {
      const g = el('div', 'marxy-lk-group');
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', name);
      const head = el('div', 'marxy-lk-group-h', name);
      head.title = note;
      g.append(head);
      groups.push(g);
      return g;
    };
    const shelves: { readonly name: string; readonly note: string; readonly looks: Look[] }[] = [];
    const mine = looks.filter((l) => l.mine);
    if (mine.length) shelves.push({ name: 'Yours', note: 'Saved here, kept in looks/ beside config.toml.', looks: mine });
    for (const g of LOOK_GROUPS) {
      const own = looks.filter((l) => !l.mine && (l.group ?? 'light') === g.id);
      if (own.length) shelves.push({ name: g.name, note: g.note, looks: own });
    }
    for (const shelf of shelves) {
      const g = group(shelf.name, shelf.note);
      for (const look of shelf.looks) {
        const row = option('marxy-lk-themerow');
        row.dataset.marxyLook = look.id;
        const marks = el('span', 'marxy-lk-row-marks');
        const name = el('span', 'marxy-lk-row-name', look.name);
        name.append(marks);
        row.append(name, el('span', 'marxy-lk-row-line', look.blurb));
        if (look.credit) row.title = look.credit;
        row.addEventListener('pointerenter', () => {
          clearTimeout(rest);
          rest = setTimeout(() => ctx.tryOn(look.id), REST_MS);
        });
        g.append(row);
        add({ key: `look:${look.id}`, row, look, marks, act: () => wear(look.id) });
      }
    }
    const g = group('Try it on', 'Another document on the page, or every kind of text at once.');
    const plain = (key: string, name: string, line: string, act: () => void, shown = false): void => {
      const row = option('marxy-lk-tryrow');
      row.append(el('span', 'marxy-lk-try-name', name), el('span', 'marxy-lk-try-line', line));
      row.toggleAttribute('data-marxy-on', shown);
      g.append(row);
      add({ key, row, look: null, marks: null, act });
    };
    for (const t of tabs) plain(`tab:${t.path}`, t.name, t.shown ? 'on the page' : 'open in a tab', () => void ctx.showTab(t.path), t.shown);
    plain('specimen', 'The specimen', 'every kind of text', () => ctx.openPage('specimen'), own === 'specimen');
    plain('fit', 'Fit', 'an eye test for your own reading', () => ctx.openPage('fit'), own === 'fit');
    // scale: four groups
    list.replaceChildren(...groups);
    if (!rows.some((r) => r.key === cursor)) cursor = null;
    rove();
    if (had) (rows.find((r) => r.key === cursor) ?? rows[0])?.row.focus({ preventScroll: true });
  }

  function option(cls: string): HTMLElement {
    const row = el('div', cls);
    row.setAttribute('role', 'option');
    row.tabIndex = -1;
    return row;
  }

  function add(r: Row): void {
    rows.push(r);
    r.row.addEventListener('click', () => {
      cursor = r.key;
      rove();
      r.row.focus({ preventScroll: true });
      r.act();
    });
    r.row.addEventListener('focus', () => {
      cursor = r.key;
      rove();
    });
  }

  /** One stop for Tab: the row the keys were on, else the look the window wears. */
  function rove(): void {
    const at = rows.find((r) => r.key === cursor) ?? rows.find((r) => r.look?.id === ctx.worn()) ?? rows[0];
    for (const r of rows) r.row.tabIndex = r === at ? 0 : -1;
  }

  // ---- the pointer and the focus --------------------------------------------------------------------------------------
  // Let go only when the pointer leaves the list, not a row: moving from one row to the next crosses the gap between them,
  // and letting go there showed the look worn for a frame between every two.
  list.addEventListener('pointerleave', () => {
    clearTimeout(rest);
    ctx.tryOn(byKeys);
  });
  list.addEventListener('focusout', () => {
    // Read once the focus has landed: a row to the next row is no leaving, nor is the list being drawn again.
    queueMicrotask(() => {
      if (byKeys === null || list.contains(document.activeElement)) return;
      byKeys = null;
      if (!list.matches(':hover')) ctx.tryOn(null);
    });
  });

  // ---- the keys -------------------------------------------------------------------------------------------------------
  const go = (i: number): void => {
    const r = rows[Math.max(0, Math.min(rows.length - 1, i))];
    if (!r) return;
    clearTimeout(rest);
    r.row.focus({ preventScroll: true });
    r.row.scrollIntoView({ block: 'nearest' });
    byKeys = r.look?.id ?? null;
    ctx.tryOn(byKeys);
  };
  root.addEventListener('keydown', (e) => {
    if (composing(e) || e.defaultPrevented || !mayAct(e, { repeats: true })) return;
    if (e.target instanceof HTMLInputElement) return;
    const now = rowNow();
    const i = now ? rows.indexOf(now) : -1;
    if (e.key === 'ArrowDown' || e.key === 'j') go(i + 1);
    else if (e.key === 'ArrowUp' || e.key === 'k') go(i < 0 ? 0 : i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(rows.length - 1);
    else if (e.key === 'b') holdBefore(ctx, e);
    else if (e.key === 'Escape') {
      byKeys = null;
      if (!ctx.endSeeing()) ctx.toPage();
    } else if (e.key === 'Tab' && !e.shiftKey && o.tab === 'on' && list.contains(e.target as Node)) ctx.toDials();
    // A held key wears a look, opens a menu or asks a name once.
    else if (!mayAct(e)) return;
    else if (e.key === 'n') askName();
    else if (e.key === 'l' && now) now.act();
    else if (e.key === 'Enter' && now) {
      if (!now.look || !menu.open()) now.act();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });

  // ---- a row's verbs --------------------------------------------------------------------------------------------------
  function verbs(look: Look): MenuVerb[] {
    const s = ctx.state();
    const out: MenuVerb[] = [
      { title: 'Wear', key: 'l', run: () => wear(look.id) },
      { title: 'Save as new…', key: 'n', run: askName },
      { title: 'Copy its file', group: 'copy', run: () => void ctx.copy(toFile(s, look.id), `Copied ${look.name} as a file`) },
    ];
    if (isTweaked(s, look.id)) out.push({ title: 'Undo your changes', group: 'change', run: () => ctx.apply(resetLook(lookState(), look.id)) });
    if (look.mine) out.push({ title: 'Remove', group: 'change', run: () => ctx.apply(removeMine(lookState(), look.id), { removed: look.id }) });
    return out;
  }
  const menu = ctx.rowMenu(root, (target) => {
    const at = target.closest<HTMLElement>('.marxy-lk-themerow');
    const look = rows.find((r) => r.row === at)?.look;
    return look ? { label: look.name, verbs: verbs(look) } : null;
  });

  // ---- a name for the look the page wears -------------------------------------------------------------------------------
  function askName(): void {
    saving = true;
    drawFoot();
  }
  function drawFoot(): void {
    if (!saving) {
      const save = btn('marxy-btn', 'Save as new…', askName);
      save.title = 'The look this page wears, with your changes, kept under a name of your own (n)';
      foot.replaceChildren(save);
      return;
    }
    const input = el('input', 'marxy-lk-input');
    input.type = 'text';
    input.placeholder = 'Its name';
    input.setAttribute('aria-label', 'A name for the new look');
    const done = (): void => {
      saving = false;
      drawFoot();
    };
    const keep = (): void => {
      const name = input.value.trim();
      done();
      if (name) {
        const { look, said } = ctx.save(name);
        ctx.say(said);
        cursor = `look:${look.id}`;
        madeOf = '';
        paint();
      }
      focus();
    };
    input.addEventListener('keydown', (e) => {
      if (composing(e) || !mayAct(e)) return;
      if (e.key === 'Enter') keep();
      else if (e.key === 'Escape') {
        done();
        focus();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    });
    foot.replaceChildren(input, btn('marxy-btn', 'Save', keep));
    // After the menu that asked for it has given its focus back.
    requestAnimationFrame(() => input.focus());
  }

  // ---- painting -------------------------------------------------------------------------------------------------------
  function paint(): void {
    make();
    const s = ctx.state();
    const worn = ctx.worn();
    const here = ctx.unset() ? null : ctx.resolved().look.id;
    const shown = ctx.tried();
    // What the rows are drawn from: a preview moving over them changes none of it, so they are not resolved again.
    const from = JSON.stringify([s.tweaks, s.mine, worn, here]);
    if (from !== drawnFrom) {
      drawnFrom = from;
      for (const r of rows) if (r.look) dress(r, r.look, s, worn, here);
    }
    for (const r of rows) r.row.toggleAttribute('data-marxy-shown', r.look !== null && shown === r.look.id);
    if (cursor === null) rove();
  }

  /** A row in its own look and its own appearance, as prose, with no rule of path or kind. */
  function dress(r: Row, look: Look, s: ReturnType<LookCtx['state']>, worn: string | null, here: string | null): void {
    const t = resolve(s, { kind: 'article', width: 900 }, { id: look.id, scheme: shownScheme(look), noRules: true }).tokens;
    const set = (k: string, v: string | undefined): void => {
      if (v !== undefined && r.row.style.getPropertyValue(k) !== v) r.row.style.setProperty(k, v);
    };
    set('--marxy-row-bg', t['--marxy-color-bg']);
    set('--marxy-row-ink', t['--marxy-color-text-secondary']);
    set('--marxy-row-strong', t['--marxy-color-text-strong']);
    set('--marxy-row-face', t['--marxy-font-text']);
    set('--marxy-row-head', t['--marxy-font-heading']);
    set('--marxy-row-weight', t['--marxy-weight-body']);
    set('--marxy-row-head-weight', t['--marxy-weight-heading']);
    set('--marxy-row-track', t['--marxy-tracking-heading']);
    set('--marxy-row-accent', t['--marxy-color-accent']);
    const on = worn === look.id;
    r.row.setAttribute('aria-selected', String(on));
    r.row.toggleAttribute('data-marxy-on', on);
    const marks = [on ? 'worn' : null, here === look.id && !on ? 'this page' : null, isTweaked(s, look.id) ? 'changed' : null].filter((m): m is string => m !== null);
    // scale: at most three marks
    r.marks?.replaceChildren(...marks.map((m) => el('span', 'marxy-lk-row-mark', m)));
  }

  function focus(): void {
    make();
    const at = rows.find((r) => r.row.tabIndex === 0);
    at?.row.focus({ preventScroll: true });
    at?.row.scrollIntoView({ block: 'nearest' });
  }

  drawFoot();
  paint();
  const off = ctx.onPaint(paint);
  return {
    el: root,
    focus,
    destroy() {
      off();
      menu.off();
      clearTimeout(rest);
      byKeys = null;
      ctx.tryOn(null);
      root.remove();
    },
  };
}

/** What the window wears, and the page's own look where a rule gives it another: the drawer's head says it. */
export function shelfSubject(ctx: LookCtx): string {
  const s = ctx.state();
  const worn = ctx.worn();
  const name = worn === null ? 'The theme' : lookById(s, worn).name;
  const here = ctx.resolved().look;
  return ctx.unset() || worn === null || here.id === worn ? `${name} on the window` : `${name} on the window · ${here.name} on this page`;
}
