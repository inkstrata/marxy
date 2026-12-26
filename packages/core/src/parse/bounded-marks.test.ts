// A file made of one mark over and over is read in time in proportion to its length, and as micromark reads it. What
// opens nothing or is never closed (`]`, `<!--`, a title's bracket) must not send each mark back or on through the
// whole paragraph (the `bounded-*.ts` files beside this one, and the micromark patch).

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { gfm } from 'micromark-extension-gfm';
import { boundedAttention } from './bounded-attention.ts';
import { boundedGfm } from './bounded-gfm.ts';
import { boundedHtml } from './bounded-html.ts';
import { boundedCode } from './bounded-runs.ts';
import { boundedLabels } from './bounded-labels.ts';
import { MAX_NESTING_DEPTH } from './from-mdast.ts';
import { parseMarkdown } from './parse.ts';
import type { Block, Inline } from '../contracts/ast.ts';
import { cpuNow } from '../testing/cpu-clock.ts';
import { describeGrowth, growth } from '../testing/growth.ts';

const of = (unit: string) => (size: number): string => unit.repeat(Math.ceil(size / unit.length));

const SHAPES: Record<string, (size: number) => string> = {
  ']': of(']'),
  '](': of(']('),
  'a](b ': of('a](b '),
  '] on lines of their own': of(']\n'),
  '] in a cell of a table': (n) => `|a|b|\n|-|-|\n|${']'.repeat(n)}|b|`,
  '] in the text of a link': (n) => `[${'a] '.repeat(n / 3)}](b)`,
  '] in the text of an image, with a footnote defined': (n) => `[^a]: b\n\n![^${'x]'.repeat(n / 2)}`,
  'brackets in brackets': (n) => '['.repeat(n / 2) + ']'.repeat(n / 2),
  'brackets in brackets, with a label defined': (n) => `[a]: b\n\n${'![a'.repeat(n / 4)}${']'.repeat(n / 4)}`,
  'a link in brackets': (n) => `${'['.repeat(n / 5)}a${'](b)'.repeat(n / 5)}`,
  'images in images': (n) => `${'!['.repeat(n / 6)}a${'](b)'.repeat(n / 6)}`,
  'a title in brackets never closed': of('[a](b (c '),
  'titles in brackets closed by one, at the end': (n) => `${of('[a](b (c ')(n)})`,
  'blanks in a label that is never closed, and ] after them, with a footnote defined': (n) => `[^a]: b\n\n![x${'\t'.repeat(n / 2)}${']'.repeat(n / 2)}`,
  'a comment never closed': of('a <!-- '),
  'CDATA never closed': of('a <![CDATA[ '),
  'a declaration never closed': of('a <!A '),
  'a host refused for its underscore': of('www.a_'),
  'dots in an address': (n) => `www.a.b/${'.'.repeat(n)}x`,
  'marks that close nothing, after a span': (n) => `*b* ${'a* '.repeat(n / 3)}`,
  'emphasis in emphasis': (n) => '*a '.repeat(n / 6) + 'a* '.repeat(n / 6),
  'a run of marks that closes a run': (n) => `${'*'.repeat(n / 2)}a${'*'.repeat(n / 2)}`,
  'a paragraph that runs on from a quote': (n) => `> a\n${'b\n'.repeat(n / 2)}`,
};

for (const [name, make] of Object.entries(SHAPES)) {
  test(`${name}: four times the text takes about four times as long`, () => {
    // 1 is linear, 2 quadratic; measured again, with more runs, before it fails.
    const measure = (runs: number) => growth(make, (text) => parseMarkdown(text, { file: '/marks.md' }), { small: 2_500, runs });
    let g = measure(1);
    if (g.exponent >= 1.5) g = measure(3);
    if (g.exponent >= 1.5) g = measure(7);
    assert.ok(g.exponent < 1.5, `${describeGrowth(name, g)}; the bound is 1.5`);
  });
}

/** The least CPU time of a few parses of `text`. */
function ms(text: string): number {
  let least = Infinity;
  for (let run = 0; run < 4; run += 1) {
    const start = cpuNow();
    parseMarkdown(text, { file: '/runs.md' });
    least = Math.min(least, cpuNow() - start);
  }
  return least;
}

test('references are looked up among many definitions in the time the two take apart', () => {
  const defined = (mark: string): string => Array.from({ length: 8000 }, (_, i) => `[${mark}${100_000 + i}]: b\n`).join('');
  for (const mark of ['', '^']) {
    const references = `[${mark}zzzzzz] `.repeat(48_000);
    const [labels, uses, both] = [ms(defined(mark)), ms(references), ms(`${defined(mark)}\n${references}`)];
    // Every reference read the whole list of labels, which made it more than twice as long.
    assert.ok(both < 1.6 * (labels + uses), `${mark}: together ${both.toFixed(0)} ms, apart ${labels.toFixed(0)} and ${uses.toFixed(0)} ms`);
  }
});

