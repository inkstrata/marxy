// The names a page's author wrote in its text: a path, a path with a line, a file's name, in a code span or in plain words.
// This is their shape alone, told as the page is parsed and before it is mounted, so that nothing on the page moves later: a
// code span that reads as a name takes an attribute, and one in plain words is put in a `span` of its own with it, which
// changes no character and draws nothing. Where each leads is asked once it is near the screen (marks.ts).
import { readName } from './leads-to.ts';

/** On an element that holds a name: empty until the name is known to lead somewhere, then `one` or `several`. */
export const NAME = 'data-marxy-name';

/** The `span` around a name in plain words: a copy of the page leaves it out (selection/copy-html.ts). */
export const WRITTEN = 'marxy-written';

/** Text that is no name of its own: a link's words, a code block, a formula, a view made from the file's data. */
const NOT_HERE = 'a, pre, kbd, .marxy-part, .marxy-math, .marxy-math-inline, .katex, [data-marxy-derived]';

/** A slash or an extension: without either a word is a word, though a folder may be called that (`docs`, `src`). */
const SHAPE = /[\\/]|\.[A-Za-z0-9]{1,12}$/;

/** Whether `text`, all of it, has the shape of a name. */
export function readsAsName(text: string): boolean {
  if (text.length > 1024 || !/[\\/.]/.test(text) || text.includes('://')) return false;
  const name = readName(text);
  return name !== null && SHAPE.test(name.path);
}

/** A run of characters that a name in plain words is made of: quotes, brackets, commas, bars and dashes between words end it. */
const RUN = /[^\s"'“”‘’«»‹›()<>[\]{},;|`*—→·•]+/g;
/** In plain words an ending starts with a letter (`0.3` is a number), and a full stop after a name is the sentence's. */
const IN_WORDS = /[\\/]|\.[A-Za-z][A-Za-z0-9]{0,11}(?:[:#]|$)/;

/** Where the names in a stretch of plain words are: pairs of offsets, start and end. */
export function namesIn(text: string): number[] {
  const out: number[] = [];
  if (!/[\\/]|\.[A-Za-z]/.test(text)) return out;
  for (const run of text.matchAll(RUN)) {
    if (run[0].length > 1024) continue;
    let end = run[0].length;
    while (end > 0 && '.:!?…'.includes(run[0][end - 1]!)) end--;
    const word = run[0].slice(0, end);
    if (word.length > 2 && IN_WORDS.test(word) && !word.includes('@') && readsAsName(word)) out.push(run.index, run.index + word.length);
  }
  return out;
}

/** Tells the names written under `root`, a parsed page not mounted yet, or a piece of one. */
export function tellNames(root: ParentNode): void {
  const doc = root instanceof Document ? root : root.ownerDocument;
  if (doc === null) return;
  // scale: each piece of the page once, as it is parsed
  for (const code of root.querySelectorAll('code')) {
    if (readsAsName(code.textContent ?? '') && code.closest(NOT_HERE) === null) code.setAttribute(NAME, '');
  }
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found: { readonly node: Text; readonly at: readonly number[] }[] = [];
  for (let node = walker.nextNode() as Text | null; node !== null; node = walker.nextNode() as Text | null) {
    const at = namesIn(node.data);
    if (at.length > 0 && node.parentElement !== null && node.parentElement.closest(`code, ${NOT_HERE}`) === null) found.push({ node, at });
  }
  for (const { node, at } of found) {
    const text = node.data;
    const parts = doc.createDocumentFragment();
    let from = 0;
    for (let i = 0; i < at.length; i += 2) {
      if (at[i]! > from) parts.append(text.slice(from, at[i]));
      const span = doc.createElement('span');
      span.className = WRITTEN;
      span.setAttribute(NAME, '');
      span.textContent = text.slice(at[i], (from = at[i + 1]!));
      parts.append(span);
    }
    if (from < text.length) parts.append(text.slice(from));
    node.replaceWith(parts);
  }
}
