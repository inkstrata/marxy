// The derived transcript view's page half: a `.jsonl` agent session, in Read, as the conversation it
// records. Rendered (`view/rendered-view.ts`) mounts it in the pane's article in place of a page, loaded on demand: nothing
// on the way to first text imports this module.
//
// What it promises:
// - **It never writes** (commitment 3). The tree is core's `jsonl-transcript` deriver over the store's
//   bytes; folds, filters and the selected turn are view state; no derived range reaches a splice. The app's own selection
//   never resolves inside it (`selection/view.ts` leaves `[data-marxy-derived]` alone), so no registered operation is
//   offered on what it shows: its menus hold only verbs that read (Copy, Copy as, Source lines, Jump to source).
// - **Nothing hidden silently** (commitment 4). The view opens with one line saying what it was derived from and what it
//   left out, each count unfolding to its lines by record type, each line a Jump to source. A bidi control, a zero-width
//   character and an ESC are their markers; a replacement character Marxy made is marked apart from one the file holds.
//   A filter leaves one line where each run of turns it hides was, saying how many.
// - **First text never waits for the whole file** (commitment 5). The first slice of lines is derived and its turns drawn
//   in the task that mounts the view; the rest is derived and drawn a few milliseconds a slice, the loop given back
//   between slices. `state().firstPaint` records how far the deriver had read when the first rows were painted.
import type { DerivedAttached, DerivedThinking, DerivedTool, DerivedTranscript, DerivedTurn, TranscriptPending, TranscriptUnreadable } from '@marxy/core/src/contracts/derived.ts';
import { createTranscriptDeriver, lineOfByte, lineStartOf, type TranscriptDeriver } from '@marxy/core/src/derive/jsonl-transcript.ts';
import {
  attachedBodyHtml,
  attachedPrompt,
  countsOf,
  headHtml,
  rowHtml,
  sourceLinesOf,
  thinkingBodyHtml,
  toolBodyHtml,
  toolName,
  toolOutput,
  turnText,
  unreadableBodyHtml,
  userPrompts,
  type TranscriptRow,
} from '@marxy/core/src/derive/transcript-html.ts';
import { appHandle } from '../commands/app-handle.ts';
import { writeCopy } from '../commands/copy-write.ts';
import { applyInvisibleMarkers } from '../render/invisibles-dom.ts';
import { applyLinkDestinations } from '../render/link-dest.ts';
import type { Block, BlockList } from '../render/post.ts';
import { buildAppContext } from '../selection/bind.ts';
import { closeVerbMenu, openVerbMenu, type MenuAnchor, type VerbMenuRow } from '../selection/verb-menu.ts';
import { isMac } from '../platform.ts';
import type { Keymap } from '../keys/keymap.ts';
import type { ContextMenu, ContextMenus } from '../menu/context.ts';
import { canAsk, CWD, LEADS, type NearNames } from '../names/marks.ts';
import { NAME, tellNames } from '../names/written.ts';
import { keyLabel } from '../palette/commands.ts';
import { plural } from '../frame/dom.ts';
import { yieldToMain } from '../scheduler/index.ts';
import { composing } from '../keys/event.ts';

/** The root's attribute (scripts/registry.json): the deriver that made the view. */
export const DERIVED_ATTRIBUTE = 'data-marxy-derived';
/** Bytes the first slice reads before anything is drawn: well over a screen of turns. */
const FIRST_SLICE_BYTES = 64 * 1024;
/** Rows drawn before the first frame, at least (fewer when the file has fewer). */
const FIRST_ROWS = 24;
/** Bytes each later slice reads. */
const SLICE_BYTES = 256 * 1024;
/** A slice of deriving and drawing holds the main thread about this long. */
const SLICE_MS = 8;
/** What a scroll brings near the screen is looked at this often: the names in it are asked about then. */
const LOOK_MS = 120;

/** Gives the loop back through the scheduler, the one owner of the yield. */
const yieldNow = (): Promise<void> => yieldToMain();

export type Only = 'you' | 'agent' | null;

/** What a session says about itself: its models, its times and its tokens. */
export type SessionFacts = ReturnType<TranscriptDeriver['facts']>;

export interface TranscriptState {
  readonly done: boolean;
  /** Slices the deriver has read so far, and the bytes and lines. */
  readonly slices: number;
  readonly bytesRead: number;
  readonly bytes: number;
  readonly lines: number;
  /** Rows on the page and current, and rows in the tree. */
  readonly rows: number;
  /** Row elements made since the view was mounted: an append adds the rows it brings, not the file's. */
  readonly drawn: number;
  readonly treeRows: number;
  /** When the first rows were painted: how far the deriver had read, and how long the mount had taken. */
  readonly firstPaint: { readonly slices: number; readonly bytesRead: number; readonly rows: number; readonly ms: number; readonly at: number } | null;
  readonly only: Only;
  readonly toolsCollapsed: boolean;
  /** Turns a filter hides now, and tool units folded into run lines. */
  readonly hiddenTurns: number;
  readonly hiddenTools: number;
  /** The selected turn's index among the rows, or null. */
  readonly selected: number | null;
}

