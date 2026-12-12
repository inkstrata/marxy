// Single-dollar maths follows pandoc: prices and shell variables stay text, `$x^2$` stays maths.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { Node } from '../contracts/ast.ts';
import { parseMarkdown } from './parse.ts';

const walk = (node: Node, into: Node[] = []): Node[] => {
  into.push(node);
  for (const child of node.children ?? []) walk(child, into);
  return into;
};
const maths = (text: string): string[] =>
  walk(parseMarkdown(new TextEncoder().encode(text), { file: 'x.md' }))
    .filter((n) => n.type === 'mathInline')
    .map((n) => (n as Node & { value: string }).value);

test('two prices in one paragraph are not maths', () => {
  assert.deepEqual(maths('It costs $5 and $6 total.\n'), []);
  assert.deepEqual(maths('Pay $5, get $10 back.\n'), []);
  assert.deepEqual(maths('echo $HOME and $PATH\n'), []);
});

test('a space inside either dollar, or a digit after the closing one, is not maths', () => {
  assert.deepEqual(maths('a $ x$ b\n'), []);
  assert.deepEqual(maths('a $x $ b\n'), []);
  assert.deepEqual(maths('a $x$1 b\n'), []);
});

test('real inline maths is still maths', () => {
  assert.deepEqual(maths('Area is $x^2$.\n'), ['x^2']);
  assert.deepEqual(maths('Both $a$, and $b$ here.\n'), ['a', 'b']);
  assert.deepEqual(maths('Display $$x$$ inline.\n'), ['x']);
});

test('the text of a price paragraph is kept byte for byte', () => {
  const text = 'It costs $5 and $6 total.\n';
  const doc = parseMarkdown(new TextEncoder().encode(text), { file: 'x.md' });
  const joined = walk(doc).filter((n) => n.type === 'text').map((n) => (n as Node & { value: string }).value).join('');
  assert.equal(joined, 'It costs $5 and $6 total.');
});
