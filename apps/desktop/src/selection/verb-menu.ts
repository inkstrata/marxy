// The verb menu: the one click surface for operations. Summoned by right-click (Ctrl-click
// on a Mac), the context-menu key or Shift+F10 (the right-click's owner, menu/context.ts, which also keeps WebKit's menu
// off this one), or Enter on a selection (`bind.ts`); it
// lists the selection's verbs in the order `verbs.ts` writes, each with its chord. Built on open and
// removed on close: at rest nothing of it is in the DOM.
//
// Every menu has one shape (`shapeMenu`): a head that names what it acts on; its rows in groups, always in one order
// (`MENU_GROUPS`), a rule between two groups; a row whose command cannot run now left out, never drawn grey; at most
// `MENU_ROW_LIMIT` rows, the rows a surface marks as able to wait moving behind "All actions…" first (the Line, where
// those rows are commands it lists; else a second menu of them). A menu opened by a
// row of another (Copy as…, Read as…, Sort by…) opens in that one's place, its head led by a back mark, and ← or
// Backspace goes back to it.

import type { AppContext, Command } from '../commands/registry.ts';
import { keyLabel } from '../palette/commands.ts';
import { composing, mayAct } from '../keys/event.ts';
import { layerOver } from '../keys/owner.ts';
import { COPY_CHORD, keymapOf, type Keymap } from '../keys/keymap.ts';
import { BAR_VERBS, VERB_ROWS, copyDefault, menuVerbs, verbKindIn } from './verbs.ts';
import { isMac } from '../platform.ts';
import { linkName, selectedLinkUrl } from './link-address.ts';

/** At most this many of the page's operations; "All actions…" follows when more apply. */
export const MENU_VERB_LIMIT = 7;

/** At most this many rows in any menu, its head and rules not counted, "All actions…" counted. */
export const MENU_ROW_LIMIT = 12;

export const ALL_ACTIONS_TITLE = 'All actions…';

/**
 * Where a row sits, in the one order every menu keeps: the parts of what was clicked, to show one (a foot's tables); what a click or Enter does, then the thing's own verbs; the same
 * thing opened somewhere else; what can be taken out; where else it is; what writes (to the document, a setting, the
 * disk); the surface's own arrangement. "All actions…" always comes last, alone.
 */
export type MenuGroup = 'parts' | 'do' | 'elsewhere' | 'copy' | 'find' | 'change' | 'view';

export const MENU_GROUPS: readonly MenuGroup[] = ['parts', 'do', 'elsewhere', 'copy', 'find', 'change', 'view'];

/** The back mark that leads a second menu's head. */
export const BACK_MARK = '‹';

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
  /** Opens the palette on its actions list (`'>'`): the "All actions…" row. Without it, that row lists only the rows that wait. */
  readonly allActions?: () => void;
  /**
   * Rows to show in place of the selection's verbs (Copy as): the first has focus, so Enter runs it.
   * Each row's command is run with the `ctx` the menu was opened with.
   */
  readonly rows?: readonly VerbMenuRow[];
  /** What the menu is for, as a screen reader announces it, when `rows` are given ("Copy as"). */
  readonly label?: string;
  /** Called when a row of this menu, or of a second menu a row of it opened, has run and no menu is up (the Line closes). */
  readonly ran?: () => void;
  /** List the verb bar's verbs after the operations: the page's menu, from Enter or a right-click. */
  readonly withBarVerbs?: boolean;
  /** Where the page's rows read their chords (`AppHandle.keymap()`); by default the keymap of `registered`. */
  readonly keymap?: Keymap;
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
  /** Its group; a row without one is in `do`. */
  readonly group?: MenuGroup;
  /** It may move behind "All actions…" when the menu has more than `MENU_ROW_LIMIT` rows; never a `do` row. */
  readonly wait?: boolean;
}

/** The "All actions…" row: no command, nothing of its own to run, and not a note. */
export function isAllActionsRow(row: VerbMenuRow): boolean {
  return row.command === null && row.run === undefined && row.note !== true;
}

