// The lines a name cites, unfolded where it is cited: `src/app.ts:12` in a paragraph, pressed, puts a few lines of that file
// in a box right below the paragraph, and pressed again takes them away. What the name leads to is asked as any name's is
// (go.ts); this reads the file as far as the line and draws it. The box is the page's, not the file's: no verb acts on it,
// find passes over it, a copy of the page leaves it out, and a page set again drops it.
import { plural } from '@marxy/core';
import { invisibleSegments } from '@marxy/core/src/render/index.ts';
import type { AppShell } from '../app-types.ts';
import { textThroughLine } from '../left/peek-read.ts';
import { appendInvisibleSegments, ELIDED_NOTE } from '../render/invisibles-dom.ts';
import type { Opening } from './go.ts';
import { nameIn } from './written.ts';

/** The box of cited lines: what is not the page's own text. */
export const CITED = 'marxy-cited';

/** Lines shown on each side of the cited ones. Near an end of the file the other side has the rest. */
const AROUND = 2;
/** The cited lines drawn at most: a range can be a whole file. */
const MOST_LINES = 40;
/** The characters of one line drawn at most: a built script is one line of megabytes. */
const MOST_CHARS = 1000;

export interface CitedLines {
  readonly lines: readonly { readonly no: number; readonly text: string; readonly cited: boolean }[];
  /** The file's last line, when it ends before the last line asked for. */
  readonly ends?: number;
  /** The last cited line, when there are more than are drawn. */
  readonly goesOn?: number;
}

/** Lines `line` to `to` (1-based) of `text` with those around them; no lines when the text ends before the first of them. */
export function citedLines(text: string, line: number, to: number = line): CitedLines {
  const shown = Math.min(to, line + MOST_LINES - 1);
  const held: { no: number; text: string; cited: boolean }[] = [];
  const breaks = /\r\n|\n|\r/g;
  let last = 0;
  // scale: one walk of the text read for this press, which stops past the last line cited
  for (let from = 0; last < to + 2 * AROUND; ) {
    const end = breaks.exec(text);
    // What follows the last break is a line only when something is there.
    if (end === null && from === text.length) break;
    last++;
    if (last >= line - 2 * AROUND && last <= shown + 2 * AROUND) held.push({ no: last, text: text.slice(from, end?.index), cited: last >= line && last <= shown });
    if (end === null) break;
    from = breaks.lastIndex;
  }
  if (last < line) return { lines: [], ends: last };
  const below = Math.min(last, shown + AROUND + Math.max(0, AROUND - (line - 1)));
  const above = Math.max(1, line - AROUND - Math.max(0, shown + AROUND - last));
  return { lines: held.filter((l) => l.no >= above && l.no <= below), ...(last < to ? { ends: last } : {}), ...(shown < Math.min(to, last) ? { goesOn: Math.min(to, last) } : {}) };
}

/** What a name can stand in for its lines to go below it. */
const IN = 'p, li, dd, h1, h2, h3, h4, h5, h6';
/** Where nothing can go below a name: a table's rows, a summary, a note set in the margin, and pages that draw their own rows. */
const NOT_IN = 'table, summary, aside, [data-marxy-reading], [data-marxy-derived], [data-marxy-lines]';
/** An item's own words end where a block in it begins. */
const BLOCK = 'p, ul, ol, dl, pre, blockquote, table, div, hr';

const blockOf = (el: Element): Element | null => (el.closest(NOT_IN) === null ? el.closest(IN) : null);

/** Whether the lines `el` cites can be shown below it. Elsewhere a name opens the file. */
export const canUnfold = (el: Element): boolean => blockOf(el) !== null;

const boxes = new WeakMap<Element, HTMLElement>();
const boxOf = (el: Element): HTMLElement | null => {
  const box = boxes.get(el);
  return box?.isConnected === true ? box : null;
};

/** Takes the lines of `el` away; false when they are not there. */
export function fold(el: Element): boolean {
  const box = boxOf(el);
  box?.remove();
  if (box !== null) el.setAttribute('aria-expanded', 'false');
  return box !== null;
}

/**
 * Shows the lines that `to`, which `el` leads to, was cited at; false when they cannot be shown, and the file is to be opened
 * instead: no line is cited, it lies too far in to read for a look, or the file is no text.
 */
