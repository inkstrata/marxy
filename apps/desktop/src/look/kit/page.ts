// Page, a section of the dials: the measure (its count shown at the edge on the page
// while the dial is held), where the column sits in the window, paragraphs, alignment and figures.
import { adoptRuntimeSheet } from '@marxy/theme/src/loader.ts';
import { el } from '../../frame/dom.ts';
import type { LookCtx, LookSection } from './context.ts';
import { row, segmented, syncSeg } from './controls.ts';
import css from './tone-type-page.css?inline';
import { lookDial } from './type.ts';

// The app holds the column to 45 to 80 characters; a width of 40 to 96 would show values the page never takes.
const MIN = 45;
const MAX = 80;

export const mountPage: LookSection = (host: HTMLElement, ctx: LookCtx) => {
  adoptRuntimeSheet(document, 'marxy-lk-tpp-style', css);
  let held = false;
  const measure = lookDial(ctx, 'measure', {
    label: 'Measure',
    min: MIN,
    max: MAX,
    step: 1,
    say: (v) => `${v} characters`,
    note: ' ',
    hold: (on, v) => {
      held = on;
      ctx.showMeasure(on ? v : null);
    },
    set: (v) => {
      if (held) ctx.showMeasure(v);
    },
  });
  const measureNote = measure.el.querySelector<HTMLElement>('.marxy-lk-dial-note')!;

  const look0 = ctx.look();
  const PARA = [['space', 'Spaced'], ['indent', 'Indented']] as const;
  const ALIGN = [['left', 'Ragged'], ['justify', 'Justified']] as const;
  const FIGS = [['lining', 'Lining'], ['old', 'Old style']] as const;
  const para = segmented('Paragraphs', PARA, look0.para, (v) => ctx.set('para', v));
  const align = segmented('Alignment', ALIGN, look0.align, (v) => ctx.set('align', v));
  const figs = segmented('Figures', FIGS, look0.figures ?? 'lining', (v) => ctx.set('figures', v));
  // Where the column sits is the reader's, like the window it follows: it is written to config.toml, never to the look.
  const PLACES = [['offset', 'Offset'], ['left', 'Left'], ['centred', 'Centred']] as const;
  const place = segmented('Column', PLACES, ctx.column(), (v) => ctx.setColumn(v));
  const note = (text: string): HTMLElement => el('p', 'marxy-lk-page-note', text);
  const sample = el('span', 'marxy-lk-page-figs', '1984 · 3,750');

  const mCol = el('div', 'marxy-lk-col marxy-lk-page-measure');
  mCol.append(
    el('div', 'marxy-lk-h', 'Line'),
    measure.el,
    row('Column', place),
    note('Where the text sits in a wide window: Offset keeps it near the start and gives the rest to notes and wide blocks. Yours, not the look’s.'),
  );
  const pCol = el('div', 'marxy-lk-col marxy-lk-page-col');
  pCol.append(el('div', 'marxy-lk-h', 'Paragraphs'), row('New paragraph', para), note('Indents mark a new paragraph the way books do; spaced paragraphs suit working documents.'));
  const aCol = el('div', 'marxy-lk-col marxy-lk-page-col');
  aCol.append(el('div', 'marxy-lk-h', 'Alignment'), row('Lines', align), note(`Justified lines, with hyphens, only at ${MIN} characters or more; shorter lines stay ragged.`));
  const fCol = el('div', 'marxy-lk-col marxy-lk-page-col');
  fCol.append(el('div', 'marxy-lk-h', 'Figures'), row('Numbers', figs), row('As set', sample), note('Old style applies to articles only; working documents keep lining figures.'));
  host.append(mCol, pCol, aCol, fCol);

  const sync = (): void => {
    const look = ctx.look();
    const res = ctx.resolved();
    measure.sync(look);
    const f = res.facts;
    measureNote.textContent = !f.chars
      ? 'This kind of text runs to the edge; the measure is for prose.'
      : f.chars !== look.measure
        ? `This page shows ${f.chars}: ${res.why.some((w) => w.rule === 'lean') ? 'leaning back keeps lines short' : res.why.some((w) => w.rule === 'working') ? 'a working document gets a wider measure' : 'a rule adapts it'}.`
        : `Counted from the face, not ch; ${MIN} to ${MAX}. You can also drag its edge on the page.`;
    syncSeg(place, PLACES.map(([v]) => v), ctx.column());
    syncSeg(para, PARA.map(([v]) => v), look.para);
    syncSeg(align, ALIGN.map(([v]) => v), look.align);
    syncSeg(figs, FIGS.map(([v]) => v), look.figures ?? 'lining');
    sample.style.fontVariantNumeric = (look.figures ?? 'lining') === 'old' ? 'oldstyle-nums' : 'lining-nums';
  };
  sync();
  const off = ctx.onPaint(sync);
  return () => {
    off();
    if (held) ctx.showMeasure(null);
  };
};
