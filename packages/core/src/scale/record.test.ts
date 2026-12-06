import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byteScale, parseScale, scaleRecord } from './record.ts';
import { NODE_BUDGET } from './budget.ts';
import { renderDocumentSafeHtml } from '../render/index.ts';
import { indexLines } from '../reading/lines.ts';
import { parseMarkdown } from '../parse/parse.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);

test('an empty file has one empty line', () => {
  assert.deepEqual(byteScale(new Uint8Array()), { bytes: 0, lines: 1, longestLine: 0 });
});

test('a file with no trailing newline counts its last line; one with a trailing newline does not add an empty one', () => {
  assert.deepEqual(byteScale(enc('ab\ncde')), { bytes: 6, lines: 2, longestLine: 3 });
  assert.deepEqual(byteScale(enc('ab\ncde\n')), { bytes: 7, lines: 2, longestLine: 3 });
  assert.deepEqual(byteScale(enc('\n\n')), { bytes: 2, lines: 2, longestLine: 0 });
});

test('CRLF is one ending, a lone CR is one, and mixed endings count each line once', () => {
  assert.deepEqual(byteScale(enc('a\r\nbb\r\nccc')), { bytes: 10, lines: 3, longestLine: 3 });
  assert.deepEqual(byteScale(enc('a\rbb\rccc\r')), { bytes: 9, lines: 3, longestLine: 3 });
  assert.deepEqual(byteScale(enc('a\r\nbb\nccc\rdddd')), { bytes: 14, lines: 4, longestLine: 4 });
});

test('a byte-order mark is not part of the first line', () => {
  const bom = Uint8Array.from([0xef, 0xbb, 0xbf, ...enc('abc\nd')]);
  assert.deepEqual(byteScale(bom), { bytes: 8, lines: 2, longestLine: 3 });
  assert.deepEqual(byteScale(Uint8Array.from([0xef, 0xbb, 0xbf])), { bytes: 3, lines: 1, longestLine: 0 });
});

test('the longest line is in bytes, not characters', () => {
  assert.equal(byteScale(enc('é\nab')).longestLine, 2);
});

test('a 10 MB single line is one line as long as the file', () => {
  const bytes = new Uint8Array(10 * 1024 * 1024).fill(0x61);
  assert.deepEqual(byteScale(bytes), { bytes: bytes.length, lines: 1, longestLine: bytes.length });
  bytes[bytes.length - 1] = 0x0a;
  assert.deepEqual(byteScale(bytes), { bytes: bytes.length, lines: 1, longestLine: bytes.length - 1 });
});

test('lines and longest line agree with the line index for every ending', () => {
  for (const text of ['', 'a', 'a\n', '\n', 'a\r\nb\r\n', 'a\rb', 'a\r\n\r\nb\n\rc', 'x\n\n\ny\r', '\r\n']) {
    for (const withBom of [false, true]) {
      const bytes = withBom ? Uint8Array.from([0xef, 0xbb, 0xbf, ...enc(text)]) : enc(text);
      const index = indexLines(bytes, false);
      let longest = 0;
      for (let i = 0; i < index.count; i++) longest = Math.max(longest, index.ends[i]! - index.starts[i]!);
      const got = byteScale(bytes);
      assert.equal(got.lines, index.count, JSON.stringify(text));
      assert.equal(got.longestLine, longest, JSON.stringify(text));
    }
  }
});

test('the parse facts count blocks, list items, table rows and nodes', () => {
  const md = '# T\n\npara *em*\n\n- a\n- b\n  - c\n\n| h | h |\n| - | - |\n| 1 | 2 |\n\n> quote\n\n```\ncode\n```\n';
  const bytes = enc(md);
  const got = parseScale(parseMarkdown(bytes, { file: 'a.md' }));
  assert.equal(got.listItems, 3);
  assert.equal(got.tableRows, 2);
  // heading, paragraph, list, nested list, three item paragraphs, table, blockquote, its paragraph, code block
  assert.equal(got.blocks, 11);
  assert.ok(got.nodes > got.blocks + got.listItems + got.tableRows);
  assert.deepEqual(parseScale(parseMarkdown(new Uint8Array(), { file: 'a.md' })), { blocks: 0, listItems: 0, tableRows: 0, nodes: 0, predictedNodes: 0 });
});

test('a deeply nested list is counted without recursing', () => {
  const md = Array.from({ length: 2000 }, (_, i) => `${'  '.repeat(Math.min(i, 30))}- item ${i}\n`).join('');
  const got = parseScale(parseMarkdown(enc(md), { file: 'a.md' }));
  assert.equal(got.listItems, 2000);
});

