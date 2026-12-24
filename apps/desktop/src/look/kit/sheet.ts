// The specimen and Fit, each a sheet over the window: they set sample pages of their own, so they need the room, and they
// open from Look's "Try it on". A sheet is painted with the look the page wears, seen as the page is seen; closing it gives
// the keys back to where they were.
import { resolve, type LookContext, type Over, type Resolved } from '@marxy/theme';
import { btn, el, returnFocus } from '../../frame/dom.ts';
import { composing, mayAct } from '../../keys/event.ts';
import { fillLookPage } from '../../render/look-page.ts';
import { lookContext } from '../painted.ts';
import type { LookCtx } from './context.ts';
import { startFit } from './fit.ts';
import { mountSpecimen } from './specimen.ts';
import { ESSAY, KIND_OF, LANGUAGE_SPECIMENS, SPECIMENS, type SpecimenKind } from './specimens.ts';

/** A page of sample text: a box with its own scroller, painted by `paint`. */
export interface Leaf {
  /** The outer box: tokens are painted on it; it is `width` px wide at its logical size. */
  readonly el: HTMLElement;
  readonly scroller: HTMLElement;
  readonly article: HTMLElement;
  /** Resolves once the text (and its code colour) is in. */
  readonly ready: Promise<void>;
}

/** What the specimen and Fit are given besides Look itself. */
export interface SheetCtx {
  readonly look: LookCtx;
  /** The box the sheet's own page is drawn in. */
  readonly stage: HTMLElement;
  /** A sample page's logical width in px. */
  width(): number;
  contextOf(kind: SpecimenKind, width: number): LookContext;
  /** Paints `target` with the look for `ctx` and `over` (tokens and the look's attributes), and says what it resolved. */
  paint(target: HTMLElement, ctx: LookContext, over?: Over): Resolved;
  makeLeaf(kind: SpecimenKind, opts?: { readonly lang?: string; readonly short?: boolean | number; readonly width?: number }): Leaf;
  /** Keys are offered to `owner` first while the sheet is up; it says whether it took one. */
  setKeyOwner(owner: ((e: KeyboardEvent) => boolean) | null): void;
  close(): void;
}

let up: { close(): void } | null = null;

export function openSheet(look: LookCtx, which: 'specimen' | 'fit'): void {
  up?.close();
  const before = document.activeElement;
  const root = el('dialog', 'marxy-lk marxy-lk-sheet');
  const title = which === 'fit' ? 'Fit' : 'The specimen';
  root.setAttribute('aria-label', title);
  const top = el('div', 'marxy-lk-sheet-top');
  const done = btn('marxy-btn', 'Close', () => close());
  done.title = 'Back to the page (Esc)';
  const what = which === 'fit' ? 'an eye test for your own reading: nothing changes until you keep it' : `every kind of text, in ${look.look().name}`;
  top.append(el('b', '', title), el('span', 'marxy-lk-sheet-what', what), el('span', 'marxy-lk-sp'), done);
  const stage = el('div', 'marxy-lk-stage');
  root.append(top, stage);
  let owner: ((e: KeyboardEvent) => boolean) | null = null;
  const prose = look.prose() ?? ESSAY;

  function paint(target: HTMLElement, at: LookContext, over: Over = {}): Resolved {
    const r = resolve(look.state(), at, over);
    for (const [k, v] of Object.entries(r.tokens)) if (target.style.getPropertyValue(k) !== v) target.style.setProperty(k, v);
    target.setAttribute('data-marxy-look', r.look.id);
    target.setAttribute('data-marxy-scheme', r.scheme);
    // Only a leaf is indented or justified: on the sheet they would reach every leaf in it.
    const leaf = target !== root;
    if (leaf && r.look.para === 'indent' && r.subject === 'prose') target.setAttribute('data-marxy-look-para', 'indent');
    else target.removeAttribute('data-marxy-look-para');
    if (leaf && r.tokens['--marxy-justify'] === '1') target.setAttribute('data-marxy-look-align', 'justify');
    else target.removeAttribute('data-marxy-look-align');
    if (at.kind) target.setAttribute('data-marxy-kind', at.kind);
    return r;
  }

  const ctx: SheetCtx = {
    look,
    stage,
    width: () => Math.round(Math.min(1000, Math.max(520, stage.clientWidth - 48))),
    // The specimen is no file's; the reader's own prose is resolved where it is, so a rule for its folder holds.
    contextOf: (kind, width) => ({ ...lookContext(), kind: KIND_OF[kind], path: kind === 'prose' ? (look.page().path ?? '') : '', width }),
    paint,
    makeLeaf(kind, opts = {}) {
      const leaf = el('div', 'marxy-lk-leaf');
      const scroller = el('div', 'marxy-lk-scroll');
      const article = el('article', 'marxy-article');
      scroller.append(article);
      leaf.append(scroller);
      leaf.style.width = `${opts.width ?? ctx.width()}px`;
      let text = opts.lang ? (LANGUAGE_SPECIMENS[opts.lang] ?? SPECIMENS.code) : kind === 'prose' ? prose : SPECIMENS[kind];
      // A short page shows its first screenful (or about as many characters as asked, to a paragraph's end): the rest of a
      // long page is not needed in the DOM.
      const most = typeof opts.short === 'number' ? opts.short : 4000;
      if (opts.short && text.length > most) text = text.slice(0, text.indexOf('\n\n', most) + 1 || text.indexOf('\n', most) + 1 || most);
      const ready = fillLookPage(article, text).catch(() => undefined);
      return { el: leaf, scroller, article, ready };
    },
    setKeyOwner(next) {
      owner = next;
    },
    close: () => close(),
  };

  let drop: (() => void) | null = null;
  function close(): void {
    if (up !== here) return;
    up = null;
    drop?.();
    root.close();
    root.remove();
    returnFocus(before, document.body);
  }
  const here = { close };
  up = here;

  root.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (!owner?.(new KeyboardEvent('keydown', { key: 'Escape' }))) close();
  });
  root.addEventListener('keydown', (e) => {
    if (composing(e)) return;
    // An owner asks for itself which of its keys repeat.
    if (owner?.(e)) e.preventDefault();
    else if (e.key === 'Escape' && mayAct(e)) {
      e.preventDefault();
      close();
    }
    // The page under the sheet hears none of its keys.
    e.stopPropagation();
  });

  document.body.append(root);
  paint(root, { ...lookContext(), kind: null, path: null, width: 900 }, { id: look.editId(), scheme: look.scheme(), noRules: true });
  root.showModal();
  drop = which === 'fit' ? startFit(ctx) : mountSpecimen(ctx);
}
