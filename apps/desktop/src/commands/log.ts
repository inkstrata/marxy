// The log's two strip tools: *Filter by level* and *Jump to first error*. Both are views: they hide and move, and
// write nothing, and the filter is never remembered (it is gone with the page it was set on). The strip shows each only
// while a log is in Read, because a tool is drawn only for a registered command (workspace/strip.ts) and enabled only
// while `when` holds.
import { utf16ToByte } from '@marxy/core';
import type { AppPane } from '../pane/index.ts';
import type { Pane } from '../pane/pane-set.ts';
import { dismiss, notify } from '../notices/index.ts';
import { openVerbMenu, type MenuAnchor, type VerbMenuRow } from '../selection/verb-menu.ts';
import { countHidden, type HiddenCount, firstErrorOffset, hasLevelWords, LEVELS, levelOf, NO_LEVEL_WORDS, type Level } from '../kinds/log-filter.ts';
import { appHandle } from './app-handle.ts';
import { yieldToMain } from '../scheduler/index.ts';
import { linesViewIn, type LinesView } from '../view/reading-lines.ts';
import type { AppContext, Command } from './registry.ts';
import { composing } from '../keys/event.ts';

const yieldNow = (): Promise<void> => yieldToMain();

/** Resolves once the frame that follows has been drawn: a task queued from inside a frame's callback runs after its paint. */
const afterPaint = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

/**
 * The page half and the line splitter are loaded when a log tool is first used: the splitter is `render/highlight.ts`,
 * which reaches the highlighter, and nothing on the way to first text may import that statically (`gate:bundle`).
 */
type PageHalf = typeof import('../kinds/log-view.ts');
let loaded: PageHalf | null = null;
const pageHalf = async (): Promise<PageHalf> => (loaded ??= await import('../kinds/log-view.ts'));
const splitter = () => import('../render/highlight.ts');

/** The focused pane when it is a log in Read, with pieces on the page to filter, or read as lines (a big log). */
function focusedLog(): { readonly pane: Pane<AppPane>; readonly lines: LinesView | null } | null {
  const pane = appHandle()?.panes().focused;
  if (!pane || pane.kind() !== 'log' || pane.view.mode !== 'rendered') return null;
  const lines = linesViewIn(pane.article);
  if (lines?.lines.log) return { pane, lines };
  return pane.article.querySelector('pre.language-log.marxy-run') === null ? null : { pane, lines: null };
}

const levelNow = (lines: LinesView): Level => LEVELS.find((level) => level.min === lines.level()) ?? levelOf('all');

const isLogOpen = (): boolean => focusedLog() !== null;

/** Whether the open log has any line with a level word, asked once for each state of the buffer. */
const levelWords = new WeakMap<object, boolean>();
function hasLevels(pane: Pane<AppPane>): boolean {
  const buffer = pane.view.store()?.snapshot().buffer;
  if (buffer === undefined) return false;
  let known = levelWords.get(buffer);
  if (known === undefined) {
    known = hasLevelWords(buffer.text);
    levelWords.set(buffer, known);
  }
  return known;
}

/** Filter by level is offered for a log in Read that has level words to filter by. */
const canFilter = (): boolean => {
  const found = focusedLog();
  return found !== null && hasLevels(found.pane);
};

/** Under the strip's own button when it is drawn, else the middle of the window. */
function anchorFor(): MenuAnchor {
  const button = document.querySelector('[data-tool="filter-by-level"]');
  const box = button?.getBoundingClientRect();
  if (box && box.width > 0) return { x: Math.round(box.left), y: Math.round(box.bottom), top: Math.round(box.top) };
  return { x: Math.round(window.innerWidth / 2), y: Math.round(window.innerHeight / 3) };
}

const MENU_TITLES: Readonly<Record<string, string>> = {
  all: 'All levels',
  info: 'Info and above',
  warn: 'Warn and above',
  error: 'Error only',
};

