// A page set as written (a long .txt, a data file that did not read) is a grid of lines, thousands of them, and names no
// blocks: a list of them would measure every line at each pass. A place asked for by its byte is found here instead, by
// halving over the runs and then over the lines of one, and only that line is measured.
import type { BlockList } from '../render/post.ts';

/** The first of `parts` (in the file's order) that ends at or after `byte`; the last one when none does. */
function endingFrom(parts: HTMLCollection, byte: number): HTMLElement | null {
  let low = 0;
  let high = parts.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    // What stands before the lines (the page's own words about the file) has no end, and comes before any place.
    const end = parts[mid]!.getAttribute('data-marxy-e');
    if (end !== null && Number(end) >= byte) high = mid;
    else low = mid + 1;
  }
  const part = parts[low];
  return part instanceof HTMLElement && part.hasAttribute('data-marxy-e') ? part : null;
}

/** The line of `article`'s page that holds `byte`, as a block list of one; empty when the page is not set as written. */
export function writtenLineAt(article: HTMLElement, byte: number): BlockList {
  const page = article.querySelector('[data-marxy-reading="written"]');
  if (!page) return [];
  const part = endingFrom(page.children, byte);
  const el = part?.classList.contains('marxy-reading-run') ? endingFrom(part.children, byte) : part;
  if (!el) return [];
  const box = el.getBoundingClientRect();
  if (box.height === 0) return [];
  return [{ el, start: Number(el.getAttribute('data-marxy-s')), top: box.top - article.getBoundingClientRect().top, height: box.height }];
}
