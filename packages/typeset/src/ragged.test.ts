// The ragged-right breaker, pure: the cases a reader would notice.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { Measured } from './items.ts';
import { DEFAULT_RAGGED, badness, breakRagged } from './ragged.ts';

/** Words of the given widths separated by 5 px spaces, at 17 px type. */
const para = (...widths: number[]): Measured[] =>
  widths.flatMap((width, i): Measured[] => (i === 0 ? [{ kind: 'piece', width }] : [{ kind: 'space', width: 5, fontSize: 17 }, { kind: 'piece', width }]));

test('a paragraph that fits is one line', () => {
  assert.deepEqual(breakRagged(para(10, 10, 10), 100, 17).after, []);
});

test('no line is set wider than the measure', () => {
  const tokens = para(...Array.from({ length: 60 }, (_, i) => 20 + ((i * 37) % 50)));
  const { after, overfull } = breakRagged(tokens, 300, 17);
  assert.equal(overfull, false);
  let start = 0;
  for (const end of [...after, tokens.length]) {
    let width = 0;
    for (let i = start; i < end; i++) width += tokens[i]!.kind === 'dash' ? 0 : (tokens[i] as { width: number }).width;
    assert.ok(width <= 300, `line of ${width}`);
    start = end + 1;
  }
});

/** Line widths for a set of breaks. */
function lines(tokens: readonly Measured[], after: readonly number[]): number[] {
  const widths: number[] = [];
  let start = 0;
  for (const end of [...after, tokens.length]) {
    let w = 0;
    for (let i = start; i < end; i++) { const t = tokens[i]!; if (t.kind !== 'dash') w += t.width; }
    widths.push(w);
    start = end + 1;
  }
  return widths;
}

/** First-fit, the engine's own wrapping: the bar the breaker has to clear. */
function firstFit(tokens: readonly Measured[], measure: number): number[] {
  const after: number[] = [];
  let width = 0;
  let lastSpace = -1;
  let widthAtSpace = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (t.kind === 'space') { lastSpace = i; widthAtSpace = width; width += t.width; continue; }
    if (t.kind === 'piece') {
      if (width + t.width > measure && lastSpace !== -1 && (after.length === 0 || lastSpace > after[after.length - 1]!)) {
        after.push(lastSpace);
        width = width - widthAtSpace - (tokens[lastSpace] as { width: number }).width;
      }
      width += t.width;
    }
  }
  return after;
}

/** The objective: squared (line penalty + badness) over every line but the last, at 2 em of stretch. */
const demerits = (widths: readonly number[], measure: number): number =>
  widths.slice(0, -1).reduce((sum, w) => sum + (10 + badness(measure - w, 34)) ** 2, 0);

test('never worse than first-fit on its own objective, and better on some paragraphs', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  let better = 0;
  for (let n = 0; n < 200; n++) {
    const tokens = para(...Array.from({ length: 40 + Math.floor(random() * 60) }, () => 15 + random() * 90));
    const kp = demerits(lines(tokens, breakRagged(tokens, 400, 17).after), 400);
    const ff = demerits(lines(tokens, firstFit(tokens, 400)), 400);
    assert.ok(kp <= ff + 1e-6, `paragraph ${n}: ${kp} > first-fit ${ff}`);
    if (kp < ff - 1e-6) better++;
  }
  assert.ok(better > 50, `better on only ${better} of 200`);
});

test('a word wider than the measure is flagged, with no breaks for the rest', () => {
  assert.deepEqual(breakRagged(para(20, 500, 20), 100, 17), { after: [], overfull: true });
});

test('badness is TeX’s cube, 100 at the full stretch, and goes on growing where TeX stops at 10000', () => {
  assert.equal(badness(34, 34), 100);
  assert.equal(badness(0, 34), 0);
  assert.equal(badness(340, 34), 100_000);
  assert.equal(badness(680, 34), 800_000);
});