/** A menu as it is drawn: its groups in order, "All actions…" alone in the last when it is there, and the rows behind it. */
export interface ShapedMenu {
  readonly groups: readonly (readonly VerbMenuRow[])[];
  /** The rows that moved behind "All actions…" to keep the menu to `MENU_ROW_LIMIT`, in the order they had. */
  readonly waiting: readonly VerbMenuRow[];
}

/**
 * The menu's shape for `rows` in `ctx`: a row whose command cannot run is left out; the rest fall into their groups, in
 * `MENU_GROUPS` order and their own order within one; past `MENU_ROW_LIMIT` rows, those marked `wait` go behind "All
 * actions…", from the end of the menu up (the last group's first), until it fits or none is left. A `do` row never goes.
 */
export function shapeMenu(rows: readonly VerbMenuRow[], ctx: AppContext): ShapedMenu {
  let all: VerbMenuRow | null = null;
  const kept: VerbMenuRow[] = [];
  for (const row of rows) {
    if (isAllActionsRow(row)) all ??= row;
    else if (row.command === null || row.command.when(ctx)) kept.push(row);
  }
  // In the groups' order; rows of one group keep the order the surface wrote them in.
  const ordered = MENU_GROUPS.flatMap((group) => kept.filter((row) => (row.group ?? 'do') === group));
  // From the end of the menu up, each row that can wait goes, until the menu fits ("All actions…" counted once it is there).
  const moved = new Set<number>();
  const count = (): number => ordered.length - moved.size + (all !== null || moved.size > 0 ? 1 : 0);
  for (let i = ordered.length - 1; i >= 0 && count() > MENU_ROW_LIMIT; i--) {
    if (ordered[i]!.wait === true && (ordered[i]!.group ?? 'do') !== 'do') moved.add(i);
  }
  const waiting = ordered.filter((_, i) => moved.has(i));
  const groups: VerbMenuRow[][] = [];
  for (const group of MENU_GROUPS) {
    const these = ordered.filter((row, i) => !moved.has(i) && (row.group ?? 'do') === group);
    if (these.length > 0) groups.push(these);
  }
  if (all !== null || waiting.length > 0) groups.push([all ?? { command: null, title: ALL_ACTIONS_TITLE }]);
  return { groups, waiting };
}

/**
 * A head names what the menu acts on in one line: a path is cut in its middle, never at its end
 * (`D:/Dev/…/notes.md`), so the file's name always shows. Anything else is left whole for the line to end in an ellipsis.
 */
export function menuHead(label: string, max = 40): string {
  if (label.length <= max || !/[\\/]/.test(label)) return label;
  const sep = label.includes('\\') && !label.includes('/') ? '\\' : '/';
  const parts = label.split(sep);
  const last = parts.at(-1) ?? label;
  for (let keep = parts.length - 2; keep >= 1; keep--) {
    const cut = [...parts.slice(0, keep), '…', last].join(sep);
    if (cut.length <= max) return cut;
  }
  return `…${sep}${last}`;
}

/** A verb of the bar and the operation of the menu that does the same thing. */
const BAR_EQUIVALENT: Readonly<Record<string, string>> = {
  'cursor.tick': 'op.toggle-task',
  'cursor.source': 'view.jump-to-source',
  'cursor.copy': 'op.copy-source',
};

/** The command that opens Copy as: a row of the page's menu after its copy verbs, so the second menu opens in its place. */
const COPY_AS_ID = 'copy-as.menu';

/** A page verb's row: the menu's words for it, its group and whether it can wait (`VERB_ROWS`), and its chord. */
function verbRow(command: Command, chord: string | undefined, ctx: AppContext): VerbMenuRow {
  const shape = VERB_ROWS[command.id];
  const detail = command.detail?.(ctx) ?? null;
  return {
    command,
    title: shape?.words ?? command.title,
    chord,
    ...(shape === undefined ? {} : { group: shape.group }),
    ...(shape?.wait === true ? { wait: true } : {}),
    ...(detail === null ? {} : { detail }),
  };
}