/** The change of level in hand: a later one supersedes it, and its pill goes. */
let latest = 0;

const lines = (n: number): string => `${n.toLocaleString('en-US')} ${n === 1 ? 'line' : 'lines'}`;

/**
 * Shows `level` and above in the focused log. The page is worked through a few milliseconds a frame, so a pill says how far
 * it is (Esc, or its *Show all*, stops it and shows every line), and when it is done a notice says what was hidden.
 */
async function setLevel(level: Level): Promise<void> {
  const found = focusedLog();
  if (found === null) return;
  const { pane } = found;
  const store = pane.view.store();
  if (store === null) return;
  if (!hasLevels(pane)) {
    notify({ kind: 'info', fades: true, text: `${NO_LEVEL_WORDS} · nothing is hidden · its lines do not open with a level` });
    return;
  }
  if (found.lines) {
    await setLinesLevel(found.lines, level);
    return;
  }
  const buffer = store.snapshot().buffer;
  const article = pane.article;
  const current = (): boolean => pane.view.store() === store && article.isConnected;
  // Already loaded when the menu was opened (`run` awaits it): nothing before the classes below waits, so they are on the page
  // in the task of the click, before any frame.
  const { filterFor, filterOf, FILTERING, FILTER_BUSY } = loaded ?? (await pageHalf());
  const held = filterOf(article, store);
  if (level.min === 0 && held === undefined) {
    notify({ kind: 'done', text: 'All lines shown · the file is unchanged' });
    return;
  }
  const mine = ++latest;
  const filter = held ?? filterFor(article, store, current);
  const words = (fraction: number): string =>
    `${level.min === 0 ? 'Showing all lines' : `Filtering to ${level.label}`} · ${Math.round(fraction * 100)}% · the file is unchanged · Esc stops`;
  const pill = notify({
    kind: 'info',
    text: words(0),
    actions: level.min === 0 ? [] : [{ label: 'Show all', onClick: () => void setLevel(levelOf('all')) }],
  });
  const say = (text: string): void => {
    const el = document.querySelector(`[data-notice-id="${pill}"] .marxy-notice-text`);
    if (el) el.textContent = text;
  };
  const onEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || level.min === 0 || composing(event)) return;
    event.preventDefault();
    event.stopPropagation();
    void setLevel(levelOf('all'));
  };
  document.addEventListener('keydown', onEscape, true);
  // The click is answered first: the menu has closed and the pill is up, and the frame that shows them is drawn before the
  // first slice of the count or of the page's work runs. A later choice, or the document going, ends this one.
  // The one thing the click does to the page: a piece not yet filtered is not drawn (a neutral "Filtering…" stands for it), so
  // no frame between the click and the work shows a line the level hides. A class on the article; no piece is read or touched.
  if (level.min !== 0) article.classList.add(FILTERING);
  // Busy from the click: a copy or a find in the frames before the work begins is told to wait, as it is while the work runs.
  article.classList.add(FILTER_BUSY);
  const waiting = afterPaint();
  let begun!: () => void;
  filter.hold(new Promise<void>((resolve) => (begun = resolve)));
  let counting: Promise<HiddenCount | null> | null = null;
  const leave = (): void => {
    stop();
    document.removeEventListener('keydown', onEscape, true);
    dismiss(pill);
  };
  const stop = filter.subscribe((state) => {
    if (mine !== latest || !current()) {
      leave();
      return;
    }
    if (!state.done) {
      say(words(state.fraction));
      return;
    }
    leave();
    // The lines the level hides or shows are inside blocks that stay: find's kept text of them is no longer the page's.
    pane.view.textChanged();
    void (async () => {
      if (counting === null) {
        notify({ kind: 'done', text: 'All lines shown · the file is unchanged' });
        return;
      }
      // The file may have changed on disk while the pieces were worked through: the notice counts the file as it is now.
      const now = store.snapshot().buffer;
      const counted = now === buffer ? await counting : await countHidden(now.text, level.min, yieldNow, { aborted: () => !current() || mine !== latest });
      if (counted === null || mine !== latest) return;
      if (counted.hidden === 0) {
        notify({ kind: 'info', fades: true, text: `Nothing in this log is below ${level.label} · every line is shown · the file is unchanged` });
        return;
      }
      notify({
        kind: 'done',
        text: `${level.label} and above · ${lines(counted.hidden)} of ${counted.total.toLocaleString('en-US')} hidden · the file is unchanged`,
        actions: [{ label: 'Show all', onClick: () => void setLevel(levelOf('all')) }],
      });
    })();
  });
  await waiting;
  if (mine !== latest || !current()) {
    // A later choice owns the page now; a document that went takes its own classes with it.
    if (mine === latest) article.classList.remove(FILTERING, FILTER_BUSY);
    leave();
    begun();
    return;
  }
  if (level.min !== 0) counting = countHidden(buffer.text, level.min, yieldNow, { aborted: () => !current() || mine !== latest });
  filter.setLevel(level);
  begun();
}