test('the line before a long code span keeps every word that fits on it', () => {
  // "its body ends with `<!-- marxy-author run=<id> model=<model> -->` on a line of its own;" in the body face at 20 px. The
  // span does not fit beside the four words, so their line is short however it is set; "its" stood on it alone.
  const tokens = para(24, 48, 45, 45, 454, 25, 11, 37, 19, 24, 49);
  const { after } = breakRagged(tokens, 611, 20);
  assert.equal(lines(tokens, after)[0], lines(tokens, firstFit(tokens, 611))[0]);
});

test('no line runs past the measure to fill another', () => {
  // 395 px of a word and the hyphen after it run past 400; the word whole, 399, does not. The hyphen would send the last 4 px
  // down to a line with one short word on it, and however much that line gains by them it is not worth running past.
  const tokens: Measured[] = [...split(395, 4), space, { kind: 'piece', width: 30 }, space, { kind: 'piece', width: 390 }];
  assert.deepEqual(breakRagged(tokens, 400, 17), { after: [3, 5], overfull: false });
});

test('non-finite stretch is worst badness, not NaN', () => {
  assert.equal(badness(10, Number.NaN), 10000);
  assert.equal(badness(10, Number.POSITIVE_INFINITY), 10000);
  // A NaN font size makes stretch NaN; the breaker must still choose breaks, not leave every cost NaN.
  const tokens = para(40, 40, 40);
  const ok = breakRagged(tokens, 50, 17);
  const broken = breakRagged(tokens, 50, Number.NaN);
  assert.deepEqual(broken.after, ok.after);
  assert.equal(Number.isNaN(badness(10, Number.NaN)), false);
});

/** A word split at a hyphenation point: [left piece, hyphen, right piece]. */
const split = (left: number, right: number, hyphen = 6): Measured[] => [{ kind: 'piece', width: left }, { kind: 'hyphen', width: hyphen }, { kind: 'piece', width: right }];
const space: Measured = { kind: 'space', width: 5, fontSize: 17 };

test('text that sets well without hyphens gets none (TeX \\pretolerance)', () => {
  // Two 40 px words then a splittable 60 px word: 40+5+40 fills an 88 px line to within 3 px, so the
  // first pass is kept and the hyphen point is never used.
  const tokens: Measured[] = [{ kind: 'piece', width: 40 }, space, { kind: 'piece', width: 40 }, space, ...split(30, 30)];
  const { after } = breakRagged(tokens, 88, 17);
  assert.ok(after.every((i) => tokens[i]!.kind !== 'hyphen'), `broke at a hyphen: ${after}`);
});

test('a line ending in a hyphen counts the hyphen it draws', () => {
  // 50 + 5 + 30 = 85 fits 88 only without the 6 px hyphen; with it the break must not be taken.
  const tokens: Measured[] = [{ kind: 'piece', width: 50 }, space, ...split(30, 80)];
  const { after } = breakRagged(tokens, 88, 17, { ...DEFAULT_RAGGED, pretolerance: -1 });
  const drawn = lines(tokens, after).map((w, k) => w + (tokens[after[k]!]?.kind === 'hyphen' ? 6 : 0));
  assert.ok(drawn.every((w) => w <= 88), `a line overran the measure: ${drawn}`);
});

test('two hyphenated lines in a row cost \\doublehyphendemerits, as two dashes do', () => {
  const tokens: Measured[] = [...split(40, 40), space, ...split(40, 40), space, { kind: 'piece', width: 40 }];
  const cheap = breakRagged(tokens, 50, 17, { ...DEFAULT_RAGGED, pretolerance: -1, doubleDashDemerits: 0 });
  const dear = breakRagged(tokens, 50, 17, { ...DEFAULT_RAGGED, pretolerance: -1, doubleDashDemerits: 1e9 });
  const hyphenRuns = (after: readonly number[]): number => after.filter((i, k) => k > 0 && tokens[i]!.kind === 'hyphen' && tokens[after[k - 1]!]!.kind === 'hyphen').length;
  assert.ok(hyphenRuns(dear.after) <= hyphenRuns(cheap.after));
  assert.equal(hyphenRuns(dear.after), 0);
});
