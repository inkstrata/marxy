// The page as Export writes it: the reading on the pane, or a part of it, sanitised as a copy
// is, with folded sections left folded or opened and the reader's notes set in the margin; the colours worn or plain; and
// PDF as the system's print of the pane with those same choices. Nothing here writes a file.
import { htmlFromRange } from '../selection/copy-html.ts';
import { copyOfRows, saidLeftOut } from '../selection/copy-rows.ts';
import { textFromRange } from '../selection/copy-text.ts';
import { isLightVariant } from '../source/page-scheme.ts';
import { PAPER, type ExportColourSet } from './build.ts';
import { everyRowIn, rowsStill } from '../view/every-row.ts';
import { standForPaper } from '../view/paper-rows.ts';
import { fitToSheet, paperRules, sheetWidth } from './on-paper.ts';

export type Folds = 'shown' | 'open';

export interface PartOptions {
  /** The bytes of the part; null for the whole page. */
  readonly range: { readonly start: number; readonly end: number } | null;
  readonly folds: Folds;
  /** The notes to set beside the blocks they are on; null for none. */
  readonly notes: readonly { readonly l0: number; readonly text: string; readonly address?: string }[] | null;
  /** The 0-based line a byte of the buffer is on. */
  lineOf(byte: number): number;
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

const span = (el: Element): [number, number] => [Number(el.getAttribute('data-marxy-s')), Number(el.getAttribute('data-marxy-e'))];
/** Folded out, or outside the one part shown alone: not on the page as it is shown. */
const hiddenOnPage = (el: Element): boolean => el.closest('.marxy-fold-out, .marxy-focus-out') !== null;

/** The article's blocks that are no other block's part, in order. */
export function topBlocks(article: HTMLElement): HTMLElement[] {
  return [...article.querySelectorAll<HTMLElement>('[data-marxy-s][data-marxy-e]')].filter((el) => {
    const up = el.parentElement?.closest('[data-marxy-s]');
    return !up || !article.contains(up);
  });
}

/** The innermost blocks of `el` that lie inside `[start, end)`, first and last, for a part inside a larger block. */
function innerRun(el: HTMLElement, start: number, end: number): [Element, Element] | null {
  const inside = [...el.querySelectorAll('[data-marxy-s][data-marxy-e]')].filter((c) => {
    const [s, e] = span(c);
    return s >= start && e <= end;
  });
  const outer = inside.filter((c) => !inside.some((d) => d !== c && d.contains(c)));
  return outer.length ? [outer[0]!, outer.at(-1)!] : null;
}

/** The containers a run of items or rows is set back in; any other wrapper has no meaning on its own page. */
const CONTAINERS: ReadonlySet<string> = new Set(['ol', 'ul', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'dl']);

/**
 * A run of items or rows taken from inside a container, set in the container's own tags again (an `ol` with the number
 * its first item has, a `table` and its `tbody`), up to the block `top` the page was cut from, so it stays a list or a table.
 */
function inContainers(html: string, container: Element, top: Element, r: Range): string {
  let out = html;
  let from: Node = r.startContainer.childNodes[r.startOffset] ?? container;
  let listed = false;
  for (let node: Element | null = container; node; node = node === top ? null : node.parentElement) {
    if (!top.contains(node)) break;
    const tag = node.localName;
    let attrs = '';
    // A list inside an item of another list is the run's list: the outer one is not wrapped around it.
    if (!CONTAINERS.has(tag) || (listed && (tag === 'ol' || tag === 'ul'))) {
      from = node;
      continue;
    }
    if (tag === 'ol') {
      const base = Number.parseInt(node.getAttribute('start') ?? '1', 10) || 1;
      const at = [...node.children].indexOf(from as Element);
      const n = base + Math.max(0, at);
      if (n !== 1) attrs = ` start="${n}"`;
    }
    out = `<${tag}${attrs}>${out}</${tag}>`;
    if (tag === 'ol' || tag === 'ul') listed = true;
    from = node;
  }
  return out;
}

/**
 * A page's markup with every id, and every `#` link to one, given `prefix`: so the pages of several files set in one
 * document each keep their own anchors and footnotes. Only attributes inside tags are touched, and a bare `#` (the top of the page) is left as it is; the sanitised text has
 * no raw `<`.
 */
export function withIdPrefix(html: string, prefix: string): string {
  return html.replace(/<[^<>]*>/g, (tag) => tag.replace(/(\sid="|\shref="#)([^"]+)"/g, (_m, head: string, value: string) => `${head}${prefix}${value}"`));
}

interface Placed {
  readonly text: string;
  readonly address: string | undefined;
  readonly l0: number;
}
/** Each note with its line: a note by address is on the line its address opens with (`:12#col`), else on none, and goes at the page's end. */
const placed = (notes: PartOptions['notes']): Placed[] =>
  (notes ?? []).map((n) => ({ text: n.text, address: n.address, l0: n.address === undefined ? n.l0 : Number(/^:(\d+)/.exec(n.address)?.[1] ?? 0) - 1 }));
const aside = (n: Placed): string => `<aside>${esc(n.text)}</aside>`;
const addressed = (n: Placed): string => `<aside><code>${esc(n.address ?? '')}</code> ${esc(n.text)}</aside>`;

/** The page's markup for the whole or a part, sanitised; folded sections as shown or open; notes as asides after their block. */
export function partHtml(article: HTMLElement, o: PartOptions): string {
  const out: string[] = [];
  let folded = 0;
  const say = (): void => {
    if (folded) out.push(`<p><em>Folded: ${plural(folded, 'part', 'parts')} not shown.</em></p>`);
    folded = 0;
  };
  const notes = placed(o.notes);
  const tops = topBlocks(article);
  for (let t = 0; t < tops.length; t++) {
    const el = tops[t]!;
    const [s, e0] = span(el);
    let e = e0;
    if (o.range && (e <= o.range.start || s >= o.range.end)) continue;
    if (o.folds === 'shown' && hiddenOnPage(el)) {
      folded++;
      continue;
    }
    say();
    const r = document.createRange();
    let wrap: Element | null = null;
    let bound: Element = el;
    // The list of notes is not a block of its own: its items are, so the run of them in the part is taken as one, with
    // the rule and the list whole when the part holds every note.
    const list = el.parentElement?.matches('ol.marxy-footnotes') ? el.parentElement : null;
    if (list) {
      let tail = el;
      while (tops[t + 1]?.parentElement === list && (!o.range || span(tops[t + 1]!)[0] < o.range.end)) tail = tops[++t]!;
      e = span(tail)[1];
      const rule = list.previousElementSibling?.localName === 'hr' ? list.previousElementSibling : null;
      const all = list.firstElementChild === el && list.lastElementChild === tail;
      if (all && (!o.range || (o.range.start <= span(el)[0] && o.range.end >= e))) {
        r.setStartBefore(rule ?? list);
        r.setEndAfter(list);
      } else {
        r.setStartBefore(el);
        r.setEndAfter(tail);
        wrap = list;
        bound = list;
      }
    } else if (o.range && (s < o.range.start || e > o.range.end)) {
      const run = innerRun(el, o.range.start, o.range.end);
      if (!run) continue;
      r.setStartBefore(run[0]);
      r.setEndAfter(run[1]);
      wrap = el.contains(r.commonAncestorContainer) ? (r.commonAncestorContainer as Element) : null;
    } else r.selectNode(el);
    const html = htmlFromRange(r, true, o.folds, true);
    out.push(wrap ? inContainers(html, wrap, bound, r) : html);
    const first = o.lineOf(Math.max(s, o.range?.start ?? s));
    const last = o.lineOf(Math.max(first, Math.min(e, o.range?.end ?? e) - 1));
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i]!;
      if (n.l0 < first || n.l0 > last) continue;
      out.push(aside(n));
      notes.splice(i--, 1);
    }
  }
  say();
  if (!o.range) for (const n of notes) if (n.l0 < 0) out.push(addressed(n));
  return out.join('\n');
}

/** The page's words, as a copy of them reads: the whole page or the blocks of a part, folds as the panel's choice says. */
export function partText(article: HTMLElement, range: { readonly start: number; readonly end: number } | null, folds: Folds = 'shown'): string {
  const tops = topBlocks(article).filter((el) => {
    const [s, e] = span(el);
    return !range || (e > range.start && s < range.end);
  });
  if (tops.length === 0) return '';
  const r = document.createRange();
  if (range && tops.length === 1) {
    const run = innerRun(tops[0]!, range.start, range.end);
    if (run) {
      r.setStartBefore(run[0]);
      r.setEndAfter(run[1]);
    } else r.selectNode(tops[0]!);
  } else {
    r.setStartBefore(tops[0]!);
    r.setEndAfter(tops.at(-1)!);
  }
  const text = textFromRange(r, true, folds);
  return text.endsWith('\n') ? text : `${text}\n`;
}

/**
 * The whole page's markup, or a part's, with every row of a page that keeps only the ones near the screen. A note on a
 * line is set under it; one on a line the level hides is left out with it, as a note on a folded part is.
 */
export async function pageHtml(article: HTMLElement, o: PartOptions, signal?: AbortSignal): Promise<string> {
  if (o.range) return partHtml(article, o);
  const every = everyRowIn(article);
  if (!every) return [partHtml(article, o), ...saidLeftOut(article).map((t) => `<p>${esc(t)}</p>`)].join('\n');
  const notes = placed(o.notes);
  const on = notes.filter((n) => n.l0 >= 0);
  const after = new Map<number, string>();
  if (every.unit === 'line') for (const n of on) after.set(n.l0, (after.get(n.l0) ?? '') + aside(n));
  const { html } = await copyOfRows(every, 'html', { after, signal });
  return [html, ...(every.unit === 'row' ? on.map(aside) : []), ...notes.filter((n) => n.l0 < 0).map(addressed)].join('\n');
}

/** The whole page's words, or a part's, with every row of a page that keeps only the ones near the screen. */
export async function pageWords(article: HTMLElement, range: PartOptions['range'], folds: Folds = 'shown', signal?: AbortSignal): Promise<string> {
  if (range) return partText(article, range, folds);
  const every = everyRowIn(article);
  if (every) return `${(await copyOfRows(every, 'text', { signal })).text}\n`;
  return [partText(article, null, folds), ...saidLeftOut(article).map((t) => `${t}\n`)].join('');
}

/** The colours the page wears now, from the theme's tokens. */
export function lookColours(article: HTMLElement): ExportColourSet {
  const root = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string): string => root.getPropertyValue(name).trim() || fallback;
  return {
    bg: v('--marxy-color-bg', PAPER.bg),
    text: v('--marxy-color-text', PAPER.text),
    strong: v('--marxy-color-text-strong', PAPER.strong),
    secondary: v('--marxy-color-text-secondary', PAPER.secondary),
    rule: v('--marxy-color-rule', PAPER.rule),
    codeBg: v('--marxy-color-code-bg', PAPER.codeBg),
    face: getComputedStyle(article).fontFamily || PAPER.face,
  };
}

/** Resolves when the page `view` shows is wholly in it and every row or line of it is known, so all of it can be taken. */
export const pageStill = (view: { contentComplete(): Promise<void>; readonly host: { readonly article: HTMLElement } }): Promise<void> =>
  rowsStill(view.host.article, () => view.contentComplete());

export interface PrintChoices {
  readonly colours: 'paper' | 'look';
  readonly paper: 'A4' | 'Letter';
  readonly folds: Folds;
  readonly notes: boolean;
  readonly range: { readonly start: number; readonly end: number } | null;
}

/**
 * Whether this engine paints a ground under the whole printed sheet, its margins too (`@page { background }`). Chromium does,
 * and has CSSMarginRule since the same rework of its printing; WebKit has neither: it reads only a size and margins from
 * `@page` and leaves the margins bare. No engine answers a question about `@page` itself, so the interface stands for it.
 */
export const paintsWholeSheet = (): boolean => 'CSSMarginRule' in window;

/** Whether the pane's page is dark: the scheme its look was painted in, else the theme's. */
const isDark = (host: HTMLElement): boolean => (host.dataset.marxyScheme ? host.dataset.marxyScheme === 'night' : !isLightVariant());

/** The sheet's margin on every side, in mm. */
const MARGIN = 18;

/** Ends the print whose rules the window still wears: one window prints one page at a time. */
let printing: (() => void) | null = null;

/**
 * The pane in front through the system's print, the frame left out, with the choices of Export's Set as. A dark look needs
 * its ground under all of the sheet: without it (background graphics off, or bare margins) its pale text is on white, or a
 * dark block has a white frame. Where the engine cannot paint it, a dark look is printed in the paper colours.
 */
export function printPane(pane: { readonly host: HTMLElement; readonly article: HTMLElement; readonly scroller: HTMLElement }, c: PrintChoices): void {
  // Where the system never said that the last print was over, this one would wear its rules too, and be stripped by its timer.
  printing?.();
  const root = document.documentElement;
  const dark = c.colours === 'look' && isDark(pane.host);
  const whole = dark && paintsWholeSheet();
  const ground = whole ? getComputedStyle(pane.host).getPropertyValue('--marxy-color-bg').trim() : '';
  root.dataset.marxyPrint = dark && !whole ? 'paper' : c.colours;
  pane.host.setAttribute('data-marxy-print-pane', '');
  // `exact` is inherited: every fill on the page is printed whatever the print dialog says of background graphics.
  const exact = '-webkit-print-color-adjust: exact; print-color-adjust: exact;';
  let rules = [`@page { size: ${c.paper === 'Letter' ? 'letter' : 'A4'}; margin: ${MARGIN}mm;${whole ? ` background: ${ground}; ${exact}` : ''} }`];
  if (whole) rules.push(`@media print { :root[data-marxy-print], :root[data-marxy-print] body { background: ${ground} !important; ${exact} } }`);
  const scope = ':root[data-marxy-print] .marxy-pane[data-marxy-print-pane]';
  rules.push(paperRules(scope));
  if (c.folds === 'open') rules.push(`@media print { ${scope} :is(.marxy-fold-out, .marxy-focus-out) { display: revert !important; } }`);
  if (!c.notes) rules.push(`@media print { ${scope} .marxy-mnote { display: none !important; } }`);
  // Laid out for paper, the page may be shorter than the reader's place in it, and the engine then takes the window
  // elsewhere (WebKit to the top): it goes back as soon as the page is the window's again, before anything is drawn there.
  const { scroller } = pane;
  const top = scroller.scrollTop;
  const paper = matchMedia('print');
  let away = false;
  const goBack = (): void => {
    if (paper.matches) away = true;
    else if (away) {
      away = false;
      if (scroller.scrollTop !== top) scroller.scrollTop = top;
    }
  };
  const turned = (): void => {
    away = true;
    goBack();
    // The print was said to be over before the page was the window's again.
    if (printing !== done && !paper.matches) paper.removeEventListener('change', turned);
  };
  paper.addEventListener('change', turned);
  // What the page draws as it scrolls is all drawn for the sheet, and let go when the print is over. Such a page has no
  // cursor, so it is never printed in part.
  const every = pane.article.hidden ? null : everyRowIn(pane.article);
  const letGo = every && standForPaper(every, goBack);
  let out: HTMLElement[] = [];
  if (c.range) {
    out = topBlocks(pane.article).filter((el) => {
      const [s, e] = span(el);
      return e <= c.range!.start || s >= c.range!.end;
    });
    if (out.length) rules.push(`@media print { ${out.map((el) => `${scope} [data-marxy-s="${span(el)[0]}"][data-marxy-e="${span(el)[1]}"]`).join(', ')} { display: none !important; } }`);
  }
  const unprinted = new Set<Element>(out);
  const fitted = fitToSheet(pane.article, scope, sheetWidth(c.paper, MARGIN), (el) => {
    for (let at: Element | null = el; at && at !== pane.article; at = at.parentElement) if (unprinted.has(at)) return true;
    return c.folds === 'shown' && hiddenOnPage(el);
  });
  rules = rules.concat(fitted.rules);
  // A sheet made in script, not a <style>: the window's CSP admits no inline style element.
  let sheet: CSSStyleSheet | null = null;
  try {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(rules.join('\n'));
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  } catch {
    sheet = null;
  }
  let fallback: ReturnType<typeof setTimeout> | undefined;
  const done = (): void => {
    if (printing !== done) return;
    printing = null;
    clearTimeout(fallback);
    fitted.unmark();
    goBack();
    letGo?.();
    if (!paper.matches) paper.removeEventListener('change', turned);
    delete root.dataset.marxyPrint;
    pane.host.removeAttribute('data-marxy-print-pane');
    if (sheet) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    window.removeEventListener('afterprint', done);
  };
  printing = done;
  window.addEventListener('afterprint', done);
  // WKWebView's print() can return before the sheet has drawn the page, so the rules stay until the print
  // finishes (afterprint). The long timer is only for an engine that never fires it.
  fallback = setTimeout(done, 60_000);
  window.print();
}