test('ever longer runs of backticks, and of dollars, take no longer than words', () => {
  const size = 200_000;
  const words = ms('some words here '.repeat(size / 16));
  for (const mark of ['`', '$']) {
    let text = '';
    for (let run = 1; text.length < size; run += 1) text += `${mark.repeat(run)} `;
    const took = ms(text);
    // Each search to the end of the text for a length that is not there made it eight times the words.
    assert.ok(took < 3 * words, `200 KB of runs of ${mark}: ${took.toFixed(0)} ms, words ${words.toFixed(0)} ms`);
  }
});

const tree = (text: string, extensions: unknown[]): string =>
  JSON.stringify(fromMarkdown(text, { extensions: extensions as never, mdastExtensions: [gfmFromMarkdown()] }));
const bounded = [boundedAttention(), boundedLabels(), boundedHtml(), boundedCode(), boundedGfm()];

let seed = 90210;
const next = (n: number): number => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) % n;

/** `count` texts, each one of `heads` and up to `most` of `pieces`, parsed as stock micromark and GFM parse them. */
function sameAsStock(pieces: string[], count: number, most: number, heads = ['', '', '[a]: u\n\n', '[^a]: n\n\n', '[a b]: u\n[x]: v\n[^a]: n\n\n> ']): void {
  for (let i = 0; i < count; i += 1) {
    let text = heads[next(heads.length)]!;
    for (let j = 0, n = 2 + next(most); j < n; j += 1) text += pieces[next(pieces.length)];
    assert.equal(tree(text, bounded), tree(text, [gfm()]), JSON.stringify(text));
  }
}

test('brackets, labels and titles parse to the same tree as stock micromark and GFM', () => {
  sameAsStock(['[', ']', '![', '](', '](b)', '[a]', '[a b]', '![a](b)', '[^a]', '![^a]', '![^', '^a]', 'A', 'x', ' ', '\n', '\\', '*', '`', 'me@e.com'], 3000, 40);
  sameAsStock(['![', '](b)', '[', '](c (t', '(t)', ')', ' (', '"', '\\', ']', '\n', '](d "e (f', '](g (h)', "](g '(h)", ' a'], 2000, 40);
});

test('titles in brackets, and labels with blanks in them, parse to the same tree as stock micromark and GFM', () => {
  sameAsStock(['[a](b (c ', '](b (c ', ' (c ', ' (c)', '(', ')', '))', '\\)', '\\(', '\\', '\n', '[a](b', '](b(c) (d ', '](<b> (', '"', "](b 'c ", "'", ' ', '![x', ']'], 3000, 40);
  const labels = ['', '[a b]: u\n[ß é b]: v\n\n', '[^a]: n\n\n', '[^aaaaaaaaaaaaaaaa]: n\n[a b c d e f]: u\n\n> '];
  sameAsStock(['[', ']', '![', '![^a', '[a\tb]', '[ a \t b ]', '[A\n b]', '[SS É\u3000b]', '[ß  é b ]', '\t', '\t\t', '  ', ' \n ', 'a', 'b', '^', '\\', '](u)', '[^a]', 'a b c d e f'], 3000, 40, labels);
});

test('a link or an image inside the address of one that fails at its title is still one', () => {
  const texts = ['[a](<x [b](c (y)) w> (t) z', 'see [a](<x [i](p.png (y)) w> (t) z end', 'see [a](<x ![i](p.png (y)) w> (t) z end', '[a](<x [b](c (y)) w> (t', '[a](<x [b](c (y) w> (t) [d](e (f)) z'];
  for (const text of texts) assert.equal(tree(text, bounded), tree(text, [gfm()]), text);
  sameAsStock(['[a](<x ', '[b](c (y))', '![i](p (y))', ' w> ', '(t)', ' (t', ')', '](<', '>', '\n', '\\', ' z '], 3000, 20, ['']);
  const paragraph = parseMarkdown(texts[0]!).children[0] as Extract<Block, { children: Inline[] }>;
  assert.ok(paragraph.children.some((child) => child.type === 'link'), 'the link in the address is a link');
});

test('comments, CDATA, declarations and instructions parse to the same tree as stock micromark', () => {
  sameAsStock(['<!--', '-->', '<![CDATA[', ']]>', '<!A', '<?', '?>', '>', '<', '-', '--', '<!', '<!-->', '<!--->', '<b>', 'a', '\n', ']', '['], 3000, 30);
});

