import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { Node } from '../contracts/ast.ts';
import { parseMarkdown } from '../parse/parse.ts';
import { drawnPlace } from './drawn.ts';

const encoder = new TextEncoder();
/** The place of `word` in the only block of `source`. */
const placeOf = (source: string, word = 'landfall') => {
  const doc = parseMarkdown(source, { file: 'a.md' });
  return drawnPlace(doc.children.at(-1)!, encoder.encode(source.slice(0, source.indexOf(word))).length, encoder.encode(source));
};
const near = (got: { share: number; word: string }, share: number, word = 'landfall') => {
  assert.equal(got.word, word);
  assert.ok(Math.abs(got.share - share) < 1e-9, `${got.share} for ${share}`);
};

test('a place in a block is a share of what is drawn: a link’s address, a tag, a comment and a picture are not', () => {
  const url = `https://example.invalid/${'x'.repeat(300)}`;
  near(placeOf(`[ab](${url}) landfall 123456\n`), 3 / 18);
  near(placeOf(`![ab](${url}) landfall 1234567\n`), 1 / 17);
  near(placeOf(`**é[a](${url})** \`landfall\`, _and_ on\n`), 3 / 19);
  near(placeOf(`- [ab](${url})\n  landfall 123456\n`), 3 / 18);
  near(placeOf(`<div title="${'x'.repeat(200)}"><!-- a > b --><style>p{}</style>ab landfall 1234</div>\n`), 3 / 16);
});

test('a place in lines written after a quote’s marks or a list’s indent counts only the lines', () => {
  const code = 'one\ntwo é\nab landfall 12\nend';
  const inside = (prefix: string, first = prefix) => first + `\`\`\`\n${code}\n\`\`\``.split('\n').join(`\n${prefix}`) + '\n';
  const share = code.indexOf('landfall') / code.length;
  const placeIn = (source: string) => {
    let node: Node = parseMarkdown(source, { file: 'a.md' });
    while (node.type !== 'codeBlock' && node.type !== 'htmlBlock') node = node.children!.at(-1)!;
    return drawnPlace(node, encoder.encode(source.slice(0, source.indexOf('landfall'))).length, encoder.encode(source));
  };
  for (const source of [inside(''), inside('> '), inside('> > '), inside('      ', '- one\n  - two\n\n      '), inside('> ').replaceAll('\n', '\r\n')]) {
    const got = placeIn(source);
    assert.equal(got.word, 'landfall', source);
    assert.ok(Math.abs(got.share - share) < 0.02, `${got.share} for ${share}`);
  }
  near(placeIn('> <pre>\n> ab <b>c</b>\n> landfall 1\n> </pre>\n'), 6 / 17);
});

test('a bare < in HTML is text', () => {
  near(placeOf('<div>a < b, landfall 12</div>\n'), 7 / 18);
});

test('a place in a fence counts its text, not its marks, and one in markup has no word', () => {
  near(placeOf('```js a long string of words after the fence\nab landfall 123\n```\n'), 3 / 15);
  const source = 'ab [c](https://example.invalid/landfall) d\n';
  assert.equal(placeOf(source).word, '');
  assert.equal(placeOf('<div title="x" landfall').word, 'landfall');
});