/**
 * Shows `level` and above in a log read as lines: the view keeps the lines the level keeps, read from every line of the
 * file a slice at a time, so a pill says how far it has got while it reads, and a notice says what was hidden.
 */
async function setLinesLevel(view: LinesView, level: Level): Promise<void> {
  const mine = ++latest;
  if (level.min === 0) {
    // Show all, or Esc, while a level is still reading the file's ranks: that change stops, and the page keeps every line.
    view.cancel();
    if (view.level() === 0) {
      notify({ kind: 'done', text: 'All lines shown · the file is unchanged' });
      return;
    }
  }
  const words = (fraction: number): string =>
    `${level.min === 0 ? 'Showing all lines' : `Filtering to ${level.label}`} · ${Math.round(fraction * 100)}% · the file is unchanged · Esc stops`;
  const pill = notify({ kind: 'info', text: words(0), actions: level.min === 0 ? [] : [{ label: 'Show all', onClick: () => void setLevel(levelOf('all')) }] });
  const onEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || level.min === 0 || composing(event)) return;
    event.preventDefault();
    event.stopPropagation();
    void setLevel(levelOf('all'));
  };
  document.addEventListener('keydown', onEscape, true);
  let got: { readonly hidden: number; readonly total: number } | null;
  try {
    got = await view.setLevel(level.min, (fraction) => {
      const el = document.querySelector(`[data-notice-id="${pill}"] .marxy-notice-text`);
      if (el) el.textContent = words(fraction);
    }, true);
  } finally {
    document.removeEventListener('keydown', onEscape, true);
    dismiss(pill);
  }
  if (got === null || mine !== latest) return;
  if (level.min === 0) notify({ kind: 'done', text: 'All lines shown · the file is unchanged' });
  else if (got.hidden === 0) notify({ kind: 'info', fades: true, text: `Nothing in this log is below ${level.label} · every line is shown · the file is unchanged` });
  else
    notify({
      kind: 'done',
      text: `${level.label} and above · ${lines(got.hidden)} of ${got.total.toLocaleString('en-US')} hidden · the file is unchanged`,
      actions: [{ label: 'Show all', onClick: () => void setLevel(levelOf('all')) }],
    });
}

