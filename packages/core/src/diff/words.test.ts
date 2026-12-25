import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cpuNow } from '../testing/cpu-clock.ts';
import { budget } from '../util/budget.ts';
import { common, commonByEdits, commonOfLines, pairChangedLines, wordTokens, wordWork } from './words.ts';

const changed = (tokens: readonly string[], marks: readonly boolean[]): string[] => tokens.filter((_, k) => marks[k]);

test('tokens cover the line: words, runs of space, and each other character', () => {
  const line = '- Expected downtime is **about 10** minutes.';
  assert.equal(wordTokens(line).join(''), line);
  assert.deepEqual(wordTokens('a, b'), ['a', ',', ' ', 'b']);
});

test('each added line pairs with the removed line most like it, and only the words that differ are marked', () => {
  const pairs = pairChangedLines(
    ['Two blockers remain.', 'Expected downtime is about 10 minutes.'],
    ['Expected downtime is under 4 minutes.'],
  );
  assert.equal(pairs.length, 1);
  const [p] = pairs;
  assert.equal(p!.del, 1);
  assert.deepEqual(changed(p!.delTokens, p!.delChanged), ['about', '10']);
  assert.deepEqual(changed(p!.addTokens, p!.addChanged), ['under', '4']);
});

test('a rewrite, an unchanged line and a change only in space are left whole', () => {
  assert.deepEqual(pairChangedLines(['The cat sat on the mat.'], ['Deploys run at noon on Fridays.']), []);
  assert.deepEqual(pairChangedLines(['same words here'], ['same words here']), []);
  assert.deepEqual(pairChangedLines(['a  b c'], ['a b c']), []);
});

test('tokens stop at the limit', () => {
  assert.deepEqual(wordTokens('a b c d', 3), ['a', ' ', 'b']);
  assert.deepEqual(wordTokens('a b', 10), ['a', ' ', 'b']);
});

test('one word changed in a paragraph of a thousand is marked on both sides; a paragraph rewritten is left whole', () => {
  const words = Array.from({ length: 1000 }, (_, i) => `word${i}`);
  const edited = words.map((w, i) => (i === 700 ? 'changed' : w));
  const said = (list: readonly string[]): string => `${list.join(' ')}.`;
  const [pair, ...rest] = pairChangedLines([said(words)], [said(edited)]);
  assert.equal(rest.length, 0);
  assert.deepEqual(pair!.delTokens.filter((_, i) => pair!.delChanged[i]), ['word700']);
  assert.deepEqual(pair!.addTokens.filter((_, i) => pair!.addChanged[i]), ['changed']);
  assert.equal(pair!.addTokens.join(''), said(edited));
  assert.deepEqual(pairChangedLines([said(words)], [said(words.map((w) => `${w}x`))]), []);
});

test('words changed far apart in one long paragraph are each marked, on both sides', () => {
  const words = Array.from({ length: 1000 }, (_, i) => `word${i % 90}`);
  const edited = words.flatMap((w, i) => (i === 40 ? ['first'] : i === 500 ? [] : i === 700 ? [w, 'put', 'in'] : i === 960 ? ['last'] : [w]));
  const [pair, ...rest] = pairChangedLines([words.join(' ')], [edited.join(' ')]);
  assert.equal(rest.length, 0);
  assert.deepEqual(changed(pair!.delTokens, pair!.delChanged), ['word40', 'word50', 'word60']);
  assert.deepEqual(changed(pair!.addTokens, pair!.addChanged), ['first', 'put', 'in', 'last']);
  // What is not marked reads the same on both sides.
  const kept = (tokens: readonly string[], marks: readonly boolean[]): string => tokens.filter((t, k) => !marks[k] && t.trim() !== '').join(' ');
  assert.equal(kept(pair!.delTokens, pair!.delChanged), kept(pair!.addTokens, pair!.addChanged));
});

test('walked edit by edit, two lines keep as many tokens as the table of them does, and the same text on both sides', () => {
  let seed = 7;
  const upTo = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
  // A token as the lines hold it: a number for each text, a run of space below zero.
  const token = (words: number): number => (upTo(2) === 0 ? -1 : 1 + upTo(words));
  const line = (length: number, words: number): number[] => Array.from({ length }, () => token(words));
  for (let round = 0; round < 400; round++) {
    const words = 1 + upTo(12);
    const a = Int32Array.from(line(upTo(40), words));
    // Half the time a line of its own, else the first with some of its tokens changed, put in or taken out.
    const b = Int32Array.from(round % 2 === 0 ? line(upTo(40), words) : [...a].flatMap((w) => [[w], [w], [w], [99], [], [w, 99]][upTo(6)]!));
    const table = common(a, b);
    const walked = commonByEdits(a, b, wordWork())!;
    const said = `${a.join(' ')} / ${b.join(' ')}`;
    const kept = (tokens: Int32Array, keep: readonly boolean[]): number[] => [...tokens].filter((_, k) => keep[k]);
    assert.equal(kept(a, walked.keepA).length, kept(a, table.keepA).length, said);
    assert.deepEqual(kept(a, walked.keepA), kept(b, walked.keepB), said);
    assert.equal(walked.sameWords, kept(a, walked.keepA).filter((w) => w > 0).length, said);
    assert.deepEqual([walked.keepA.length, walked.keepB.length], [a.length, b.length], said);
  }
});