export interface TranscriptMountOptions {
  readonly article: HTMLElement;
  readonly bytes: Uint8Array;
  readonly path: string;
  /** Rows through this byte are drawn before the first frame (a place to land on). */
  readonly through?: number;
  /** The filters of the view this one replaces (a reload): kept, as the reader left them. */
  readonly carry?: { readonly only: Only; readonly toolsCollapsed: boolean };
  /** Rows were added: the view's block list and held place follow. */
  readonly onGrow: () => void;
  /** Has the names under `root` marked, as `near` says which of its parts are near the screen (names/marks.ts). */
  readonly names?: (root: HTMLElement, near: () => readonly HTMLElement[]) => NearNames | undefined;
  /** Leaves Read for Source with bytes `[start, end)` selected. */
  readonly jumpToSource: (start: number, end: number) => Promise<void>;
  /** Leaves Read for Source at the place the reader is. */
  readonly openSource: () => Promise<void>;
  /** Which chord runs which command: the chord of Open in Source, in the head line and the menu (none without it). */
  readonly keymap?: () => Keymap;
  /** The right-click's owner: the view gives its turns' menu there, and takes it back when destroyed. */
  readonly contextMenus?: () => ContextMenus;
}

export interface TranscriptView {
  readonly root: HTMLElement;
  readonly bytes: Uint8Array;
  readonly tree: DerivedTranscript;
  /** What the session says of itself, as far as it is read (`done`): for Metadata, never on the page. */
  facts(): SessionFacts;
  /** Every line of the file is read. */
  readonly done: boolean;
  /** The block list of what is on the page: each leaf, tool, thinking and row, at the start of its line. */
  blocks(): BlockList;
  /** Derives and draws every row through `byte`, now. */
  ensureThrough(byte: number): void;
  /** Resolves once the whole file is derived and drawn. */
  settled(): Promise<void>;
  /**
   * The file grew (an agent appended to its log): only the new lines are derived and drawn, in slices,
   * and the rows already on the page stay (the last, which the new lines may continue, is drawn again in place). False
   * when `next` is not an append of the bytes shown: the caller mounts the view again.
   */
  update(next: Uint8Array): boolean;
  setOnly(who: Only): void;
  setToolsCollapsed(on: boolean): void;
  selectTurn(index: number | null): void;
  copySelection(): Promise<void>;
  state(): TranscriptState;
  destroy(): void;
}

const views = new WeakMap<HTMLElement, TranscriptView>();

/** The transcript view mounted in `article`, if one is. */
export function transcriptIn(article: HTMLElement | null | undefined): TranscriptView | null {
  return article ? (views.get(article) ?? null) : null;
}

/**
 * The facts of a session no view shows (it opened in Source), read in slices that give the loop back; null when
 * `stopped` says the bytes are no longer the file's.
 */
export async function readSessionFacts(bytes: Uint8Array, stopped: () => boolean): Promise<SessionFacts | null> {
  const deriver = createTranscriptDeriver(bytes, '');
  while (!deriver.step(SLICE_BYTES)) {
    await yieldToMain('background');
    if (stopped()) return null;
  }
  return deriver.facts();
}

/** Text a reader sees, with what is only drawn left out: an invisible's label (its character is kept) and a link's destination. */
const DISPLAY_ONLY = '.marxy-invisible-glyph, .marxy-link-dest';

