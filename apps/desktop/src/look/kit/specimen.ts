// The specimen (`marxy:specimen`), a page of the app's own in the window's look: one long proof, read top to bottom, in
// which every kind of text follows the last at its true width (prose, code, data, a table, a log, a patch, a talk, and
// a few lines in each language with a palette), each set as the look sets that kind. Not a grid: a theme is judged the
// way it is read, a page at a time. It is painted with the pane it stands on, so a dial, a look tried and a view of Day or
// Night reach every page of it, whether Look is open or not.
import { LANG_PALETTES } from '@marxy/theme';
import { adoptRuntimeSheet } from '@marxy/theme/src/loader.ts';
import { btn, el } from '../../frame/dom.ts';
import type { AppPageHandle } from '../../viewers/app-pages.ts';
import { lookPainter } from '../paint.ts';
import { makeLeaf, opening, ownPage, paintLeaf, type Leaf } from './leaves.ts';
import css from './specimen.css?inline';
import { ESSAY, KIND_NAMES, KIND_OF, LANGUAGE_SPECIMENS, SPECIMENS, type SpecimenKind } from './specimens.ts';

const LINES = 4;

/** The first few lines of each language's specimen, each under its name, in the palettes' order. */
function languagesPage(): string {
  const parts: string[] = [];
  for (const [id, pal] of Object.entries(LANG_PALETTES)) {
    const spec = LANGUAGE_SPECIMENS[id];
    if (!spec) continue;
    // scale: a sample of a dozen lines written for Marxy
    const lines = spec.split('\n');
    const body = lines.slice(1, -1).filter((l) => l.trim() !== '').slice(0, LINES);
    // scale: the first four lines of a sample
    parts.push(`#### ${pal.name}`, '', lines[0]!, ...body, '```', '');
  }
  return parts.join('\n');
}

interface Section {
  readonly kind: SpecimenKind;
  readonly el: HTMLElement;
  readonly frame: HTMLElement;
  readonly leaf: Leaf;
}

/** A page's logical width, by the room it has: never so narrow that its kind cannot be judged. */
const widthIn = (room: number): number => Math.round(Math.min(1000, Math.max(520, room - 48)));

/** Draws the specimen into its page's column. */
export function mountSpecimen(host: HTMLElement): AppPageHandle | undefined {
  const painter = lookPainter();
  if (!painter) return undefined;
  adoptRuntimeSheet(document, 'marxy-lk-galley-style', css);
  const column = el('div', 'marxy-lk-galley');
  column.tabIndex = 0;
  column.setAttribute('aria-label', 'The specimen: every kind of text in the look');
  const sections: Section[] = [];
  // In the document before any page is made: the highlighter drops a queued job whose block is not connected when the next
  // one arrives (highlight.ts dropClosedJobs), so each page goes in before the next is filled, or only the last is coloured.
  const stage = ownPage();
  stage.append(column);
  host.replaceChildren(stage);
  const width = (): number => widthIn(stage.clientWidth);
  const kinds: (readonly [SpecimenKind, string, boolean])[] = [...KIND_NAMES.map(([k, n]) => [k, n, false] as const), ['code', 'Languages', true]];
  // A line of the proof's own contents: each name scrolls to its page.
  const index = el('nav', 'marxy-lk-galley-index');
  index.setAttribute('aria-label', 'The kinds of text in the specimen');
  column.append(index);
  for (const [kind, name, langs] of kinds) {
    const sec = el('section', 'marxy-lk-galley-sec');
    sec.dataset.marxyKind = langs ? 'languages' : kind;
    const head = el('div', 'marxy-lk-galley-h');
    head.append(el('span', 'marxy-lk-galley-name', name));
    const frame = el('div', 'marxy-lk-galley-page');
    sec.append(head, frame);
    column.append(sec);
    const leaf = makeLeaf(kind, langs ? languagesPage() : kind === 'prose' ? opening(ESSAY, 1400) : opening(SPECIMENS[kind], 4000));
    leaf.el.style.width = `${width()}px`;
    frame.append(leaf.el);
    sections.push({ kind, el: sec, frame, leaf });
    index.append(btn('marxy-lk-galley-to', name, () => {
      sec.scrollIntoView({ block: 'start', behavior: 'smooth' });
      for (const s of sections) s.el.toggleAttribute('data-marxy-on', s.el === sec);
    }));
    void leaf.ready.then(() => {
      if (langs) for (const h of leaf.article.querySelectorAll('h4')) h.classList.add('marxy-lk-galley-langh');
      size();
    });
  }

  /** Each page at its logical width, scaled to the column when the column is narrower; its frame as tall as it reads. */
  function size(): void {
    const W = width();
    const avail = column.clientWidth - 48;
    if (avail <= 0) return;
    const s = Math.min(1, avail / W);
    // Writes, then every read, then writes: one layout for all eight pages, not one for each.
    for (const sec of sections) {
      const width = `${W}px`;
      const transform = s < 0.995 ? `scale(${s})` : '';
      if (sec.leaf.el.style.width !== width) sec.leaf.el.style.width = width;
      if (sec.leaf.el.style.transform !== transform) sec.leaf.el.style.transform = transform;
    }
    // scale: nine sample pages, read together after every write
    const heights = sections.map((sec) => sec.leaf.el.offsetHeight);
    sections.forEach((sec, i) => {
      const w = `${Math.round(W * s)}px`;
      const h = `${Math.ceil(heights[i]! * s)}px`;
      if (sec.frame.style.width !== w) sec.frame.style.width = w;
      if (sec.frame.style.height !== h) sec.frame.style.height = h;
    });
  }
  const grow = new ResizeObserver(() => size());
  grow.observe(column);
  for (const sec of sections) grow.observe(sec.leaf.el);

  /** Every page as this pane is painted, each kind by its rules; none is a file's, so no rule of a folder holds. */
  function paint(): void {
    const pane = host.closest<HTMLElement>('.marxy-pane');
    if (!pane) return;
    const W = width();
    for (const sec of sections) paintLeaf(sec.leaf, painter!.sample(pane, { kind: KIND_OF[sec.kind], path: '', width: W }));
    size();
  }
  const off = painter.onPaint(paint);
  paint();
  column.focus({ preventScroll: true });

  return {
    subject: () => null,
    destroy() {
      off();
      grow.disconnect();
    },
  };
}
