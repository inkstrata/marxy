// Every transform's cost grows with the text, not with its square. The result sheet runs a transform on the
// whole document at once, so a step that rescans the text per list, table or heading freezes the window on a large file.
// The check is a ratio, not a time budget, so a slow machine does not fail it: ten times the text may take
// at most thirty times as long. A quadratic step takes about a hundred times as long.
// Time is this thread's CPU time, and each size keeps its fastest run, taken in rounds that alternate the sizes: a busy
// runner only ever makes a run slower, while a quadratic step is slow in every round, so the minimum still shows it.
// The texts are kept small enough that a whole round takes a few seconds even where nothing is linear to spare.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CPU_TICK_MS, cpuNow } from '../testing/cpu-clock.ts';
import { parseMarkdown } from '../parse/parse.ts';
import { parseText } from './prose.ts';
import { TRANSFORMS, runTransform } from './registry.ts';

// One of everything a transform reads structure from: lists of each kind, nested and side by side, tables, ATX and
// setext headings, code, math, footnotes, quotes, rules and prose with marks.
const BLOCK = [
  '## Section',
  '',
  'Some *prose* with **bold**, a [link](https://example.com), a citation [1], an emoji 🚀 and "quotes" -- here...',
  'Is this a question?',
  '',
  '* one',
  '* two',
  '  + nested',
  '+ three',
  '',
  '1. first',
  '2. second',
  '',
  '| a | b |',
  '|---|---|',
  '| 1 | =2 |',
  '',
  '```sh',
  '$ echo hi',
  '```',
  '',
  'Setext',
  '------',
  '',
  '> quoted `src/a.ts`',
  '',
  '$$',
  'x^2',
  '$$',
  '',
  '- [ ] a task[^n]',
  '',
  '[^n]: a note',
  '',
  '***',
  '',
].join('\n');

const textOf = (bytes: number): string => `---\ntitle: scaling\n---\n\n${BLOCK.repeat(Math.ceil(bytes / BLOCK.length))}`;
const SMALL = textOf(10_000);
const LARGE = textOf(100_000);
const ROUNDS = 3;

/** The time one call of `f` takes, in ms: CPU time, which a busy runner does not stretch; on Windows, where the CPU clock moves in 15 ms ticks and reads a fast step as 0, the wall clock (the minimum of several rounds still drops a busy moment). */
function cpuTime(f: () => void): number {
  const clock = CPU_TICK_MS > 0 ? (): number => performance.now() : cpuNow;
  const start = clock();
  f();
  return clock() - start;
}

/** Ratios over thirty (the small side counted as at least a millisecond, below which the clock and a busy machine decide it), where the large run took long enough (over `floor` ms) for the ratio to mean something. */
const superlinear = (rows: { id: string; small: number; large: number }[], floor: number): string[] =>
  rows
    .filter(({ small, large }) => large > floor && large > 30 * Math.max(small, 1))
    .map(({ id, small, large }) => `${id}: ${small.toFixed(1)} ms at 10 KB, ${large.toFixed(0)} ms at 100 KB`);

test('ten times as many list items take at most twenty times as long to parse', () => {
  // mdast-util-from-markdown before 2.1.0 spliced into its whole event list once per list item: 39 times as long here,
  // against 11 since. Lists alone, because that is where it was quadratic; the tighter ratio because the parse's fixed
  // cost hides some of the curve at these sizes.
  const enc = new TextEncoder();
  const lists = (bytes: number): Uint8Array => enc.encode('* one\n* two\n\npara\n\n'.repeat(bytes / 20));
  const [smallIn, largeIn] = [lists(20_000), lists(200_000)];
  parseMarkdown(smallIn); // warms the code, untimed
  let small = Infinity;
  let large = Infinity;
  for (let i = 0; i < 3; i++) {
    small = Math.min(small, cpuTime(() => parseMarkdown(smallIn)));
    large = Math.min(large, cpuTime(() => parseMarkdown(largeIn)));
  }
  assert.ok(large < 20 * small, `parse: ${small.toFixed(0)} ms at 20 KB, ${large.toFixed(0)} ms at 200 KB`);
});

test('ten times the text takes at most thirty times as long, for every transform', () => {
  // The parse is checked above. Here it is done before the clock starts (prose.ts keeps the last one, and the text is LF
  // with no BOM, so the transform's own parseText finds it), so a step that rescans the text once per node is not hidden
  // behind it. A round parses a size once and runs every transform on it, so the parse is paid twice a round, not once
  // per run.
  const run = (id: string, text: string): number => cpuTime(() => runTransform(id, text, { lang: 'sh' }));
  const small = new Map<string, number>();
  const large = new Map<string, number>();
  const keep = (m: Map<string, number>, id: string, ms: number): void => void m.set(id, Math.min(m.get(id) ?? Infinity, ms));
  // The first round is untimed: it warms the code.
  for (let round = -1; round < ROUNDS; round++) {
    parseText(SMALL);
    for (const { id } of TRANSFORMS) if (round >= 0) keep(small, id, run(id, SMALL)); else run(id, SMALL);
    parseText(LARGE);
    for (const { id } of TRANSFORMS) if (round >= 0) keep(large, id, run(id, LARGE)); else run(id, LARGE);
  }
  const rows = TRANSFORMS.map(({ id }) => ({ id, small: small.get(id)!, large: large.get(id)! }));
  // Under 10 ms the ratio is mostly noise, and nothing that fast freezes a window.
  assert.deepEqual(superlinear(rows, 10), [], 'superlinear transforms');
});
