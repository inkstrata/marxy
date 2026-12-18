// A block's direction and language are its own: each block of prose takes its direction from its first strong
// letter (`dir="auto"`), and a block written mostly in a script other than Latin does not inherit the chrome's `en`.
// Latin text keeps it, since the typesetter's hyphenation is English and is chosen by that tag.

const BLOCKS = ':scope > :is(p, h1, h2, h3, h4, h5, h6, ul, ol, dl, blockquote, table)';
const OTHER = /(?!\p{Script=Latin})\p{L}/gu;
const LATIN = /\p{Script=Latin}/gu;

/** Whether `text` is written mostly in letters that are not Latin (Arabic, Hebrew, CJK, Cyrillic, Greek...). */
export function notLatin(text: string): boolean {
  const other = text.match(OTHER)?.length ?? 0;
  if (other === 0) return false;
  return other > (text.match(LATIN)?.length ?? 0);
}

/** Marks the top-level blocks of `parsed` before they reach the page. */
export function markBlockDirections(parsed: HTMLElement): void {
  for (const block of parsed.querySelectorAll(BLOCKS)) {
    block.setAttribute('dir', 'auto');
    if (notLatin(block.textContent ?? '')) block.setAttribute('lang', '');
  }
  // Code, data and math keep their own direction inside a page that reads right to left.
  for (const code of parsed.querySelectorAll(LTR_ONLY)) code.setAttribute('dir', 'ltr');
}

/** Code, data parts and math (a `pre` of any kind) are written left to right whatever the page around them is. */
const LTR_ONLY = 'pre, .marxy-part, [data-marxy-part]';
const RTL_SCRIPT = /^(?:\p{Script=Hebrew}|\p{Script=Arabic}|\p{Script=Syriac}|\p{Script=Thaana}|\p{Script=Nko}|\p{Script=Samaritan}|\p{Script=Mandaic}|\p{Script=Adlam}|\p{Script=Hanifi_Rohingya}|\p{Script=Yezidi}|\p{Script=Mende_Kikakui})/u;
const FIRST_LETTER = /\p{L}/u;
// scale: bounded, the first few blocks, at most this many characters and text nodes in all, never the whole page
const BLOCKS_LOOKED_AT = 12;
const CHARS_LOOKED_AT = 400;
const NODES_LOOKED_AT = 200;

/** Whether `el` is code, data, math or front matter: written left to right, and not prose to take a direction from. */
function notProse(el: Element): boolean {
  return el.matches(LTR_ONLY) || (el.localName === 'dl' && el.firstElementChild?.hasAttribute('data-marxy-fm-key') === true);
}

/**
 * The direction the article as a whole reads: that of its first prose block with a letter in it (a right-to-left
 * script is `rtl`, any other letter `ltr`). Code, data, math and front matter are passed over. It reads at most
 * `CHARS_LOOKED_AT` characters and `NODES_LOOKED_AT` text nodes of the first few blocks, taken from the node's own
 * data, never a block's whole text. A page with no letter there stays left to right. The first strong block is the
 * rule, not the majority, so the answer does not move as the page is edited far below.
 */
export function articleDirection(article: HTMLElement): 'rtl' | 'ltr' {
  let chars = CHARS_LOOKED_AT;
  let nodes = NODES_LOOKED_AT;
  let looked = 0;
  for (let top = article.firstElementChild; top !== null && looked < BLOCKS_LOOKED_AT; top = top.nextElementSibling, looked++) {
    if (notProse(top)) continue;
    // Depth first through `top`, skipping what is not prose, and ending when the budget is spent.
    let node: Node | null = top.firstChild;
    while (node !== null) {
      if (node.nodeType === 3) {
        if (--nodes < 0) return 'ltr';
        const text = ((node as Text).data ?? '').slice(0, chars);
        const letter = FIRST_LETTER.exec(text)?.[0];
        if (letter !== undefined) return RTL_SCRIPT.test(letter) ? 'rtl' : 'ltr';
        chars -= text.length;
        if (chars <= 0) return 'ltr';
      }
      let next: Node | null = node.nodeType === 1 && !notProse(node as Element) ? node.firstChild : null;
      while (next === null && node !== null && node !== top) {
        next = node.nextSibling;
        node = node.parentNode;
      }
      node = next;
    }
  }
  return 'ltr';
}

/**
 * Gives the article its direction: `rtl` when it is a prose page that begins right to left. A left-to-right page, and
 * any page that is not prose (plain text, a log, a data file), carries no attribute, as before.
 */
export function markArticleDirection(article: HTMLElement, prose: boolean): void {
  if (prose && articleDirection(article) === 'rtl') {
    if (article.getAttribute('dir') !== 'rtl') article.setAttribute('dir', 'rtl');
  } else if (article.hasAttribute('dir')) article.removeAttribute('dir');
}