/**
 * The rows the page's menu shows for `ctx`: the selection's verbs (`menuVerbs`, the one written order), the first
 * seven, each with its chord from the keymap (`Mod+C` for the default copy verb, else the command's own; `Mod+Shift+C`
 * opens Copy as, which follows them when it applies); then the verb bar's verbs and *Print…*, when `withBarVerbs`; then "All
 * actions…" when an operation applies that the rows do not show. The menu groups them (`shapeMenu`, `VERB_ROWS`).
 */
export function verbMenuRows(ctx: AppContext, registered: readonly Command[], withBarVerbs = false, keymap: Keymap = keymapOf(registered)): VerbMenuRow[] {
  const verbs = menuVerbs(ctx, registered);
  const shown = verbs.slice(0, MENU_VERB_LIMIT);
  const copyId = copyDefault(ctx, registered)?.id;
  const rows: VerbMenuRow[] = shown.map((command) => verbRow(command, command.id === copyId ? COPY_CHORD : keymap.shown(command.id), ctx));
  if (rows.length === 0) return rows;
  const copyAs = registered.find((c) => c.id === COPY_AS_ID);
  if (copyAs?.when(ctx)) rows.push(verbRow(copyAs, keymap.shown(COPY_AS_ID), ctx));
  // The verb bar's own verbs follow, so the menu names every verb the bar does.
  for (const [id, , only] of withBarVerbs ? BAR_VERBS : []) {
    const command = registered.find((c) => c.id === id);
    if (id === 'cursor.menu' || !command || keymap.shown(id) === undefined || !command.when(ctx) || (only === 'section' && ctx.selection.kind !== 'section')) continue;
    if (rows.some((r) => r.command?.id === id)) continue;
    // The operation that does what the bar's verb does is that verb's row: it shows the bar's key.
    const same = rows.findIndex((r) => r.command?.id === BAR_EQUIVALENT[id]);
    if (same >= 0) {
      if (rows[same]!.command?.id !== copyId) rows[same] = { ...rows[same]!, chord: keymap.shown(id) };
      continue;
    }
    rows.push(verbRow(command, keymap.shown(id), ctx));
  }
  // Of the page, not of the part, so last of what copies; not beside a drag's words, which it would seem to print alone.
  const print = withBarVerbs && ctx.selection.kind !== 'text' ? registered.find((c) => c.id === 'document.print') : undefined;
  if (print?.when(ctx)) rows.push(verbRow(print, keymap.shown(print.id), ctx));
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

/** What the menu acts on, in its head and as a screen reader announces it: "Code block, json", "Table", "Section · Install", a link's target. */
export function verbMenuLabel(ctx: AppContext): string {
  const sel = ctx.selection;
  const kind = verbKindIn(ctx);
  if (sel.kind === 'text') return 'Selected text';
  if (sel.kind === 'document') return 'Document';
  if (sel.kind === 'section') {
    const name = headingText(ctx, sel.heading.src.start, sel.heading.src.end);
    return name ? `Section · ${name}` : 'Section';
  }
  if (sel.kind !== 'node') return 'Actions';
  const node = sel.node;
  if (kind === 'section') {
    const name = headingText(ctx, node.src.start, node.src.end);
    return name ? `Section · ${name}` : 'Section';
  }
  if (kind === 'code' && node.type === 'codeBlock') return node.lang ? `Code block, ${node.lang}` : 'Code block';
  if (kind === 'table') return 'Table';
  if (kind === 'task') return 'Task';
  const url = selectedLinkUrl(sel);
  if (url !== null) return linkName(url);
  return BLOCK_NAMES[node.type] ?? 'Selection';
}

/** `Mod+Shift+C` as `aria-keyshortcuts` spells it on this platform: `Meta+Shift+C`. */
export function ariaShortcut(spec: string, mac: boolean): string {
  return spec
    .split('+')
    .map((part) => (part === 'Mod' ? (mac ? 'Meta' : 'Control') : part === 'Ctrl' ? 'Control' : part.length === 1 ? part.toUpperCase() : part))
    .join('+');
}

/** A menu a row of which opened the one now up: what ← and Backspace go back to. */
interface Parent {
  readonly at: MenuAnchor;
  readonly ctx: AppContext;
  readonly opts: VerbMenuOptions;
  /** Where the parent itself was placed: its second menu opens at the same corner. */
  readonly corner: MenuAnchor;
  readonly back: Parent | null;
  readonly returnFocus: Element | null;
}

interface OpenMenu {
  readonly el: HTMLElement;
  readonly items: readonly HTMLElement[];
  readonly rows: readonly VerbMenuRow[];
  readonly returnFocus: Element | null;
  readonly at: MenuAnchor;
  readonly ctx: AppContext;
  readonly opts: VerbMenuOptions;
  readonly back: Parent | null;
  active: number;
  readonly teardown: () => void;
}

let current: OpenMenu | null = null;
let lastAnchor: MenuAnchor | null = null;
let rowAnchor: MenuAnchor | null = null;
/**
 * While a row runs, the menu it was a row of: a menu opened before the row's work settles (Copy as… reads a setting
 * first) is that menu's second, in its place. The reader's next key or press ends it, so a menu they open themselves
 * meanwhile is a menu of its own.
 */
let pending: { readonly parent: Parent; readonly off: () => void } | null = null;

function endPending(): void {
  const was = pending;
  pending = null;
  was?.off();
}

function startPending(parent: Parent): { readonly parent: Parent; readonly off: () => void } {
  endPending();
  const onInput = (): void => endPending();
  // Added after the key or press that ran the row has been heard, so only the next one ends it.
  window.addEventListener('keydown', onInput, true);
  window.addEventListener('pointerdown', onInput, true);
  const started = {
    parent,
    off: () => {
      window.removeEventListener('keydown', onInput, true);
      window.removeEventListener('pointerdown', onInput, true);
    },
  };
  pending = started;
  return started;
}

/** While a row's command starts, where its menu was, so a command that opens a second menu opens it there; else null. */
export function verbMenuRowAnchor(): MenuAnchor | null {
  return rowAnchor;
}

/** Whether the menu is up (it exists in the DOM only then). */
export function verbMenuIsOpen(): boolean {
  return current !== null;
}

/** Whether the menu up is a second menu, with a way back. */
export function verbMenuHasBack(): boolean {
  return current?.back != null;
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

/** What a second menu opened from `menu` goes back to. */
function parentOf(menu: OpenMenu): Parent {
  const box = menu.el.getBoundingClientRect();
  return {
    at: menu.at,
    ctx: menu.ctx,
    opts: menu.opts,
    corner: { x: Math.round(box.left), y: Math.round(box.top) },
    back: menu.back,
    returnFocus: menu.returnFocus,
  };
}

/** ← or Backspace in a second menu: the menu it came from, again, where it was. */
function goBack(): void {
  const parent = current?.back;
  if (!parent) return;
  closeVerbMenu();
  show(parent.at, parent.ctx, parent.opts, parent.back, parent.returnFocus);
}

/** What follows a row that ran: the menu's own `ran`, else that of the menu it was opened from. */
function ranOf(menu: Pick<Parent, 'opts' | 'back'>): (() => void) | undefined {
  return menu.opts.ran ?? (menu.back ? ranOf(menu.back) : undefined);
}

function runRow(row: VerbMenuRow, waiting: readonly VerbMenuRow[]): void {
  const menu = current;
  if (row.note || !menu) return;
  const parent = parentOf(menu);
  const { ctx, opts } = menu;
  // "All actions…" is the Line on its actions when the menu has one and every row that waited is a command the Line
  // lists; otherwise it lists the rows that waited, in this menu's place.
  if (isAllActionsRow(row) && waiting.length > 0 && (!opts.allActions || waiting.some((r) => r.command === null))) {
    closeVerbMenu();
    const rows = opts.allActions ? [...waiting.map((r) => ({ ...r, wait: false })), { command: null, title: ALL_ACTIONS_TITLE }] : waiting;
    show(parent.corner, ctx, { registered: [], rows, label: 'All actions', ...(opts.allActions ? { allActions: opts.allActions } : {}) }, parent, parent.returnFocus);
    return;
  }
  closeVerbMenu();
  if (isAllActionsRow(row)) {
    opts.allActions?.();
    return;
  }
  const started = startPending(parent);
  const settle = (): void => {
    if (pending === started) endPending();
  };
  rowAnchor = lastAnchor;
  try {
    void Promise.resolve(row.run ? row.run() : row.command?.run(ctx)).finally(settle);
    if (current === null) ranOf(parent)?.();
  } catch (err) {
    settle();
    throw err;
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
 * false, when no verb applies. Opening again replaces an open menu. Opened by a row of another menu, while that row
 * runs, it opens in that menu's place as its second menu.
 */
export function openVerbMenu(at: MenuAnchor, ctx: AppContext, opts: VerbMenuOptions): boolean {
  const parent = pending?.parent ?? null;
  endPending();
  if (parent) return show(parent.corner, ctx, opts, parent, parent.returnFocus);
  return show(at, ctx, opts, null, current?.returnFocus ?? document.activeElement);
}

function show(at: MenuAnchor, ctx: AppContext, opts: VerbMenuOptions, back: Parent | null, returnFocus: Element | null): boolean {
  closeVerbMenu();
  const given = opts.rows ?? verbMenuRows(ctx, opts.registered, opts.withBarVerbs === true, opts.keymap);
  const { groups, waiting } = shapeMenu(given, ctx);
  const rows = groups.flat();
  if (rows.length === 0) return false;
  lastAnchor = at;
  const mac = isMac();
  const label = opts.rows ? opts.label : verbMenuLabel(ctx);

  const el = document.createElement('div');
  el.className = 'marxy-verb-menu marxy-surface';
  el.setAttribute('role', 'menu');
  el.setAttribute('aria-label', label ?? 'Actions');
  el.setAttribute('aria-orientation', 'vertical');
  if (label !== undefined || back) {
    // The head names what the menu acts on; it is not a row, and the arrows never land on it. A second menu's head is
    // the way back.
    const head = document.createElement('div');
    head.className = 'marxy-verb-menu-head';
    head.setAttribute('aria-hidden', 'true');
    head.textContent = back ? `${BACK_MARK} ${label ?? 'Back'}` : menuHead(label ?? '');
    if (back) {
      head.classList.add('marxy-verb-menu-back');
      head.addEventListener('click', (ev) => {
        ev.preventDefault();
        goBack();
      });
    }
    el.appendChild(head);
  }
  const items: HTMLElement[] = [];
  groups.forEach((group, g) => {
    if (g > 0) {
      const rule = document.createElement('div');
      rule.className = 'marxy-verb-menu-rule';
      rule.setAttribute('role', 'separator');
      el.appendChild(rule);
    }
    for (const row of group) {
      const i = items.length;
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
        runRow(row, waiting);
      });
      items.push(item);
      el.appendChild(item);
    }
  });
  // A press inside the menu must not take the reader's selection (or the focus) away before a row runs.
  el.addEventListener('mousedown', (ev) => ev.preventDefault());

  const onKey = (ev: KeyboardEvent): void => {
    if (composing(ev)) return;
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
        // Held, Enter would run the row again and again (Copy code, once per repeat): it runs once.
        if (mayAct(ev, { modifiers: true })) runRow(menu.rows[menu.active]!, waiting);
        break;
      case 'ArrowLeft':
      case 'Backspace':
        // Back to the first menu from a second; in a first menu, not the menu's key.
        if (!menu.back) {
          closeVerbMenu();
          return;
        }
        goBack();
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

  // Inside the dialog that is up, if one is: beside a modal one the menu would be drawn under it and could not be pressed,
  // and the look at hand, which is not modal, closes at a press outside it.
  (layerOver() ?? document.body).appendChild(el);
  place(el, at);
  current = { el, items, rows, returnFocus, at, ctx, opts, back, active: 0, teardown };
  focusRow(current, Math.max(0, rows.findIndex((row) => !row.note)));
  return true;
}
