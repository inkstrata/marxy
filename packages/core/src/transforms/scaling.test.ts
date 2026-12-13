// Every transform's cost grows with the text, not with its square. The result sheet runs a transform on the
// whole document at once, so a step that rescans the text per list, table or heading freezes the window on a large file.
// The check is a ratio, not a time budget, so a slow machine does not fail it: four times the text may take
// at most ten times as long. A quadratic step takes about sixteen times as long. The sizes are large enough that even the
// cheapest transform takes a millisecond or more on the small one: at 20 KB it took 0.3 ms, where a shared runner's cache
// and memory made the 200 KB run 3 times slower than linear, and ratios of 31 to 38 failed a bound of 30 (on Linux, and
// on Windows in another run). A transform over the bound is timed again at 1.6 MB and fails only if that segment is steep too.
// Time is this thread's CPU time (testing/growth.ts, which also handles the Windows clock tick), and each size keeps its
// fastest run, taken in rounds that alternate the sizes: a busy runner only ever makes a run slower, while a quadratic
// step is slow in every round, so the minimum still shows it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cpuMsPerRun, growth } from '../testing/growth.ts';
import { parseMarkdown } from '../parse/parse.ts';
import { parseText, withParse } from './prose.ts';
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
const SMALL = textOf(100_000);
const LARGE = textOf(400_000);
const BOUND = 10;
const FLOOR_MS = 5;
const ROUNDS = 4;

const HUGE_BYTES = 1_600_000;

/** A transform over `BOUND` from 100 KB to 400 KB is steep again from 400 KB to 1.6 MB, or it is only a memory step. */
const steep = (a: number, b: number): boolean => b > FLOOR_MS && b > BOUND * a;

test('ten times as many list items take at most fourteen times as long to parse', () => {
  // mdast-util-from-markdown before 2.1.0 spliced into its whole event list once per list item: 39 times as long here,
  // against 11 since. Lists alone, because that is where it was quadratic. Linear parsing measures about 8 here, so the
  // bound of 14 leaves it room and still catches a quadratic that adds about as much as the parse itself costs.
  const enc = new TextEncoder();
  const g = growth((bytes) => enc.encode('* one\n* two\n\npara\n\n'.repeat(bytes / 20)), (input) => parseMarkdown(input), {
    small: 20_000,
    factor: 10,
    runs: 3,
  });
  assert.ok(g.largeMs < 14 * g.smallMs, `parse: ${g.smallMs.toFixed(0)} ms at 20 KB, ${g.largeMs.toFixed(0)} ms at 200 KB`);
});

test('four times the text takes at most ten times as long, for every transform', () => {
  // The parse is checked above. Here each run is handed the text's own parse, so a step that rescans the text once per node
  // is not hidden behind it, and no run pays for the parse a transform before it left in the cache (strip-frontmatter and
  // strip-citations replace it with the parse of their own result). The parse is made once per size, outside every clock.
  const parsed = [SMALL, LARGE].map((text) => ({ text, doc: parseText(text) }));
  const time = (id: string, which: 0 | 1): number => {
    const { text } = parsed[which]!;
    return cpuMsPerRun(() => withParse(text, parsed[which], () => runTransform(id, text, { lang: 'sh' })));
  };
  const small = new Map<string, number>();
  const large = new Map<string, number>();
  const keep = (m: Map<string, number>, id: string, ms: number): void => void m.set(id, Math.min(m.get(id) ?? Infinity, ms));
  // A round takes both sizes of a transform. One round settles every transform that looks linear; one that looks
  // too steep gets more rounds, so a busy moment can spoil a round of it but not all of them, while a quadratic step is
  // steep in every round and its minimum stays steep.
  const flagged = (id: string): boolean => large.get(id)! > FLOOR_MS && large.get(id)! > BOUND * small.get(id)!;
  let suspects = TRANSFORMS.map(({ id }) => id);
  for (let round = 0; round < ROUNDS && suspects.length > 0; round++) {
    for (const id of suspects) {
      keep(small, id, time(id, 0));
      keep(large, id, time(id, 1));
    }
    suspects = suspects.filter(flagged);
  }
  // A ratio over the bound at 100 KB to 400 KB can be a step in the memory hierarchy rather than the transform: the parse
  // holds about 45 MB per MB of text, so 18 MB of it falls out of a loaded runner's cache share and TLB reach, and
  // linear work measured 2 to 3 times over its ratio there. A step is at one working-set size, so it inflates one segment.
  // Whatever is still over the bound is timed at 1.6 MB too (72 MB, past every cache share, where linear work reads
  // 4 to 5) and fails only if 400 KB to 1.6 MB is over the bound as well; quadratic work is steep in both segments.
  // Linear transforms never pay for the 1.6 MB run. Under 5 ms a ratio is mostly noise, and nothing that fast freezes a window.
  const bad: string[] = [];
  const over = TRANSFORMS.map(({ id }) => id).filter(flagged);
  if (over.length > 0) {
    const text = textOf(HUGE_BYTES);
    const huge = { text, doc: parseText(text) };
    const hugeMs = new Map<string, number>();
    for (let round = 0; round < 2; round++) {
      for (const id of over) {
        keep(large, id, time(id, 1));
        keep(hugeMs, id, cpuMsPerRun(() => withParse(text, huge, () => runTransform(id, text, { lang: 'sh' }))));
      }
    }
    for (const id of over) {
      if (steep(large.get(id)!, hugeMs.get(id)!)) {
        bad.push(`${id}: ${small.get(id)!.toFixed(2)} ms at 100 KB, ${large.get(id)!.toFixed(1)} ms at 400 KB, ${hugeMs.get(id)!.toFixed(0)} ms at 1.6 MB`);
      }
    }
  }
  assert.deepEqual(bad, [], 'superlinear transforms');
});