/** The line holding the first ERROR or worse, brought to the middle of the pane. */
async function jumpToFirstError(ctx: AppContext): Promise<void> {
  const found = focusedLog();
  if (found === null) return;
  const { pane } = found;
  const store = pane.view.store();
  if (store === null) return;
  const buffer = store.snapshot().buffer;
  if (!hasLevels(pane)) {
    ctx.showNotice(`${NO_LEVEL_WORDS} · nothing moved · its lines do not open with a level`, { kind: 'info', fades: true });
    return;
  }
  const at = firstErrorOffset(buffer.text);
  if (at < 0) {
    ctx.showNotice('No ERROR line in this log · nothing moved · Filter by level to Warn reads the warnings', { kind: 'info', fades: true });
    return;
  }
  const byte = utf16ToByte(buffer, at);
  if (found.lines) {
    found.lines.showByte(byte);
    return;
  }
  pane.view.mountThrough(byte);
  const { filterOf, linesOf, piecesOf } = await pageHalf();
  const piece = piecesOf(pane.article).find((code) => Number(code.dataset.marxyS) <= byte && byte < Number(code.dataset.marxyE));
  if (!piece) {
    ctx.showNotice('Could not reach the first error · nothing moved · try again once the file has finished opening', { kind: 'refused' });
    return;
  }
  // The filter, if one is on, has this piece's lines laid out before the line is looked for.
  await filterOf(pane.article, store)?.settled();
  if (piece.dataset.marxyDone === undefined) (await splitter()).applyLinesToCode(piece);
  // Which line of the piece the byte is on: the file's own line endings, a CRLF counting once.
  const bytes = buffer.bytes;
  let index = 0;
  for (let i = Number(piece.dataset.marxyS); i < byte; i++) {
    if (bytes[i] === 0x0a || (bytes[i] === 0x0d && bytes[i + 1] !== 0x0a)) index++;
  }
  const line = linesOf(piece)[index];
  if (!line) return;
  // Pieces far from the screen are laid out only when near it (content-visibility), so the page's heights change as the
  // scroll arrives: the line is brought to the middle again until it stays there.
  const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));
  const view = window.innerHeight;
  pane.view.leaveEnd();
  for (let tries = 0; tries < 8; tries++) {
    line.scrollIntoView({ block: 'center' });
    await nextFrame();
    const box = line.getBoundingClientRect();
    if (Math.abs((box.top + box.bottom) / 2 - view / 2) < view / 4) break;
  }
  line.tabIndex = -1;
  line.focus({ preventScroll: true });
}

/** Shows level and above in the focused log, as the level menu does (the Outline and Metadata panels). */
export const setLogLevel = (level: Level): Promise<void> => setLevel(level);
/** The Line's `=` on a log: the levels it can keep, the one on now, and the way to choose one. */
export async function logFilterChoices(): Promise<{ readonly levels: readonly { readonly id: string; readonly title: string; readonly now: boolean; choose(): Promise<void> }[] } | null> {
  const found = focusedLog();
  const store = found?.pane.view.store();
  if (!found || !store) return null;
  if (!hasLevels(found.pane)) return { levels: [] };
  const { filterOf } = await pageHalf();
  const now = found.lines ? levelNow(found.lines) : (filterOf(found.pane.article, store)?.level ?? levelOf('all'));
  return { levels: LEVELS.map((level) => ({ id: level.id, title: MENU_TITLES[level.id]!, now: level.id === now.id, choose: () => setLevel(level) })) };
}

export function logCommands(): readonly Command[] {
  return [
    {
      id: 'log.filter-level',
      title: 'Filter by level',
      group: 'view',
      when: canFilter,
      unavailable: () => (isLogOpen() ? NO_LEVEL_WORDS : null),
      async run(ctx) {
        const found = focusedLog();
        const store = found?.pane.view.store();
        const { filterOf } = await pageHalf();
        const now = found?.lines ? levelNow(found.lines) : found && store ? (filterOf(found.pane.article, store)?.level ?? levelOf('all')) : levelOf('all');
        const rows: VerbMenuRow[] = LEVELS.map((level) => ({
          command: null,
          key: `log.level.${level.id}`,
          title: MENU_TITLES[level.id]!,
          ...(level.id === now.id ? { detail: 'now' } : {}),
          run: () => setLevel(level),
        }));
        openVerbMenu(anchorFor(), ctx, { registered: [], allActions: () => {}, rows, label: 'Filter by level' });
      },
    },
    {
      id: 'log.first-error',
      title: 'Jump to first error',
      group: 'view',
      when: isLogOpen,
      run: jumpToFirstError,
    },
  ];
}