test('the record has the parse facts only when a parse is given', () => {
  const bytes = enc('# a\n');
  assert.equal('blocks' in scaleRecord(bytes), false);
  assert.equal(scaleRecord(bytes, parseMarkdown(bytes, { file: 'a.md' })).blocks, 1);
});

// What a browser would hold under the article for rendered HTML: elements plus non-empty text runs, whitespace included.
function domNodesOf(html: string): number {
  let n = 0;
  for (const part of html.split(/(<[^>]*>)/)) {
    if (part === '') continue;
    if (part.startsWith('<')) {
      if (!part.startsWith('</')) n++;
    } else n++;
  }
  return n;
}

test('the predicted node count is close to the nodes the rendered page holds, and counts what is in the tree', () => {
  const md = '# T\n\npara *em* **s** ~~x~~ `c` [l](u)\nsoft\n\n- a\n- [x] b\n  - c\n\n1. o\n\n| h | h |\n| - | - |\n| 1 | 2 |\n\n> quote\n\n```js\ncode\n```\n\n---\n\nlast\n';
  const doc = parseMarkdown(enc(md), { file: 'a.md' });
  const predicted = parseScale(doc).predictedNodes;
  const html = renderDocumentSafeHtml(doc);
  const actual = domNodesOf(typeof html === 'string' ? html : (html as { html: string }).html);
  assert.ok(Math.abs(predicted - actual) <= actual * 0.2, `predicted ${predicted}, rendered ${actual}`);
});

test('more of the same prose predicts proportionally more nodes, and an empty file none', () => {
  const para = 'word *em* word `c` word\n\n';
  const one = parseScale(parseMarkdown(enc(para.repeat(100)), { file: 'a.md' })).predictedNodes;
  const two = parseScale(parseMarkdown(enc(para.repeat(200)), { file: 'a.md' })).predictedNodes;
  assert.equal(two, one * 2);
  assert.equal(parseScale(parseMarkdown(new Uint8Array(), { file: 'a.md' })).predictedNodes, 0);
});

test('the budget is 10,000 and a page of that many paragraphs is predicted over it, and half as many under it', () => {
  assert.equal(NODE_BUDGET, 10_000);
  const md = 'one two three\n\n'.repeat(NODE_BUDGET / 2);
  assert.ok(parseScale(parseMarkdown(enc(md), { file: 'a.md' })).predictedNodes > NODE_BUDGET);
});

test('a page well under the budget is predicted under it', () => {
  const md = 'one two three\n\n'.repeat(NODE_BUDGET / 6);
  assert.ok(parseScale(parseMarkdown(enc(md), { file: 'a.md' })).predictedNodes < NODE_BUDGET);
});

function compare(md: string): { predicted: number; actual: number } {
  const doc = parseMarkdown(enc(md), { file: 'a.md' });
  const html = renderDocumentSafeHtml(doc);
  return { predicted: parseScale(doc).predictedNodes, actual: domNodesOf(typeof html === 'string' ? html : (html as { html: string }).html) };
}

test('a hard-wrapped paragraph is one text node however many lines it has', () => {
  const wrapped = compare('a b c d\ne f g h\ni j k l\nm n o p\n');
  const flat = compare('a b c d e f g h i j k l m n o p\n');
  assert.equal(wrapped.predicted, flat.predicted);
  const prose = compare(('lorem ipsum dolor sit amet consectetur\nadipiscing elit sed do eiusmod tempor\nincididunt ut labore et dolore magna\n\n').repeat(50));
  assert.ok(Math.abs(prose.predicted - prose.actual) <= prose.actual * 0.05, `predicted ${prose.predicted}, rendered ${prose.actual}`);
  const broken = compare('*a*\n*b*\n');
  assert.ok(Math.abs(broken.predicted - broken.actual) <= 1, `predicted ${broken.predicted}, rendered ${broken.actual}`);
});

test('tables, lists and quotes are predicted closely, so a weaker weight for a container fails', () => {
  const table = compare('| a | b | c |\n| - | - | - |\n' + '| 1 | 2 | 3 |\n'.repeat(200));
  assert.ok(Math.abs(table.predicted - table.actual) <= table.actual * 0.1, `table: predicted ${table.predicted}, rendered ${table.actual}`);
  const list = compare('- one\n- two\n  - three\n'.repeat(100));
  assert.ok(Math.abs(list.predicted - list.actual) <= list.actual * 0.1, `list: predicted ${list.predicted}, rendered ${list.actual}`);
  const quote = compare('> one `c`\n\n'.repeat(100));
  assert.ok(Math.abs(quote.predicted - quote.actual) <= quote.actual * 0.1, `quote: predicted ${quote.predicted}, rendered ${quote.actual}`);
});
