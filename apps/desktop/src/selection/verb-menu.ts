// The verb menu: the one click surface for operations. Summoned by right-click (Ctrl-click
// on a Mac), the context-menu key or Shift+F10 (the right-click's owner, menu/context.ts, which also keeps WebKit's menu
// off this one), or Enter on a selection (`bind.ts`); it
// lists the selection's verbs in the order `verbs.ts` writes, each with its chord. Built on open and
// removed on close: at rest nothing of it is in the DOM.

import type { AppContext, Command } from '../commands/registry.ts';
import { keyLabel } from '../palette/commands.ts';
import { COPY_CHORD, shownChord } from '../keys/keymap.ts';
import { BAR_VERBS, copyDefault, menuVerbs, verbKindIn } from './verbs.ts';
import { isMac } from '../platform.ts';

/** At most this many verb rows; "All actions…" follows when more apply. */
export const MENU_VERB_LIMIT = 7;

export const ALL_ACTIONS_TITLE = 'All actions…';

/** Where the menu opens: its top-left corner, and the top of what it is anchored to, for flipping above. */
export interface MenuAnchor {
  readonly x: number;
  readonly y: number;
  /** The anchor's top edge: when the menu would overflow below, its bottom sits here. Defaults to `y`. */
  readonly top?: number;
}

export interface VerbMenuOptions {
  /** The command list (`commands()`); passed in, so this module stays below the registry. */
  readonly registered: readonly Command[];
  /** Opens the palette on its actions list (`'>'`): the "All actions…" row. */
  readonly allActions: () => void;
  /**
   * Rows to show in place of the selection's verbs (Copy as): the first has focus, so Enter runs it.
   * Each row's command is run with the `ctx` the menu was opened with.
   */
  readonly rows?: readonly VerbMenuRow[];
  /** What the menu is for, as a screen reader announces it, when `rows` are given ("Copy as"). */
  readonly label?: string;
  /** List the verb bar's verbs after the operations: the menu Enter opens on a part. */
  readonly withBarVerbs?: boolean;
}

/** One row of the menu, as built: the command it runs (null for "All actions…") and its chord. */
export interface VerbMenuRow {
  readonly command: Command | null;
  readonly title: string;
  /** The chord as a registry spec (`Mod+C`), or undefined. */
  readonly chord?: string;
  /** Run in place of the command's `run` (a row that opens a second menu); the row's `command` is then null. */
  readonly run?: () => void | Promise<void>;
  /** Text the menu tells and does nothing with (why a file is the kind it is): `aria-disabled`, never run, never first focus. */
  readonly note?: boolean;
  /** Quiet text at the row's end, where a chord goes (the tier and where a signal was seen). */
  readonly detail?: string;
  /** `data-row-key` for a row with no command. */
  readonly key?: string;
}

/** A verb of the bar and the operation of the menu that does the same thing. */
const BAR_EQUIVALENT: Readonly<Record<string, string>> = {
  'cursor.tick': 'op.toggle-task',
  'cursor.source': 'view.jump-to-source',
  'cursor.copy': 'op.copy-source',
};

/**
 * The rows the menu shows for `ctx`: the selection's verbs (`menuVerbs`, the one written order), the first
 * seven, each with its chord (`Mod+C` for the default copy verb, else the command's own key; `Mod+Shift+C`
 * opens Copy as and is not a verb's); then "All actions…" when an operation applies that the rows do not show.
 */
export function verbMenuRows(ctx: AppContext, registered: readonly Command[], withBarVerbs = false): VerbMenuRow[] {
  const verbs = menuVerbs(ctx, registered);
  const shown = verbs.slice(0, MENU_VERB_LIMIT);
  const copyId = copyDefault(ctx, registered)?.id;
  const rows: VerbMenuRow[] = shown.map((command) => {
    const detail = command.detail?.(ctx) ?? null;
    return {
      command,
      title: command.title,
      chord: command.id === copyId ? COPY_CHORD : shownChord(command),
      ...(detail === null ? {} : { detail }),
    };
  });
  if (rows.length === 0) return rows;
  // Opened from the keyboard on a part, the verb bar's own verbs follow, so the menu names every verb the bar does.
  for (const [id, , only] of withBarVerbs ? BAR_VERBS : []) {
    const command = registered.find((c) => c.id === id);
    if (id === 'cursor.menu' || !command || shownChord(command) === undefined || !command.when(ctx) || (only === 'section' && ctx.selection.kind !== 'section')) continue;
    if (rows.some((r) => r.command?.id === id)) continue;
    // The operation that does what the bar's verb does is that verb's row: it shows the bar's key.
    const same = rows.findIndex((r) => r.command?.id === BAR_EQUIVALENT[id]);
    if (same >= 0) {
      if (rows[same]!.command?.id !== copyId) rows[same] = { ...rows[same]!, chord: shownChord(command) };
      continue;
    }
    rows.push({ command, title: command.title, chord: shownChord(command) });
  }
  const shownIds = new Set(shown.map((c) => c.id));
  // An operation (`op.*`, `fromOperation`'s ids) that applies and is not on a row: the palette lists it.
  const more =
    verbs.length > shown.length ||
    registered.some((c) => c.id.startsWith('op.') && !shownIds.has(c.id) && c.when(ctx));
  if (more) rows.push({ command: null, title: ALL_ACTIONS_TITLE });
  return rows;
}

