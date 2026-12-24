// A big page seen in another look. A look's values are inherited by everything on the page, so painting them on a page of
// megabytes styles every block of it again, and another face or size sets every paragraph: seconds, for a look only being
// tried. So a big page is not painted while it is only shown something: its screen stands in for it. The blocks on screen
// (and a screen more, for a smaller type to fill) are copied into a page of their own laid over the pane, painted with the
// look, with the words the reader is at kept where they are. The page under it is not touched, scrolls as it did, and takes
// the pointer; the copy is drawn again after a scroll. What it costs is the screen's, whatever the file's size.
import { revert } from '@marxy/typeset';
import type { Resolved } from '@marxy/theme';
import { paintEl } from './apply.ts';

/** A block taller than this many screens that is one paragraph (a file with no line in it) is not copied: its ground is. */
const TALL_SCREENS = 6;
/** The most blocks copied, for a page of blocks a pixel high. */
const MOST_BLOCKS = 400;

const stands = new Map<HTMLElement, HTMLElement>();

/** The article a pane shows in Read, or null. */
const articleOf = (host: HTMLElement): HTMLElement | null => host.querySelector<HTMLElement>(':scope > .marxy-article:not([hidden])');

/** The first child of `article` that ends below `y`: found by halves, as the blocks stand in the order they are drawn. */
function firstBelow(article: HTMLElement, y: number): Element | null {
  const { children } = article;
  let lo = 0;
  let hi = children.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    // scale: one read for each halving, of a page whose layout is clean
    if (children[mid]!.getBoundingClientRect().bottom > y) hi = mid;
    else lo = mid + 1;
  }
  return children[lo] ?? null;
}

/** Where `inner` is in `block`, as the index of each child on the way down. */
function pathTo(block: Element, inner: Element): number[] {
  const path: number[] = [];
  for (let el = inner; el !== block && el.parentElement; el = el.parentElement) {
    let at = 0;
    for (let before = el.previousElementSibling; before; before = before.previousElementSibling) at += 1;
    path.push(at);
  }
  return path.reverse();
}

function copyOf(block: Element, screen: number): Element {
  const box = block.getBoundingClientRect();
  if (block.matches('p, li') && box.height > screen * TALL_SCREENS) {
    const ground = document.createElement('div');
    ground.style.height = `${Math.min(box.height, screen * TALL_SCREENS)}px`;
    return ground;
  }
  const copy = block.cloneNode(true) as Element;
  // The breaks set for the look the page wears are not this look's: the engine wraps the copy's lines.
  for (const p of [copy, ...copy.querySelectorAll('.marxy-set')]) if (p instanceof HTMLElement) revert(p);
  copy.removeAttribute('id');
  for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id');
  return copy;
}

/** Shows the screen of the pane `host` in the look `r` resolved to; again, with another or after a scroll. */
export function standIn(host: HTMLElement, r: Resolved): void {
  const article = articleOf(host);
  if (!article) return standDown(host);
  const pane = host.getBoundingClientRect();
  const head = host.querySelector(':scope > .marxy-head')?.getBoundingClientRect().bottom ?? pane.top;
  const top = Math.max(pane.top, head);
  const bottom = Math.min(innerHeight, pane.bottom);
  const screen = Math.max(1, bottom - top);
  const first = firstBelow(article, top + 1);
  let stand = stands.get(host);
  if (!stand) {
    stand = document.createElement('div');
    stand.className = 'marxy-look-stand';
    stand.setAttribute('aria-hidden', 'true');
    stand.inert = true;
    stands.set(host, stand);
  }
  // Every read of the page comes first, then the copy is made and laid out by itself.
  const at = article.getBoundingClientRect();
  const under = document.elementsFromPoint(at.left + Math.min(at.width / 2, 48), top + 12).find((el) => article.contains(el) && el !== article);
  const near = first && under && first.contains(under) ? (under.closest('p, li, h1, h2, h3, h4, h5, h6') ?? under) : first;
  const anchor = first && near && first.contains(near) ? near : first;
  const anchorTop = anchor?.getBoundingClientRect().top ?? top;
  const path = first && anchor ? pathTo(first, anchor) : [];
  const page = article.cloneNode(false) as HTMLElement;
  page.removeAttribute('id');
  const end = bottom + screen;
  let block: Element | null = first;
  for (let n = 0; block && n < MOST_BLOCKS; n += 1) {
    page.append(copyOf(block, screen));
    // scale: the blocks of two screens, at most MOST_BLOCKS
    if (block.getBoundingClientRect().bottom > end) break;
    block = block.nextElementSibling;
  }
  stand.style.left = `${pane.left}px`;
  stand.style.top = `${top}px`;
  stand.style.width = `${host.clientWidth}px`;
  stand.style.height = `${screen}px`;
  const kind = host.getAttribute('data-marxy-kind');
  if (kind === null) stand.removeAttribute('data-marxy-kind');
  else stand.setAttribute('data-marxy-kind', kind);
  paintEl(stand, r);
  stand.replaceChildren(page);
  if (!stand.isConnected) document.body.append(stand);
  // The words at the top of the screen stay where they are: the rest falls as the look sets it.
  let same: Element | undefined = page.firstElementChild ?? undefined;
  for (const i of path) same = same?.children[i] ?? same;
  if (same) page.style.translate = `0 ${Math.round(anchorTop - same.getBoundingClientRect().top)}px`;
}

/** The pane is seen as it is again. */
export function standDown(host: HTMLElement): void {
  stands.get(host)?.remove();
  stands.delete(host);
}

/** What draws the pane's page now: its stand-in, or the pane itself. */
export const drawnBy = (host: HTMLElement): HTMLElement => stands.get(host) ?? host;

/** The panes that have a stand-in now. */
export const standing = (): readonly HTMLElement[] => [...stands.keys()];
