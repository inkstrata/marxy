// The names a page's author wrote in its text: a path, a path with a line, a file's name, in a code span or in plain words.
// This is their shape alone, told of each block just before it goes on the page (view/page-marks.ts), so that a page costs
// what is put on it and nothing on it moves later: a code span that reads as a name takes an attribute, and one in plain
// words is put in a `span` of its own with it, which changes no character and draws nothing. Blocks put in a whole page at once are told a little later (late.ts). Where each leads is asked once
// it is near the screen (marks.ts).
import { ANSI_ESC_CLASS } from '@marxy/core';
import { LONG_RUN_CLASS } from '../render/long-runs.ts';
import { readName } from './leads-to.ts';

/** On an element that holds a name: empty until the name is known to lead somewhere, then `one` or `several`. */
export const NAME = 'data-marxy-name';

/** The `span` around a name in plain words: a copy of the page leaves it out (selection/copy-html.ts). */
export const WRITTEN = 'marxy-named';

/** Text that is no name of its own: a link's or a button's words, a code block, a formula, a view made from the file's data. */
const NOT_HERE = 'a, button, pre, kbd, .marxy-part, .marxy-math, .marxy-math-inline, .katex, .marxy-cited, [data-marxy-derived]';

/** A slash or an extension: without either a word is a word, though a folder may be called that (`docs`, `src`). */
const SHAPE = /[\\/]|\.[A-Za-z0-9]{1,12}$/;

/** Whether `text`, all of it, has the shape of a name. */
export function readsAsName(text: string): boolean {
  if (text.length > 1024 || !/[\\/.]/.test(text) || text.includes('://')) return false;
  const name = readName(text);
  return name !== null && SHAPE.test(name.path);
}