const BLOCK_NAMES: Readonly<Record<string, string>> = {
  paragraph: 'Paragraph',
  blockquote: 'Quotation',
  list: 'List',
  listItem: 'List item',
  htmlBlock: 'HTML block',
  thematicBreak: 'Rule',
  mathBlock: 'Formula',
  footnoteDefinition: 'Footnote',
  frontmatter: 'Frontmatter',
  link: 'Link',
  image: 'Image',
  code: 'Inline code',
  emphasis: 'Emphasis',
  strong: 'Strong text',
  mathInline: 'Formula',
};

function headingText(ctx: AppContext, start: number, end: number): string {
  const article = ctx.renderedPage?.()?.article;
  const el = article?.querySelector(`[data-marxy-s="${start}"][data-marxy-e="${end}"]`);
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** What the menu is for, as a screen reader announces it: "Code block, json", "Table", "Section: Install". */
export function verbMenuLabel(ctx: AppContext): string {
  const sel = ctx.selection;
  const kind = verbKindIn(ctx);
  if (sel.kind === 'text') return 'Selected text';
  if (sel.kind === 'document') return 'Document';
  if (sel.kind === 'section') {
    const name = headingText(ctx, sel.heading.src.start, sel.heading.src.end);
    return name ? `Section: ${name}` : 'Section';
  }
  if (sel.kind !== 'node') return 'Actions';
  const node = sel.node;
  if (kind === 'section') {
    const name = headingText(ctx, node.src.start, node.src.end);
    return name ? `Section: ${name}` : 'Section';
  }
  if (kind === 'code' && node.type === 'codeBlock') return node.lang ? `Code block, ${node.lang}` : 'Code block';
  if (kind === 'table') return 'Table';
  if (kind === 'task') return 'Task';
  return BLOCK_NAMES[node.type] ?? 'Selection';
}

/** `Mod+Shift+C` as `aria-keyshortcuts` spells it on this platform: `Meta+Shift+C`. */
export function ariaShortcut(spec: string, mac: boolean): string {
  return spec
    .split('+')
    .map((part) => (part === 'Mod' ? (mac ? 'Meta' : 'Control') : part === 'Ctrl' ? 'Control' : part.length === 1 ? part.toUpperCase() : part))
    .join('+');
}

interface OpenMenu {
  readonly el: HTMLElement;
  readonly items: readonly HTMLElement[];
  readonly rows: readonly VerbMenuRow[];
  readonly returnFocus: Element | null;
  active: number;
  readonly teardown: () => void;
}

let current: OpenMenu | null = null;
let lastAnchor: MenuAnchor | null = null;
let rowAnchor: MenuAnchor | null = null;

/** While a row's command starts, where its menu was, so a command that opens a second menu opens it there; else null. */
export function verbMenuRowAnchor(): MenuAnchor | null {
  return rowAnchor;
}

/** Whether the menu is up (it exists in the DOM only then). */
export function verbMenuIsOpen(): boolean {
  return current !== null;
}

/** Remove the menu and return focus where it was. Keeps the selection. */
export function closeVerbMenu(): void {
  const menu = current;
  if (!menu) return;
  current = null;
  menu.teardown();
  menu.el.remove();
  const back = menu.returnFocus;
  if (back instanceof HTMLElement && back.isConnected && back !== document.body) back.focus({ preventScroll: true });
  else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

function focusRow(menu: OpenMenu, index: number): void {
  const n = menu.items.length;
  if (n === 0) return;
  menu.active = ((index % n) + n) % n;
  menu.items.forEach((item, i) => item.setAttribute('tabindex', i === menu.active ? '0' : '-1'));
  menu.items[menu.active]!.focus({ preventScroll: true });
}

function runRow(ctx: AppContext, opts: VerbMenuOptions, row: VerbMenuRow): void {
  if (row.note) return;
  closeVerbMenu();
  if (row.run) {
    void row.run();
    return;
  }
  if (row.command === null) {
    opts.allActions();
    return;
  }
  rowAnchor = lastAnchor;
  try {
    void row.command.run(ctx);
  } finally {
    rowAnchor = null;
  }
}

/** Place `el` below and right of the anchor, flipped above or left when it would leave the viewport. */
function place(el: HTMLElement, at: MenuAnchor): void {
  const margin = 4;
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = document.documentElement.clientHeight || window.innerHeight;
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  let x = at.x;
  let y = at.y;
  if (x + w > vw - margin) x = at.x - w;
  if (y + h > vh - margin) y = (at.top ?? at.y) - h;
  x = Math.max(margin, Math.min(x, vw - w - margin));
  y = Math.max(margin, Math.min(y, vh - h - margin));
  el.style.left = `${Math.round(x)}px`;
  el.style.top = `${Math.round(y)}px`;
}

/**
 * Open the menu for the selection in `ctx` at `at` (viewport coordinates). Does nothing, and returns
 * false, when no verb applies. Opening again replaces an open menu.
 */
export function openVerbMenu(at: MenuAnchor, ctx: AppContext, opts: VerbMenuOptions): boolean {
  const returnFocus = current?.returnFocus ?? document.activeElement;
  closeVerbMenu();
  const rows = opts.rows ?? verbMenuRows(ctx, opts.registered, opts.withBarVerbs === true);
  if (rows.length === 0) return false;
  lastAnchor = at;
  const mac = isMac();

  const el = document.createElement('div');
  el.className = 'marxy-verb-menu marxy-surface';
  el.setAttribute('role', 'menu');
  el.setAttribute('aria-label', opts.rows ? (opts.label ?? 'Actions') : verbMenuLabel(ctx));
  el.setAttribute('aria-orientation', 'vertical');
  const items: HTMLElement[] = [];
  rows.forEach((row, i) => {
    const item = document.createElement('div');
    item.className = 'marxy-verb-menu-item marxy-menu-row';
    item.setAttribute('role', 'menuitem');
    item.setAttribute('tabindex', '-1');
    item.dataset.rowKey = row.command?.id ?? row.key ?? 'palette.all-actions';
    if (row.note) item.setAttribute('aria-disabled', 'true');
    const title = document.createElement('span');
    title.className = 'marxy-verb-menu-title';
    title.textContent = row.title;
    item.appendChild(title);
    if (row.chord !== undefined) {
      const key = document.createElement('span');
      key.className = 'marxy-verb-menu-key marxy-menu-key';
      key.setAttribute('aria-hidden', 'true');
      key.textContent = keyLabel(row.chord, mac);
      item.appendChild(key);
      item.setAttribute('aria-keyshortcuts', ariaShortcut(row.chord, mac));
    }
    if (row.detail !== undefined) {
      const detail = document.createElement('span');
      detail.className = 'marxy-verb-menu-key marxy-menu-key';
      detail.textContent = row.detail;
      item.appendChild(detail);
    }
    item.addEventListener('mousemove', () => {
      if (current && current.active !== i) focusRow(current, i);
    });
    item.addEventListener('click', (ev) => {
      ev.preventDefault();
      runRow(ctx, opts, row);
    });
    items.push(item);
    el.appendChild(item);
  });
  // A press inside the menu must not take the reader's selection (or the focus) away before a row runs.
  el.addEventListener('mousedown', (ev) => ev.preventDefault());

  const onKey = (ev: KeyboardEvent): void => {
    const menu = current;
    if (!menu) return;
    switch (ev.key) {
      case 'ArrowDown':
        focusRow(menu, menu.active + 1);
        break;
      case 'ArrowUp':
        focusRow(menu, menu.active - 1);
        break;
      case 'Home':
        focusRow(menu, 0);
        break;
      case 'End':
        focusRow(menu, menu.items.length - 1);
        break;
      case 'Enter':
      case ' ':
        runRow(ctx, opts, menu.rows[menu.active]!);
        break;
      case 'Escape':
      case 'Tab':
        closeVerbMenu();
        break;
      case 'Shift':
      case 'Control':
      case 'Alt':
      case 'Meta':
        // A chord is being built (Mod, then P): the menu waits for its last key.
        return;
      default:
        // Not the menu's key (Mod+P, Mod+S, Mod+Z, Mod+C…): the menu closes and the key goes on to do its
        // work, as it would with no menu up.
        closeVerbMenu();
        return;
    }
    // The menu's own keys are the menu's alone: the registry's Escape (`selection.clear`) and Enter (the
    // opener) must not also fire.
    ev.stopPropagation();
    ev.preventDefault();
  };
  const onPointerDown = (ev: Event): void => {
    if (ev.target instanceof Node && el.contains(ev.target)) return;
    closeVerbMenu();
  };
  const onScroll = (ev: Event): void => {
    if (ev.target instanceof Node && el.contains(ev.target)) return;
    closeVerbMenu();
  };
  const onBlur = (): void => closeVerbMenu();
  window.addEventListener('keydown', onKey, true);
  document.addEventListener('mousedown', onPointerDown, true);
  document.addEventListener('scroll', onScroll, true);
  window.addEventListener('wheel', onScroll, { capture: true, passive: true });
  window.addEventListener('resize', onBlur);
  window.addEventListener('blur', onBlur);
  const teardown = (): void => {
    window.removeEventListener('keydown', onKey, true);
    document.removeEventListener('mousedown', onPointerDown, true);
    document.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('wheel', onScroll, { capture: true });
    window.removeEventListener('resize', onBlur);
    window.removeEventListener('blur', onBlur);
  };

  document.body.appendChild(el);
  place(el, at);
  current = { el, items, rows, returnFocus, active: 0, teardown };
  focusRow(current, Math.max(0, rows.findIndex((row) => !row.note)));
  return true;
}
