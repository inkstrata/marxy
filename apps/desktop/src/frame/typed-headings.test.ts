// The headings of a text typed over a parse are the ones a whole parse of that text gives, for typing in several places at
// once, and each is tied to the heading of the parse it is only when it is that one. Where they are not told, none is given.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMarkdown } from '@marxy/core';
import { NOTHING, over, thenAll, type Splice } from '../drafts/patch.ts';
import { headingsOf } from './address.ts';
import { typedHeadings, type TypedHeading } from './typed-headings.ts';

const enc = new TextEncoder();
const parse = (bytes: Uint8Array) => parseMarkdown(bytes, { file: '/x.md' });
/** `edits` typed over `text`: the text after them, and what is told of its headings. */
function typed(text: string, edits: readonly { find: string; insert: string; over?: string }[]): { now: Uint8Array; told: readonly TypedHeading[] | null } {
  const bytes = enc.encode(text);
  const splices = edits.map(({ find, insert, over: taken = '' }) => {
    const start = enc.encode(text.slice(0, text.indexOf(find))).length;
    return { start, end: start + enc.encode(taken).length, text: enc.encode(insert) };
  });
  return { now: over(thenAll(NOTHING, bytes, splices), bytes), told: typedHeadings(parse(bytes), bytes, splices, {}) };
}
const plain = (headings: readonly { level: number; text: string; start: number }[]) => headings.map(({ level, text, start }) => ({ level, text, start }));

/** `parts` sections of ten paragraphs. */
const long = (parts: number): string =>
  `# Doc\n\n${Array.from({ length: parts }, (_, i) => `## Part ${i}\n\n${Array.from({ length: 10 }, (_, j) => `Paragraph ${i}.${j} of the page, long enough to be one.`).join('\n\n')}\n`).join('\n')}`;

test('typing far apart in a long file: every heading is where the typing moved it, and a typed one is no heading of the parse', () => {
  const { now, told } = typed(long(300), [
    { find: 'Paragraph 2.4', insert: 'Some words.\n\n' },
    { find: '## Part 100', insert: '## Fresh\n\nNew words.\n\n' },
    { find: '## Part 200\n', insert: '## Part two hundred\n', over: '## Part 200\n' },
  ]);
  assert.deepEqual(plain(told!), plain(headingsOf(parse(now))));
  const held = (text: string): number | null | undefined => told!.find((h) => h.text === text)?.held;
  assert.equal(held('Doc'), 0);
  assert.equal(held('Part 99'), 100);
  assert.equal(held('Fresh'), null);
  assert.equal(held('Part 100'), 101);
  assert.equal(held('Part two hundred'), null);
  assert.equal(held('Part 299'), 300);
});

test('a fence typed open high in a long file is not told; closed, it is', () => {
  assert.equal(typed(long(300), [{ find: '## Part 2\n', insert: '```\n' }]).told, null);
  const { now, told } = typed(long(300), [{ find: '## Part 2\n', insert: '```\n' }, { find: 'Paragraph 2.4', insert: '```\n\n' }]);
  assert.deepEqual(plain(told!), plain(headingsOf(parse(now))));
  assert.ok(!told!.some((h) => h.text === 'Part 2'));
});

test('front matter that stands keeps its title; a first-level heading typed under it is not told', () => {
  const text = '---\ntitle: The title\n---\n\nWords.\n\n## One\n\nMore.\n';
  const { now, told } = typed(text, [{ find: 'Words', insert: 'Some. ' }]);
  assert.deepEqual(plain(told!), plain(headingsOf(parse(now))));
  assert.equal(told![0]!.text, 'The title');
  assert.equal(typed(text, [{ find: 'Words', insert: '# First\n\n' }]).told, null);
  assert.equal(typed(text, [{ find: 'The title', insert: 'Another: ' }]).told, null);
});

/** A small deterministic generator, so a failure names a seed. */
function rng(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

test('random typing in several places: what is told is the whole parse’s, and nearly all is told', () => {
  const BLOCKS = ['# One\n', '## Two\n', '### Three\n', 'Words.\n', 'Under\n---\n', '- item\n', '- # in a list\n', '> ## quoted\n', '```\n# not\n```\n', '<div>\n', '    code\n', '| a |\n|---|\n', '[x]: y\n'];
  const TYPED = ['x', '\n', '\n\n', '# ', '## New\n\n', '---\n', '===\n', '```\n', '- ', '> ', '    ', '<!-- ', '-->', '<div>\n', 'é ', '[x]: z\n', '\n\n# Top\n\n'];
  let asked = 0;
  let untold = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const r = rng(seed * 7919);
    const text = Array.from({ length: 6 + r(400) }, () => BLOCKS[r(BLOCKS.length)]! + (r(4) === 0 ? '' : '\n')).join('');
    const bytes = enc.encode(text);
    const ast = parse(bytes);
    const splices: Splice[] = [];
    for (let at = r(bytes.length); at <= bytes.length && splices.length < 4; at += 1 + r(bytes.length)) {
      const end = r(3) === 0 ? Math.min(bytes.length, at + r(30)) : at;
      splices.push({ start: at, end, text: enc.encode(TYPED[r(TYPED.length)]!) });
      at = end;
    }
    const told = typedHeadings(ast, bytes, splices, {});
    asked++;
    if (told === null) {
      untold++;
      continue;
    }
    const now = headingsOf(parse(over(thenAll(NOTHING, bytes, splices), bytes)));
    assert.deepEqual(told.map((h) => [h.level, h.start]), now.map((h) => [h.level, h.start]), `seed ${seed}`);
    const held = headingsOf(ast);
    let last = -1;
    for (const h of told) {
      if (h.held === null) continue;
      assert.ok(h.held > last, `seed ${seed}: in order`);
      last = h.held;
      assert.deepEqual([held[h.held]!.level, held[h.held]!.text], [h.level, h.text], `seed ${seed}`);
    }
  }
  assert.ok(untold / asked < 0.05, `${untold} of ${asked} not told`);
});