export async function unfold(shell: Pick<AppShell, 'readHead' | 'readRange'>, el: Element, to: Opening): Promise<boolean> {
  const cited = /^L(\d+)(?:-L(\d+))?$/.exec(to.fragment ?? '');
  if (cited === null || to.folder || !canUnfold(el)) return false;
  const line = Number(cited[1]);
  const end = Number(cited[2] ?? line);
  // Past the lines drawn only whether the file goes on matters, and that is not worth reading it for.
  const through = Math.min(end, line + MOST_LINES);
  const text = await textThroughLine(shell, to.open, through + 2 * AROUND).catch(() => null);
  if (text === null || text.includes('\0')) return false;
  // Pressed twice while the file was read, or the page was set again meanwhile.
  if (!el.isConnected || boxOf(el) !== null) return true;
  put(el, boxFor(nameIn(el), citedLines(text, line, through), line, end));
  return true;
}

function boxFor(name: string, { lines, ends, goesOn }: CitedLines, line: number, to: number): HTMLElement {
  const box = document.createElement('div');
  box.className = CITED;
  box.dir = 'ltr';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', `The lines at ${name}`);
  for (const { no, text, cited } of lines) {
    const row = document.createElement('div');
    row.className = cited ? 'marxy-cited-line marxy-cited-hit' : 'marxy-cited-line';
    const number = document.createElement('span');
    number.className = 'marxy-cited-no';
    number.textContent = String(no);
    const words = document.createElement('span');
    words.className = 'marxy-cited-text';
    // Never half of a character that takes two.
    const cut = text.length <= MOST_CHARS ? text.length : /[\uD800-\uDBFF]/.test(text[MOST_CHARS - 1]!) ? MOST_CHARS - 1 : MOST_CHARS;
    appendInvisibleSegments(words, invisibleSegments(text.slice(0, cut), { inCode: true, sourceStart: 1 }));
    if (cut < text.length) {
      const rest = document.createElement('span');
      rest.className = ELIDED_NOTE;
      rest.textContent = ` … ${plural(text.length - cut, 'more character')}`;
      words.append(rest);
    }
    row.append(number, words);
    box.append(row);
  }
  const n = (at: number): string => at.toLocaleString('en-GB');
  const say =
    lines.length === 0
      ? `${ends === 0 ? 'This file is empty.' : `This file ends at line ${n(ends!)}.`} There is no line ${n(line)}.`
      : ends !== undefined
        ? `This file ends at line ${n(ends)}.`
        : goesOn !== undefined || to > lines.at(-1)!.no
          ? `Cited as far as line ${n(to)}. Go, in the name’s menu, opens the file.`
          : null;
  if (say !== null) {
    const words = document.createElement('p');
    words.className = 'marxy-cited-say';
    words.textContent = say;
    box.append(words);
  }
  return box;
}

/** Puts `box` below the words `el` stands in, after those of the names before it there. */
function put(el: Element, box: HTMLElement): void {
  const block = blockOf(el)!;
  let after: ChildNode = block;
  if (block.localName === 'li' || block.localName === 'dd') {
    after = el as HTMLElement;
    while (after.parentNode !== block) after = after.parentElement!;
    while (after.nextSibling !== null && !(after.nextSibling instanceof Element && after.nextSibling.matches(BLOCK))) after = after.nextSibling;
  }
  for (let next = after.nextSibling; next !== null; next = next.nextSibling) {
    if (next instanceof HTMLElement && next.classList.contains(CITED)) {
      const owner = owners.get(next);
      if (owner !== undefined && (owner.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) === 0) break;
      after = next;
    } else if (!(next instanceof Text && next.data.trim() === '')) break;
  }
  boxes.set(el, box);
  owners.set(box, el);
  after.after(box);
  el.setAttribute('aria-expanded', 'true');
  // An edit just below takes the box off the page and leaves the name.
  const gone = new MutationObserver(() => {
    if (box.isConnected) return;
    gone.disconnect();
    if (boxOf(el) === null) el.setAttribute('aria-expanded', 'false');
  });
  gone.observe(box.parentNode!, { childList: true });
}
const owners = new WeakMap<Element, Element>();
