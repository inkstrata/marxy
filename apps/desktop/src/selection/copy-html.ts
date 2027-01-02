// Rich text for the clipboard from a drag selection.
// The cloned range loses every display-only mark and every attribute a paste target has no use for,
// then passes the core sanitiser: nothing raw from the page reaches the clipboard.
import { DEFAULT_POLICY, EXPORT_POLICY, sanitizeHtml } from '@marxy/core/src/sanitize/index.ts';
import { cloneRangeInert, inertDocument } from './copy-text.ts';

/** Display-only elements dropped with their contents: glyph labels, link destinations, typesetter breaks. */
const DROP_CLASSES: readonly string[] = [
  'marxy-invisible-glyph',
  'marxy-link-dest',
  'marxy-link-host-label',
  'marxy-elided',
  'marxy-lb',
  'marxy-hyphen',
  // Not on the page as it is shown: folded or filtered out, the page's note, the gutter's numbers.
  'marxy-log-hidden-text',
  'marxy-log-hidden-piece',
  'marxy-log-hidden-run',
  'marxy-account',
  'marxy-reading-head',
  'marxy-verse-no',
  'marxy-written-no',
  'marxy-lines-no',
  // The lines a name cites, unfolded below it: another file's.
  'marxy-cited',
];

/** Folded or set-aside blocks: dropped from a copy, kept when an export opens the folds. */
const FOLDED_CLASSES: readonly string[] = ['marxy-fold-out', 'marxy-focus-out'];

/** Wrappers whose contents stay: hanging punctuation. */
const UNWRAP_CLASSES: readonly string[] = ['marxy-hang'];

/** Controls the page draws that are not the document's words (a task checkbox, a copy button). */
const DROP_ELEMENTS: ReadonlySet<string> = new Set(['input', 'button', 'script', 'style', 'template']);

const KEEP_ATTRIBUTES: ReadonlySet<string> = new Set(['href', 'title', 'alt', 'colspan', 'rowspan', 'start']);

/** What a page written to a file also keeps: the ids its own `#anchor` links point at. */
const EXPORT_ATTRIBUTES: ReadonlySet<string> = new Set([...KEEP_ATTRIBUTES, 'id']);

const SOFT_HYPHEN = /\u00ad/g;

function hasAny(el: Element, classes: readonly string[]): boolean {
  return el.className !== '' && classes.some((c) => el.classList.contains(c));
}

function clean(root: Node, folds: 'shown' | 'open', keep: ReadonlySet<string>): void {
  for (const child of [...root.childNodes]) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = child.textContent ?? '';
      if (text.includes('\u00ad')) child.textContent = text.replace(SOFT_HYPHEN, '');
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) {
      child.remove();
      continue;
    }
    if (!(child instanceof Element)) continue;
    if (DROP_ELEMENTS.has(child.localName) || hasAny(child, DROP_CLASSES) || (folds === 'shown' && hasAny(child, FOLDED_CLASSES))) {
      child.remove();
      continue;
    }
    clean(child, folds, keep);
    if (hasAny(child, UNWRAP_CLASSES)) {
      child.replaceWith(...child.childNodes);
      continue;
    }
    for (const attr of [...child.attributes]) {
      if (!keep.has(attr.name)) child.removeAttribute(attr.name);
    }
    if (child.localName === 'img') child.removeAttribute('src');
  }
}

/**
 * Sanitised HTML for a range of the page; '' when it is empty. Built in an inert document: nothing in it loads.
 * `ids` keeps the ids of a page written to a file; a copy for the clipboard has none.
 */
export function htmlFromRange(range: Range, exact = false, folds: 'shown' | 'open' = 'shown', ids = false): string {
  return range.collapsed ? '' : htmlFromFragment(cloneRangeInert(range, exact), folds, ids);
}

/** The same for a part already copied out of the page: a run of rows that were never on it (`copy-rows.ts`). */
export function htmlFromFragment(part: DocumentFragment, folds: 'shown' | 'open' = 'shown', ids = false): string {
  const box = inertDocument().createElement('div');
  box.append(part);
  clean(box, folds, ids ? EXPORT_ATTRIBUTES : KEEP_ATTRIBUTES);
  // Reading the markup of a detached container, never writing any: the sanitiser is the second line.
  const html = box.innerHTML;
  return sanitizeHtml(html, ids ? EXPORT_POLICY : DEFAULT_POLICY).html;
}