test('what two lines share at their ends is set aside, and the tokens kept are those of the whole table', () => {
  let seed = 11;
  const upTo = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
  let shared = 0;
  for (let round = 0; round < 3000; round++) {
    // Few different words, so a word of the shared end is often in the middle too.
    const words = 1 + upTo(round % 2 === 0 ? 3 : 15);
    const token = (): number => (upTo(3) === 0 ? -1 : 1 + upTo(words));
    const a = Array.from({ length: 1 + upTo(24) }, token);
    const b = round % 3 === 0 ? Array.from({ length: 1 + upTo(24) }, token) : a.flatMap((t) => [[t], [t], [t], [t], [99], [], [t, token()]][upTo(7)]!);
    if (a[0] === b[0] || a.at(-1) === b.at(-1)) shared++;
    const [x, y] = [Int32Array.from(a), Int32Array.from(b)];
    assert.deepEqual(commonOfLines(x, y, wordWork()), common(x, y), `${a.join(' ')} / ${b.join(' ')}`);
  }
  assert.ok(shared > 1000, `${shared}`);
});

test('a long text with two words changed in each paragraph is marked to its end', () => {
  for (const [count, length] of [[600, 100], [300, 180]] as const) {
    const work = wordWork();
    for (let k = 0; k < count; k++) {
      const was = Array.from({ length }, (_, i) => `w${(i * 7 + k * 13) % 900}`);
      const now = was.map((w, i) => (i === (k * 31) % length || i === (k * 31 + 47) % length ? 'new' : w));
      const [pair] = pairChangedLines([was.join(' ')], [now.join(' ')], work);
      assert.deepEqual(pair && changed(pair.addTokens, pair.addChanged), ['new', 'new'], `paragraph ${k} of ${count}, ${length} words each`);
    }
  }
});

test('runs of empty lines are work too', () => {
  const empty = new Array<string>(40).fill('');
  const work = wordWork();
  let runs = 0;
  while (!work.hit && runs < 30_000) {
    assert.deepEqual(pairChangedLines(empty, empty, work), []);
    runs++;
  }
  assert.ok(runs < 5000, `${runs} runs`);
});

test('two long lines with nothing in common are given up on within the steps of one pair', () => {
  const a = Int32Array.from({ length: 4000 }, (_, i) => i + 1);
  const work = budget(2_000_000);
  assert.equal(commonByEdits(a, a.map((w) => w + 5000), work), null);
  const given = work.used;
  assert.ok(given <= 800_000, `${given}`);
  // A pair that is read costs what was walked, and one there is no room for is not begun.
  assert.equal(commonByEdits(a, a.map((w, i) => (i === 10 || i === 3990 ? 9999 : w)), work)?.sameWords, 3998);
  assert.ok(work.used - given < 25_000, `${work.used - given}`);
  assert.equal(work.hit, false);
  assert.equal(commonByEdits(a, a, budget(100_000)), null);
});

test('the runs of one diff share one allowance: what is past it is left whole, and what is before it is marked as ever', () => {
  const small: [string[], string[]] = [['The cat sat on the mat.'], ['The dog sat on the mat.']];
  const heavy = (seed: number): string[] => Array.from({ length: 40 }, (_, j) => Array.from({ length: 200 }, (_, i) => `${(i * seed + j) % 7}`).join(' '));
  const work = wordWork();
  assert.equal(pairChangedLines(...small, work).length, 1);
  const alone = pairChangedLines(heavy(2).slice(0, 5), heavy(3).slice(0, 5));
  assert.ok(alone.length > 0);
  assert.deepEqual(pairChangedLines(heavy(2).slice(0, 5), heavy(3).slice(0, 5), work), alone);
  assert.equal(work.hit, false);
  // A run cut short keeps the pairs it was sure of: each added line of those was held against every line left.
  for (let k = 0; k < 20 && !work.hit; k++) pairChangedLines(heavy(3 + k), heavy(4 + k), work);
  assert.equal(work.hit, true);
  assert.ok(work.used <= work.limit);
  assert.deepEqual(pairChangedLines(...small, work), []);
  assert.equal(pairChangedLines(...small).length, 1);
});

test('a line the work ran out on is not paired with the best of the lines it was held against', () => {
  const words = (first: string): string => `${first} ${Array.from({ length: 30 }, (_, i) => `w${i}`).join(' ')}`;
  const near = `${words('x').replace('w3 ', 'q ').replace('w9 ', 'q ')}`;
  const dels = [near, words('x')];
  const adds = [words('y')];
  assert.equal(pairChangedLines(dels, adds)[0]?.del, 1);
  const spent = wordWork();
  pairChangedLines(dels, adds, spent);
  // Room for the first comparison and not the second.
  assert.deepEqual(pairChangedLines(dels, adds, budget(spent.used - 100)), []);
});

test('a run of very long changed lines is left whole, in time bounded by the token cap', () => {
  const long = (w: string): string => `${w} `.repeat(200_000);
  const dels = Array.from({ length: 40 }, (_, i) => long(`old${i}`));
  const adds = Array.from({ length: 40 }, (_, i) => long(`new${i}`));
  // CPU time of the fastest of three runs: a pause on a shared runner lands on one run, not all of them.
  let best = Number.POSITIVE_INFINITY;
  for (let run = 0; run < 3; run++) {
    const start = cpuNow();
    assert.deepEqual(pairChangedLines(dels, adds), []);
    best = Math.min(best, cpuNow() - start);
  }
  // Tokenising every line whole is about 32 million tokens; capped it is a few thousand. Generous for a hosted runner.
  assert.ok(best < 1000, `took ${Math.round(best)} ms`);
});

test('a removed line is used once', () => {
  const pairs = pairChangedLines(['one two three four'], ['one two three five', 'one two three six']);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0]!.add, 0);
});
