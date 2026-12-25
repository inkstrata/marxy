// What the specimen's page and Fit's share: the box each fills its pane with, and a leaf, a page of sample text set by the
// app's own typesetting inside it and painted by itself, so that several looks or several kinds of text stand on one pane.
import { adoptRuntimeSheet } from '@marxy/theme/src/loader.ts';
import type { Resolved } from '@marxy/theme';
import { el } from '../../frame/dom.ts';
import { fillLookPage } from '../../render/look-page.ts';
import { clearEl, paintEl } from '../apply.ts';
import css from './kit.css?inline';
import { KIND_OF, type SpecimenKind } from './specimens.ts';

/** A page of sample text: a box with its own scroller. */
export interface Leaf {
  /** The outer box: tokens are painted on it. */
  readonly el: HTMLElement;
  readonly scroller: HTMLElement;
  readonly article: HTMLElement;
  /** Resolves once the text (and its code colour) is in. */
  readonly ready: Promise<void>;
}

/** The box a page of Look's own fills its pane with. */
export function ownPage(): HTMLElement {
  adoptRuntimeSheet(document, 'marxy-look-kit-style', css);
  return el('div', 'marxy-lk marxy-lk-own');
}

export function makeLeaf(kind: SpecimenKind, text: string): Leaf {
  const leaf = el('div', 'marxy-lk-leaf');
  leaf.setAttribute('data-marxy-kind', KIND_OF[kind]);
  const scroller = el('div', 'marxy-lk-scroll');
  const article = el('article', 'marxy-article');
  scroller.append(article);
  leaf.append(scroller);
  return { el: leaf, scroller, article, ready: fillLookPage(article, text).catch(() => undefined) };
}

/** Paints `leaf` with `r`, or takes the paint off it so that it wears what the page around it wears. */
export function paintLeaf(leaf: Leaf, r: Resolved | null): void {
  if (r) paintEl(leaf.el, r);
  else clearEl(leaf.el);
}

/** The opening of `text`: about `most` characters, to a paragraph's end where there is one. */
export function opening(text: string, most: number): string {
  if (text.length <= most) return text;
  return text.slice(0, text.indexOf('\n\n', most) + 1 || text.indexOf('\n', most) + 1 || most);
}