/** What ends the run of characters a name in plain words is made of: quotes, brackets, commas, bars and dashes between words. */
const ENDS = /[\s"'“”‘’«»‹›()<>[\]{},;|`*—→·•]/;
const NEXT_END = new RegExp(ENDS.source, 'g');
/** What a run has somewhere if it is a name: a slash, or a full stop with a letter after it. Prose has few, so most of its words are never looked at. */
const SIGN = /[\\/]|\.[A-Za-z]/g;
/** In plain words an ending starts with a letter (`0.3` is a number), and a full stop after a name is the sentence's. */
const IN_WORDS = /[\\/]|\.[A-Za-z][A-Za-z0-9]{0,11}(?:[:#]|$)/;

/** A file and its line with more text run on to them, as a search tool prints a match (`app.ts:12:const n`): the name ends at the line. */
const MATCHED = /\.[A-Za-z][A-Za-z0-9]{0,11}:\d+(?::\d+)?(?=:)/;

/** Where the names in a stretch of plain words are: pairs of offsets, start and end. */
export function namesIn(text: string): number[] {
  const out: number[] = [];
  const next = (what: RegExp, from: number): number => {
    what.lastIndex = from;
    return what.exec(text)?.index ?? text.length;
  };
  // `past` is where the last run ended: no character is looked at in two runs.
  for (let past = 0, at = next(SIGN, 0); at < text.length; at = next(SIGN, past)) {
    let start = at;
    while (start > past && !ENDS.test(text[start - 1]!)) start--;
    past = next(NEXT_END, at);
    if (past - start > 1024) continue;
    let end = past;
    while (end > start && '.:!?…'.includes(text[end - 1]!)) end--;
    const matched = MATCHED.exec(text.slice(start, end));
    if (matched !== null) end = start + matched.index + matched[0].length;
    const word = text.slice(start, end);
    if (word.length > 2 && IN_WORDS.test(word) && !word.includes('@') && readsAsName(word)) out.push(start, end);
  }
  return out;
}

/** Text whose names are told: a name in plain words, a code span, and a report's own pieces of either (render/findings.ts). */
const TOLD = `code, .marxy-name, [${NAME}], ${NOT_HERE}`;

/** Whether the name from `from` to `to` of `node` touches a break put in a run too long to lay out (render/long-runs.ts): a part of a longer word. */
function goesOn(node: Text, from: number, to: number): boolean {
  if (node.parentElement?.classList.contains(LONG_RUN_CLASS) !== true) return false;
  if (from === 0 && node.previousSibling?.nodeName === 'WBR') return true;
  return node.nextSibling?.nodeName === 'WBR' && !/[^.:!?…]/.test(node.data.slice(to));
}

/** Told of a text node about to be cut: what it returns is called with the pieces that took its place. */
export type Cutting = (node: Text) => ((pieces: readonly Text[]) => void) | undefined;

/**
 * Tells the names written under `root`: blocks about to go on the page, or a piece of one. Blocks told already (a change
 * put them among those still to come) are left as they are, answers and all. `cutting` is for a piece that is on the page
 * (late.ts).
 */
export function tellNames(root: ParentNode, cutting?: Cutting): void {
  const doc = root instanceof Document ? root : root.ownerDocument;
  if (doc === null || (root instanceof Element && root.closest(NOT_HERE) !== null)) return;
  // scale: each piece of the page once, as it goes on it
  for (const code of root.querySelectorAll('code')) {
    if (!code.hasAttribute(NAME) && readsAsName(code.textContent ?? '') && code.closest(NOT_HERE) === null) code.setAttribute(NAME, '');
  }
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found: { readonly node: Text; readonly at: readonly number[] }[] = [];
  for (let node = walker.nextNode() as Text | null; node !== null; node = walker.nextNode() as Text | null) {
    const at = namesIn(node.data);
    if (at.length > 0 && node.parentElement !== null && node.parentElement.closest(TOLD) === null) found.push({ node, at });
  }
  for (const { node, at } of found) {
    const text = node.data;
    const parts = doc.createDocumentFragment();
    let from = 0;
    for (let i = 0; i < at.length; i += 2) {
      if (goesOn(node, at[i]!, at[i + 1]!)) continue;
      if (at[i]! > from) parts.append(text.slice(from, at[i]));
      const span = doc.createElement('span');
      span.className = WRITTEN;
      span.setAttribute(NAME, '');
      span.textContent = text.slice(at[i], (from = at[i + 1]!));
      parts.append(span);
    }
    if (from === 0) continue;
    if (from < text.length) parts.append(text.slice(from));
    const cut = cutting?.(node);
    const pieces = cut && [...parts.childNodes].map((n) => (n.firstChild ?? n) as Text);
    node.replaceWith(parts);
    if (pieces) cut(pieces);
  }
}

/** The name `el` holds, as it is read on the page: a colour a terminal changed inside it left its sequence there, out of sight. */
export function nameIn(el: Element): string {
  if (el.querySelector(`:scope > .${ANSI_ESC_CLASS}`) === null) return el.textContent ?? '';
  let name = '';
  for (const node of el.childNodes) if (!isEscape(node)) name += node.textContent ?? '';
  return name;
}

const isEscape = (node: Node): boolean => node instanceof Element && node.classList.contains(ANSI_ESC_CLASS);

/**
 * Tells the names in `line`, the text of one line of a big file (core's `lineHtml`). A program that colours its output may
 * change colour inside a path (a match in it, its last part, the line after it), so a line with colours is read whole, over
 * the pieces they cut it into, and a name in several of them has its `span` around them all. Its time and its level are
 * no part of a name.
 */
export function tellLineNames(line: Element): void {
  if (line.querySelector(`:scope > .${ANSI_ESC_CLASS}`) === null) return tellNames(line);
  const runs: { text: string; readonly pieces: { readonly node: Text; readonly at: number }[] }[] = [{ text: '', pieces: [] }];
  for (const child of line.childNodes) {
    if (isEscape(child)) continue;
    const node = child instanceof Text ? child : child.firstChild;
    if (!(node instanceof Text) || (child instanceof Element && child.matches('.marxy-lines-time, .marxy-lines-level'))) {
      runs.push({ text: '', pieces: [] });
      continue;
    }
    const run = runs.at(-1)!;
    run.pieces.push({ node, at: run.text.length });
    run.text += node.data;
  }
  for (const { text, pieces } of runs) {
    const at = namesIn(text);
    // The last first: a cut leaves what stands before it where it was, and the pieces are gone through once.
    let k = pieces.length - 1;
    for (let i = at.length - 2; i >= 0; i -= 2) {
      const [from, to] = [at[i]!, at[i + 1]!];
      while (pieces[k]!.at >= to) k--;
      const last = pieces[k]!;
      while (pieces[k]!.at > from) k--;
      const first = pieces[k]!;
      const span = line.ownerDocument.createElement('span');
      span.className = WRITTEN;
      span.setAttribute(NAME, '');
      if (first === last) {
        const name = first.node.splitText(from - first.at);
        name.splitText(to - from);
        name.replaceWith(span);
        span.append(name);
        continue;
      }
      if (!canCut(first.node) || !canCut(last.node)) continue;
      cutPiece(last.node, to - last.at);
      const start = cutPiece(first.node, from - first.at);
      const end = pieceOf(last.node);
      start.before(span);
      while (span.lastChild !== end) span.append(span.nextSibling!);
    }
  }
}

/** The child of the line that holds `node`: a coloured span, or the text itself. */
const pieceOf = (node: Text): ChildNode => (node.parentElement!.classList.contains('marxy-lines-text') ? node : node.parentElement!);

const utf8Length = (text: string): number => new TextEncoder().encode(text).length;

/** Whether the bytes a coloured piece says it holds can be shared out by its characters: not where some were no UTF-8. */
function canCut(node: Text): boolean {
  const piece = pieceOf(node);
  if (!(piece instanceof Element) || !piece.hasAttribute('data-marxy-s')) return true;
  return Number(piece.getAttribute('data-marxy-e')) - Number(piece.getAttribute('data-marxy-s')) === utf8Length(piece.textContent ?? '');
}

/** Cuts the piece holding `node` at `offset` of its text, each part keeping its colour and its own bytes; returns the part from there on. */
function cutPiece(node: Text, offset: number): ChildNode {
  const piece = pieceOf(node);
  if (offset === 0) return piece;
  if (!(piece instanceof Element)) return offset < node.length ? node.splitText(offset) : piece;
  if (offset === node.length) return piece;
  const rest = piece.cloneNode(false) as Element;
  // What follows in it goes along: a name told before this one.
  node.splitText(offset);
  while (node.nextSibling !== null) rest.append(node.nextSibling);
  if (piece.hasAttribute('data-marxy-s')) {
    const mid = String(Number(piece.getAttribute('data-marxy-s')) + utf8Length(node.data));
    piece.setAttribute('data-marxy-e', mid);
    rest.setAttribute('data-marxy-s', mid);
  }
  piece.after(rest);
  return rest;
}