test('inline code parses to the same tree as stock micromark', () => {
  sameAsStock(['`', '`', '``', '```', '````', '\\', 'a', ' ', '\n', '*', '[', '](u)', '<b', '>'], 3000, 40);
});

test('web addresses parse to the same tree as stock GFM', () => {
  sameAsStock(['www.', 'http://', 'https://', 'a', 'b_', '_', '_www.', '.', '..', '/', ')', '(', '&amp;', '&a', ';', ']', '[', ' ', '!', 'www.a_b', '~', '*', '<', '\n', 'é'], 3000, 40);
});

test('emphasis and strikethrough of many runs parse to the same tree as stock micromark and GFM', () => {
  sameAsStock(['*a ', 'a* ', '**a ', 'a** ', '***a ', 'a*** ', '_a ', 'a_ ', '~a ', 'a~ ', '~~a ', 'a~~ ', '*', '_', 'a*b', '[', '](u) ', '\n', '.'], 600, 250);
});

test('a span of many runs is matched again on the inside, where a run that closed nothing may close', () => {
  const many = ['**w** '.repeat(33), '*w* _w_ '.repeat(33), '~~w~~ *w* '.repeat(24), '***w*** '.repeat(24)];
  const text = `${many[0]}_**~*******~*a*b*\na_`;
  assert.equal(tree(text, bounded), tree(text, [gfm()]));
  sameAsStock(['*', '**', '***', '_', '__', '~', '~~', '*******', 'a', 'a', 'b ', ' ', '\n', '.', '_**', '**_'], 3000, 24, many);
});

test('images inside each other stay an image with its words to a depth nobody writes, and are their own text past it', () => {
  const nest = (depth: number): string => `${'![a '.repeat(depth)}x${'](b)'.repeat(depth)}`;
  const inlines = (text: string): readonly Inline[] => (parseMarkdown(text).children as Block[]).flatMap((b) => (b.type === 'paragraph' ? b.children : []));
  for (const depth of [1, 2, 3, 30]) {
    const [image, ...rest] = inlines(nest(depth));
    assert.equal(image?.type, 'image');
    assert.deepEqual(rest, [], `${depth} deep is one image`);
  }
  const text = nest(500);
  const deep = inlines(text);
  assert.deepEqual([...new Set(deep.map((n) => n.type))].sort(), ['image', 'text'], 'an image is left of it, in the text of the rest');
  // Every byte is one of theirs: nothing of the file is missing from the page.
  let at = 0;
  for (const node of deep) {
    assert.equal(node.src.start, at);
    at = node.src.end;
  }
  assert.equal(at, text.length);
  assert.ok(deep[0]!.type === 'text' && (deep[0] as { value: string }).value.startsWith('![a ![a '));
});

test('emphasis inside emphasis is drawn to the depth the page draws, and what lies past it is shown as its source', () => {
  const nest = (depth: number, open = '*a ', close = ' a*'): string => `${open.repeat(depth)}x${close.repeat(depth)}`;
  const texts = [nest(65), nest(500), nest(500, '_a ', ' a_'), nest(300, '~~a ', ' a~~'), nest(300, '**a ', ' a**'), nest(200, '***a ', ' a***'), nest(100, '*a **b ', ' c** d*'), `${'*'.repeat(501)}a${'*'.repeat(499)}`, nest(100, '*a [', '](u) a*'), ...[64, 65, 66, 200].map((n) => `${'*a '.repeat(n)}\`code\` [link](u.md) ![pic](p.png) \\* &amp; ~~s~~ x${' a*'.repeat(n)}`)];
  for (const text of texts) {
    // What the page draws of the tree with every level in it, as stock micromark builds it, and of ours.
    const shown = (extensions: unknown[]): string => {
      let out = '';
      const walk = (node: any, depth: number): void => {
        const span = ['emphasis', 'strong', 'delete', 'link'].includes(node.type);
        const source = (): string => text.slice(node.position.start.offset, node.position.end.offset);
        if (node.type === 'text' || (span && depth >= MAX_NESTING_DEPTH)) out += source();
        else if (node.children === undefined) out += `<${node.type}>${source()}</${node.type}>`;
        else {
          if (span) out += `<${node.type}>`;
          for (const child of node.children) walk(child, depth + (span ? 1 : 0));
          if (span) out += `</${node.type}>`;
        }
      };
      walk(fromMarkdown(text, { extensions: extensions as never, mdastExtensions: [gfmFromMarkdown()] }), 0);
      return out;
    };
    assert.equal(shown(bounded), shown([gfm()]), text.slice(0, 20));
  }
});