/** Mounts the view in `opts.article`, replacing what it held; the first rows are on the page when this returns. */
export function mountTranscript(opts: TranscriptMountOptions): TranscriptView {
  const { article, path } = opts;
  let bytes = opts.bytes;
  /** `rowEls[0, fresh)` are drawn from the tree as it is; the rest, after an append, are drawn again in their place. */
  let fresh = 0;
  let drawn = 0;
  let running = false;
  const lineOf = (byte: number): number => lineOfByte(tree, byte);
  const t0 = performance.now();
  const deriver: TranscriptDeriver = createTranscriptDeriver(bytes, path);
  const tree = deriver.tree;
  const root = document.createElement('div');
  root.setAttribute(DERIVED_ATTRIBUTE, 'jsonl-transcript');
  root.className = 'marxy-transcript';
  const head = document.createElement('div');
  head.className = 'marxy-transcript-header';
  root.append(head);
  /** The row elements in tree order, and the row each stands for. */
  const rowEls: HTMLElement[] = [];
  const rowOf = new WeakMap<HTMLElement, TranscriptRow>();
  /** The tool, thinking and attached nodes of a drawn row's folds, by element. */
  const foldOf = new WeakMap<HTMLElement, DerivedTool | DerivedThinking | DerivedAttached | TranscriptUnreadable | TranscriptPending>();
  const open = new WeakSet<DerivedTool | DerivedThinking | DerivedAttached>();
  let only: Only = opts.carry?.only ?? null;
  let toolsCollapsed = opts.carry?.toolsCollapsed ?? false;
  let selected: number | null = null;
  let closed = false;
  let firstPaint: TranscriptState['firstPaint'] = null;
  let headDone: boolean | null = null;
  let headCounts = '';
  let reading: Promise<void> = Promise.resolve();
  const template = document.createElement('template');

  function drawHead(): void {
    const counts = countsOf(tree);
    const key = `${deriver.done}:${counts.lines}:${counts.notShown}:${counts.unknown}:${counts.unreadable}`;
    if (key === headCounts) return;
    // A count unfolded stays unfolded as it grows.
    const openLists = [...head.querySelectorAll<HTMLElement>('.marxy-transcript-count[aria-expanded="true"]')].map((b) => b.dataset.marxyDropped);
    headCounts = key;
    headDone = deriver.done;
    template.innerHTML = headHtml(counts, { done: deriver.done, sourceKey: sourceKey(opts.keymap?.()) });
    head.replaceChildren(template.content);
    for (const which of openLists) toggleDropped(which ?? '', true);
  }

  /**
   * Draws the settled rows not yet current on the page (every row once the file is read), up to `deadline`: a row an
   * append made stale is replaced where it stands, a new one appended. Every flagged character of what is added is drawn
   * as its marker here, in the task that adds it (the render marks them already; this holds for anything it missed).
   */
  function drawRows(deadline = Number.POSITIVE_INFINITY): number {
    const upto = deriver.settled;
    const batch: TranscriptRow[] = [];
    let html = '';
    while (fresh + batch.length < upto) {
      const row = tree.children[fresh + batch.length]!;
      batch.push(row);
      html += rowHtml(row, bytes, { path, lineOf });
      if (performance.now() > deadline && batch.length >= 1) break;
    }
    if (batch.length === 0) {
      trimStale();
      return 0;
    }
    template.innerHTML = html;
    applyInvisibleMarkers(template.content);
    applyLinkDestinations(template.content);
    tellNames(template.content);
    const made = [...template.content.children] as HTMLElement[];
    for (let k = 0; k < made.length; k++) {
      const el = made[k]!;
      const row = batch[k]!;
      rowOf.set(el, row);
      if (row.type === 'turn') {
        // scale: one query inside one transcript turn's own children
        const folds = el.querySelectorAll<HTMLElement>(':scope > .marxy-tool, :scope > .marxy-thinking, :scope > .marxy-attached');
        const units = row.children.filter((c): c is DerivedTool | DerivedThinking | DerivedAttached => c.type !== 'derivedText');
        folds.forEach((f, i) => foldOf.set(f, units[i]!));
      } else if (row.type === 'unreadable') foldOf.set(el, row);
      const at = fresh + k;
      const stale = rowEls[at];
      if (stale) {
        if (selected === at) selected = null;
        stale.replaceWith(el);
        rowEls[at] = el;
      } else {
        root.append(el);
        rowEls.push(el);
      }
      drawn++;
    }
    fresh += batch.length;
    trimStale();
    if (only !== null || toolsCollapsed) markRuns();
    return batch.length;
  }

  /** Once the file is read, a stale row the tree no longer has (a pending line that became part of a turn) goes. */
  function trimStale(): void {
    if (!deriver.done || fresh < tree.children.length || rowEls.length <= fresh) return;
    for (const el of rowEls.splice(fresh)) el.remove();
    if (selected !== null && selected >= fresh) selected = null;
  }

  /** Derives and draws until `enough` says so or the file is read, without giving the loop back. */
  function readNow(enough: () => boolean): void {
    while (!deriver.done && !enough()) deriver.step(SLICE_BYTES);
    drawRows();
    drawHead();
  }

  async function readRest(): Promise<void> {
    running = true;
    try {
      await readOn();
    } finally {
      running = false;
    }
  }

  async function readOn(): Promise<void> {
    while (!closed && (!deriver.done || fresh < tree.children.length || rowEls.length > fresh)) {
      await yieldNow();
      if (closed) return;
      const deadline = performance.now() + SLICE_MS;
      let added = 0;
      while (!closed && performance.now() < deadline) {
        if (!deriver.done && fresh >= deriver.settled) deriver.step(SLICE_BYTES);
        added += drawRows(deadline);
        if (deriver.done && fresh >= tree.children.length) break;
      }
      drawHead();
      if (added > 0) opts.onGrow();
    }
    if (!closed && headDone !== true) drawHead();
  }

  // ---- the first screen, in this task ------------------------------------------------------------------------------------
  deriver.step(FIRST_SLICE_BYTES);
  readNow(() => deriver.settled >= FIRST_ROWS || (opts.through !== undefined && deriver.bytesRead > opts.through && deriver.settled > 0));
  if (only !== null) root.setAttribute('data-marxy-transcript-only', only);
  if (toolsCollapsed) root.setAttribute('data-marxy-transcript-tools', 'collapsed');
  article.replaceChildren(root);
  if (only !== null || toolsCollapsed) markRuns();
  requestAnimationFrame(() => {
    if (closed || firstPaint !== null) return;
    const at = performance.now();
    firstPaint = { slices: deriver.slices, bytesRead: deriver.bytesRead, rows: fresh, ms: at - t0, at };
    console.info(`marxy: transcript first paint after ${firstPaint.ms.toFixed(1)} ms, ${firstPaint.slices} of the deriver's slices, ${firstPaint.bytesRead} of ${bytes.length} bytes`);
  });
  reading = readRest();

  // ---- filters: Only you, Only assistant, Collapse tools -----------------------------------------------------------------

  /** A fold that holds a prompt you typed while the agent worked: it is yours, though it stands in the agent's turn. */
  const isYours = (el: Element): boolean => {
    const unit = foldOf.get(el as HTMLElement);
    return unit?.type === 'attached' && attachedPrompt(unit) !== null;
  };

  /**
   * The filters on the page: each turn or tool unit a filter hides is `hidden` (no rule of a theme is needed for it), and
   * one line stands where each run of them was, saying how many (the card's filters). *Only you* keeps your prompts in an
   * assistant's turn, after that line.
   */
  function markRuns(): void {
    for (const el of root.querySelectorAll('.marxy-transcript-hidden-run')) el.remove();
    for (const el of rowEls) {
      const row = rowOf.get(el);
      if (row?.type !== 'turn') continue;
      const kids = [...el.children] as HTMLElement[];
      const other = only !== null && row.speaker !== only;
      const part = other && only === 'you' && kids.some(isYours);
      el.hidden = other && !part;
      for (const child of kids) child.hidden = (part && !isYours(child)) || (toolsCollapsed && child.classList.contains('marxy-tool'));
    }
    if (only !== null) {
      let run: HTMLElement[] = [];
      const flush = (): void => {
        if (run.length === 0) return;
        const line = document.createElement('p');
        line.className = 'marxy-transcript-hidden-run';
        const who = only === 'you' ? 'the assistant' : 'you';
        line.textContent = `${plural(run.length, 'turn')} from ${who} hidden`;
        run[0]!.before(line);
        run = [];
      };
      for (const el of rowEls) {
        const row = rowOf.get(el);
        if (row?.type === 'turn' && row.speaker !== only) run.push(el);
        if (!el.hidden) flush();
      }
      flush();
    }
    if (toolsCollapsed) {
      for (const el of rowEls) {
        const row = rowOf.get(el);
        if (row?.type !== 'turn' || (only !== null && row.speaker !== only)) continue;
        let run: HTMLElement[] = [];
        const flush = (): void => {
          if (run.length === 0) return;
          const names = run.map((f) => {
            const unit = foldOf.get(f);
            return unit?.type === 'tool' ? (unit.orphan ? 'result' : toolName(unit)) : 'thinking';
          });
          const line = document.createElement('p');
          line.className = 'marxy-transcript-hidden-run';
          const shown = [...new Set(names)].slice(0, 4).join(', ');
          line.textContent = `${plural(run.length, 'tool call')} collapsed: ${shown}${new Set(names).size > 4 ? ', …' : ''}`;
          run[0]!.before(line);
          run = [];
        };
        for (const child of el.children) {
          if (child.classList.contains('marxy-tool')) run.push(child as HTMLElement);
          else if (!child.classList.contains('marxy-transcript-hidden-run')) flush();
        }
        flush();
      }
    }
  }

  function hiddenCounts(): { turns: number; tools: number } {
    let turns = 0;
    let tools = 0;
    for (const el of rowEls) {
      const row = rowOf.get(el);
      if (row?.type !== 'turn') continue;
      if (only !== null && row.speaker !== only) turns++;
      else if (toolsCollapsed) tools += row.children.filter((c) => c.type === 'tool').length;
    }
    return { turns, tools };
  }

  // ---- folds, selection, copy, menus ------------------------------------------------------------------------------------

  function setFold(el: HTMLElement, on: boolean): void {
    const unit = foldOf.get(el);
    const line = el.querySelector<HTMLElement>(':scope > .marxy-tool-line');
    const body = el.querySelector<HTMLElement>(':scope > .marxy-tool-body');
    if (!unit || !line || !body) return;
    if (on && body.childElementCount === 0) {
      template.innerHTML =
        unit.type === 'tool' ? toolBodyHtml(unit, bytes) : unit.type === 'thinking' ? thinkingBodyHtml(unit, { path }) : unit.type === 'attached' ? attachedBodyHtml(unit, bytes) : unreadableBodyHtml(unit, bytes);
      applyInvisibleMarkers(template.content);
      applyLinkDestinations(template.content);
      tellNames(template.content);
      body.replaceChildren(template.content);
    }
    body.hidden = !on;
    line.setAttribute('aria-expanded', String(on));
    if (unit.type === 'tool' || unit.type === 'thinking' || unit.type === 'attached') {
      if (on) open.add(unit);
      else open.delete(unit);
    }
    opts.onGrow();
  }

  function toggleDropped(which: string, on?: boolean): void {
    const button = head.querySelector<HTMLElement>(`.marxy-transcript-count[data-marxy-dropped="${which}"]`);
    const list = head.querySelector<HTMLElement>(`ul.marxy-transcript-dropped[data-marxy-dropped="${which}"]`);
    if (!button || !list) return;
    const next = on ?? button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(next));
    list.hidden = !next;
  }

  function selectTurn(index: number | null, focus = true): void {
    for (const el of root.querySelectorAll('.marxy-turn-selected')) el.classList.remove('marxy-turn-selected');
    const el = index === null ? null : rowEls[index];
    selected = el && rowOf.get(el)?.type === 'turn' ? index : null;
    if (selected !== null && el) {
      el.classList.add('marxy-turn-selected');
      if (focus) el.focus({ preventScroll: true });
    }
  }

  const selectedTurn = (): DerivedTurn | null => {
    const row = selected === null ? null : rowOf.get(rowEls[selected]!);
    return row?.type === 'turn' ? row : null;
  };

  const ctx = () => buildAppContext(appHandle());

  async function copyTurn(turn: DerivedTurn): Promise<void> {
    await writeCopy(ctx(), { text: turnText(turn, (unit) => open.has(unit)) }, `Copied the ${turn.speaker === 'you' ? 'prompt' : 'turn'}`);
  }

  async function copyOutput(tool: DerivedTool): Promise<void> {
    // The whole output, folded or not, bounded on the page or not.
    await writeCopy(ctx(), { text: toolOutput(tool) }, `Copied the output of ${tool.orphan ? 'the tool' : toolName(tool)}`);
  }

  async function copySourceLines(node: { readonly from: readonly { readonly start: number; readonly end: number }[] }): Promise<void> {
    const lines = sourceLinesOf(tree, bytes, node);
    const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(lines);
    const count = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
    await writeCopy(ctx(), { text }, `Copied ${plural(count, 'source line')} (JSONL)`);
  }

  async function copyPrompts(): Promise<void> {
    await reading;
    const text = userPrompts(tree);
    if (text === '') {
      ctx().showNotice('No prompt of yours in this session · nothing was copied', { kind: 'info', fades: true });
      return;
    }
    await writeCopy(ctx(), { text }, 'Copied your prompts');
  }

  const anchorOf = (el: Element | null): MenuAnchor => {
    const box = (el ?? root).getBoundingClientRect();
    return { x: Math.round(box.left), y: Math.round(Math.min(box.bottom, box.top + 40)), top: Math.round(box.top) };
  };

  function openCopyAs(target: { turn?: DerivedTurn; tool?: DerivedTool }, at: MenuAnchor): void {
    const rows: VerbMenuRow[] = [];
    if (target.tool) rows.push({ command: null, key: 'transcript.copy-output', title: 'Output (plain text)', run: () => copyOutput(target.tool!) });
    else if (target.turn) rows.push({ command: null, key: 'transcript.copy-turn', title: 'Turn (plain text)', run: () => copyTurn(target.turn!) });
    const node = target.tool ?? target.turn;
    if (node) rows.push({ command: null, key: 'transcript.copy-source-lines', title: 'Source lines (JSONL)', run: () => copySourceLines(node) });
    openVerbMenu(at, ctx(), { registered: [], rows, label: 'Copy as' });
  }

  /** The `turn` and `tool` verbs, in the menu's groups: only verbs that read. Null on neither. */
  function menuFor(target: { turn?: DerivedTurn; tool?: DerivedTool; fold?: HTMLElement }, at: MenuAnchor): ContextMenu | null {
    const rows: VerbMenuRow[] = [];
    if (target.tool) {
      const tool = target.tool;
      rows.push({ command: null, key: 'transcript.copy-output', group: 'copy', title: 'Copy output', chord: 'Mod+C', run: () => copyOutput(tool) });
      rows.push({ command: null, key: 'transcript.copy-as', group: 'copy', title: 'Copy as…', chord: 'Mod+Shift+C', run: () => openCopyAs({ tool }, at) });
      rows.push({ command: null, key: 'transcript.copy-source-lines', group: 'copy', title: 'Copy source lines', run: () => copySourceLines(tool) });
      rows.push({ command: null, key: 'transcript.jump', group: 'find', title: 'Jump to source', run: () => jump(tool.src.start, tool.src.end) });
      if (target.fold) {
        const fold = target.fold;
        const isOpen = fold.querySelector(':scope > .marxy-tool-line')?.getAttribute('aria-expanded') === 'true';
        rows.push({ command: null, key: 'transcript.fold', group: 'view', title: isOpen ? 'Collapse' : 'Expand', run: () => setFold(fold, !isOpen) });
      }
    } else if (target.turn) {
      const turn = target.turn;
      rows.push({ command: null, key: 'transcript.copy-turn', group: 'copy', title: 'Copy turn', chord: 'Mod+C', run: () => copyTurn(turn) });
      rows.push({ command: null, key: 'transcript.copy-as', group: 'copy', title: 'Copy as…', chord: 'Mod+Shift+C', run: () => openCopyAs({ turn }, at) });
      rows.push({ command: null, key: 'transcript.copy-source-lines', group: 'copy', title: 'Copy source lines', run: () => copySourceLines(turn) });
      rows.push({ command: null, key: 'transcript.copy-prompts', group: 'copy', title: 'Copy prompts', run: copyPrompts });
      rows.push({ command: null, key: 'transcript.jump', group: 'find', title: 'Jump to source', run: () => jump(turn.src.start, turn.src.end) });
    } else return null;
    rows.push({ command: null, key: 'transcript.open-source', group: 'view', title: 'Open in Source', chord: opts.keymap?.().shown('view.toggle-mode'), run: () => opts.openSource() });
    return { label: target.tool ? 'Tool' : 'Turn', rows, at, context: ctx() };
  }

  function openMenu(target: { turn?: DerivedTurn; tool?: DerivedTool; fold?: HTMLElement }, at: MenuAnchor): void {
    const menu = menuFor(target, at);
    if (menu) openVerbMenu(at, ctx(), { registered: [], rows: menu.rows, label: menu.label });
  }

  /** What the keys act on from `node`: the unit it is in, else the selected turn. */
  function keyTargetOf(node: EventTarget | null): { turn?: DerivedTurn; tool?: DerivedTool; fold?: HTMLElement; at: MenuAnchor } {
    const target = targetOf(node);
    const turn = target.turn ?? selectedTurn() ?? undefined;
    return { turn, tool: target.tool, fold: target.fold, at: anchorOf(target.fold ?? (selected === null ? null : rowEls[selected]!) ?? null) };
  }

  async function jump(start: number, end: number): Promise<void> {
    closeVerbMenu();
    await opts.jumpToSource(start, end);
  }

  /** What a press inside the view is on: a fold (with its tool, if it is one), a turn. */
  function targetOf(node: EventTarget | null): { turn?: DerivedTurn; tool?: DerivedTool; fold?: HTMLElement; turnEl?: HTMLElement } {
    const el = node instanceof Element ? node : node instanceof Node ? node.parentElement : null;
    const turnEl = el?.closest<HTMLElement>('.marxy-turn') ?? undefined;
    const fold = el?.closest<HTMLElement>('.marxy-tool, .marxy-thinking, .marxy-attached, .marxy-unreadable') ?? undefined;
    const unit = fold ? foldOf.get(fold) : undefined;
    const row = turnEl ? rowOf.get(turnEl) : undefined;
    return { turn: row?.type === 'turn' ? row : undefined, tool: unit?.type === 'tool' ? unit : undefined, fold, turnEl };
  }

  /** A drag's text as displayed: labels it covered included, an invisible's character not its label. */
  function displayedText(range: Range): string {
    const holder = document.createElement('div');
    holder.className = 'marxy-transcript-copy';
    holder.setAttribute('aria-hidden', 'true');
    holder.style.cssText = 'position:absolute;left:-100000px;top:0;width:40em;';
    holder.append(range.cloneContents());
    // A marker's character is the text; its label is drawing (its byte is visually hidden, so innerText would skip it).
    for (const marker of holder.querySelectorAll('.marxy-invisible')) {
      // scale: one query inside one marker's own children
      marker.replaceWith(document.createTextNode(marker.querySelector('.marxy-invisible-byte')?.textContent ?? ''));
    }
    for (const el of holder.querySelectorAll(DISPLAY_ONLY)) el.remove();
    root.append(holder);
    const text = holder.innerText;
    holder.remove();
    return text;
  }

  const onCopy = (event: ClipboardEvent): void => {
    const sel = document.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0 || !event.clipboardData) return;
    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return;
    event.clipboardData.setData('text/plain', displayedText(range));
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  // In the capture phase on the document: ahead of the app's own copy listener, which reads a page's bytes.
  document.addEventListener('copy', onCopy, true);

  const mac = isMac();
  const isMod = (e: KeyboardEvent): boolean => (mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey);

  root.addEventListener('click', (event) => {
    const t = event.target instanceof Element ? event.target : null;
    if (!t) return;
    const link = t.closest('a[href]');
    // A link in an agent's reply is not followed from here: its destination is shown, and nothing leaves the page.
    if (link) {
      event.preventDefault();
      return;
    }
    const count = t.closest<HTMLElement>('.marxy-transcript-count');
    if (count) {
      toggleDropped(count.dataset.marxyDropped ?? '');
      return;
    }
    const jumpButton = t.closest<HTMLElement>('.marxy-transcript-jump');
    if (jumpButton) {
      void jump(Number(jumpButton.dataset.marxyS), Number(jumpButton.dataset.marxyE));
      return;
    }
    const line = t.closest<HTMLElement>('.marxy-tool-line');
    if (line) {
      const fold = line.parentElement as HTMLElement;
      setFold(fold, line.getAttribute('aria-expanded') !== 'true');
      // The unit clicked is what ⌘C takes now (a tool's output), not a turn chosen before: WebKit does not focus a button on a click.
      selectTurn(null, false);
      line.focus({ preventScroll: true });
      return;
    }
    const native = document.getSelection();
    if (native && !native.isCollapsed) return;
    const label = t.closest('[data-marxy-speaker]');
    const turnEl = t.closest<HTMLElement>('.marxy-turn');
    if (label && turnEl) selectTurn(rowEls.indexOf(turnEl));
    else if (!turnEl) selectTurn(null);
  });

  // The view's own menu, never the page's, whose verbs act on a page this view is not; a right-click on no turn opens nothing.
  // A name in a turn has the menu every name on a page has.
  const offMenu = opts.contextMenus?.().provideMenu(root, ({ target: node, point }) => {
    const name = node.closest(point === null ? LEADS : `[${NAME}]`);
    if (name !== null && canAsk(name)) return undefined;
    if (point === null) {
      const { at, ...target } = keyTargetOf(node);
      return menuFor(target, at);
    }
    const target = targetOf(node);
    if (target.turnEl && !target.tool) selectTurn(rowEls.indexOf(target.turnEl), false);
    return menuFor(target, point);
  });

  root.addEventListener('keydown', (event) => {
    if (composing(event)) return;
    const target = targetOf(event.target);
    const turn = target.turn ?? selectedTurn() ?? undefined;
    let handled = true;
    if ((event.key === 'c' || event.key === 'C') && isMod(event) && !event.altKey) {
      const native = document.getSelection();
      if (!event.shiftKey && native && !native.isCollapsed && root.contains(native.anchorNode)) {
        // A drag is `derived-text`: the copy event takes it as displayed. The app's chord handler stays out of it.
        event.stopPropagation();
        return;
      }
      if (event.shiftKey) openCopyAs({ turn, tool: target.tool }, anchorOf(target.fold ?? target.turnEl ?? null));
      else if (target.tool) void copyOutput(target.tool);
      else if (turn) void copyTurn(turn);
      else handled = false;
    } else if (event.key === 'Escape' && selected !== null && !event.altKey && !isMod(event)) selectTurn(null);
    else if (event.key === 'Enter' && !target.fold && turn && !(event.target as Element).matches(LEADS)) {
      const { at, ...on } = keyTargetOf(event.target);
      openMenu(on, at);
    } else handled = false;
    if (!handled) return;
    event.preventDefault();
    event.stopPropagation();
  });

  function blocks(): BlockList {
    const origin = article.getBoundingClientRect().top;
    const out: Block[] = [];
    const push = (el: HTMLElement): void => {
      const rect = el.getBoundingClientRect();
      if (rect.height === 0 && rect.width === 0) return;
      out.push({ el, start: lineStartOf(tree, Number(el.dataset.marxyS)), top: rect.top - origin, height: rect.height });
    };
    for (const el of rowEls) {
      if (el.classList.contains('marxy-turn')) {
        for (const child of el.children) if (child instanceof HTMLElement && child.dataset.marxyS !== undefined) push(child);
      } else push(el);
    }
    placed = out;
    lookSoon();
    return out;
  }

  // ---- the names in the turns ---------------------------------------------------------------------------------------

  /** Every part of the page where it was last seen, top to bottom. */
  let placed: readonly Block[] = [];
  let looking: ReturnType<typeof setTimeout> | null = null;

  /**
   * The parts within a screen of the window, each with the folder its line was written in. The rest are never walked: they
   * are found by halving, and so are the paragraphs of a reply many screens long.
   */
  function near(): HTMLElement[] {
    const at = article.getBoundingClientRect();
    if (at.height === 0) return [];
    const screen = window.innerHeight;
    const out: HTMLElement[] = [];
    const from = firstFrom(placed.length, (i) => placed[i]!.top + placed[i]!.height + at.top >= -screen);
    for (let i = from; i < placed.length && placed[i]!.top + at.top <= 2 * screen; i++) {
      const { el, start, height } = placed[i]!;
      const cwd = deriver.cwdAt(start);
      if (cwd !== undefined && el.getAttribute(CWD) !== cwd) el.setAttribute(CWD, cwd);
      const fold = el.querySelector<HTMLElement>(':scope > .marxy-tool-body'); // scale: one part's own child
      if (fold !== null) {
        // A fold says no name until it is opened, and its text is there from then on.
        if (fold.childElementCount > 0) out.push(fold);
      } else if (height > 3 * screen && el.childElementCount > 1) {
        const { children } = el;
        const box = (k: number): DOMRect => children[k]!.getBoundingClientRect();
        for (let k = firstFrom(children.length, (c) => box(c).bottom >= -screen); k < children.length && box(k).top <= 2 * screen; k++) out.push(children[k] as HTMLElement); // scale: the paragraphs near the screen, reads only
      } else out.push(el);
    }
    return out;
  }

  const names = opts.names?.(root, near);

  function lookSoon(): void {
    if (closed || !names || looking !== null) return;
    looking = setTimeout(() => {
      looking = null;
      names.look();
    }, LOOK_MS);
  }
  const onScroll = (event: Event): void => {
    if (event.target instanceof Node && event.target.contains(root)) lookSoon();
  };
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });

  const view: TranscriptView = {
    root,
    get bytes() {
      return bytes;
    },
    tree,
    facts: () => deriver.facts(),
    get done() {
      return deriver.done;
    },
    blocks,
    ensureThrough(byte) {
      if (closed) return;
      const before = drawn;
      readNow(() => deriver.bytesRead > byte && deriver.settled > fresh);
      if (drawn !== before) opts.onGrow();
    },
    async settled() {
      for (;;) {
        const r = reading;
        await r;
        if (r === reading) return;
      }
    },
    setOnly(who) {
      only = who;
      if (who === null) root.removeAttribute('data-marxy-transcript-only');
      else root.setAttribute('data-marxy-transcript-only', who);
      if (selected !== null && only !== null && selectedTurn()?.speaker !== only) selectTurn(null, false);
      markRuns();
      opts.onGrow();
    },
    setToolsCollapsed(on) {
      toolsCollapsed = on;
      if (on) root.setAttribute('data-marxy-transcript-tools', 'collapsed');
      else root.removeAttribute('data-marxy-transcript-tools');
      markRuns();
      opts.onGrow();
    },
    selectTurn: (index) => selectTurn(index),
    update(next) {
      if (closed) return false;
      const kept = deriver.extend(next);
      if (kept < 0) return false;
      bytes = next;
      // The rows from `kept` on stay on the page until their new drawing replaces them: the page never shortens under the reader.
      fresh = Math.min(fresh, kept);
      headCounts = '';
      if (!running) reading = readRest();
      return true;
    },
    async copySelection() {
      const turn = selectedTurn();
      if (turn) await copyTurn(turn);
    },
    state() {
      const hidden = hiddenCounts();
      return {
        done: deriver.done,
        slices: deriver.slices,
        bytesRead: deriver.bytesRead,
        bytes: bytes.length,
        lines: deriver.lines,
        rows: fresh,
        drawn,
        treeRows: tree.children.length,
        firstPaint,
        only,
        toolsCollapsed,
        hiddenTurns: hidden.turns,
        hiddenTools: hidden.tools,
        selected,
      };
    },
    destroy() {
      if (closed) return;
      closed = true;
      closeVerbMenu();
      offMenu?.();
      document.removeEventListener('copy', onCopy, true);
      document.removeEventListener('scroll', onScroll, { capture: true });
      if (looking !== null) clearTimeout(looking);
      names?.stop();
      views.delete(article);
      root.remove();
    },
  };
  views.set(article, view);
  return view;
}

/** The first of `n` that `is` true of, when it is true of every one after it. */
function firstFrom(n: number, is: (i: number) => boolean): number {
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (is(mid)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** The key that shows Source, as the header line names it (`keymap` says which); empty without one. */
function sourceKey(keymap: Keymap | undefined): string {
  const spec = keymap?.shown('view.toggle-mode');
  return spec === undefined ? '' : keyLabel(spec, isMac());
}
