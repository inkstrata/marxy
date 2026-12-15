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
}

const RTL_SCRIPT = /^\p{Script=Hebrew}|^\p{Script=Arabic}|^\p{Script=Syriac}|^\p{Script=Thaana}|^\p{Script=Nko}|^\p{Script=Samaritan}|^\p{Script=Mandaic}/u;
const FIRST_LETTER = /\p{L}/u;
// scale: bounded, the first few blocks and the first characters of each, never the whole page
const BLOCKS_LOOKED_AT = 12;
const CHARS_LOOKED_AT = 400;

/**
 * The direction the article as a whole reads: that of its first block with a letter in it (a right-to-left script
 * is `rtl`, any other letter `ltr`), looking at no more than the first few blocks. A page with no letter there stays
 * left to right. The first strong block is the rule, not the majority, so the answer does not move as the page
 * is edited far below, nor need the whole page walked on a change.
 */
export function articleDirection(article: HTMLElement): 'rtl' | 'ltr' {
  let looked = 0;
  for (let el = article.firstElementChild; el !== null && looked < BLOCKS_LOOKED_AT; el = el.nextElementSibling, looked++) {
    const text = (el.textContent ?? '').slice(0, CHARS_LOOKED_AT);
    const letter = FIRST_LETTER.exec(text)?.[0];
    if (letter !== undefined) return RTL_SCRIPT.test(letter) ? 'rtl' : 'ltr';
  }
  return 'ltr';
}

/** Gives the article its direction; a left-to-right page carries no attribute, as before. */
export function markArticleDirection(article: HTMLElement): void {
  if (articleDirection(article) === 'rtl') {
    if (article.getAttribute('dir') !== 'rtl') article.setAttribute('dir', 'rtl');
  } else if (article.hasAttribute('dir')) article.removeAttribute('dir');
}
