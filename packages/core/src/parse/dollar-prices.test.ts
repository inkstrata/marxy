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

const para = (text: string): Node => {
  const doc = parseMarkdown(new TextEncoder().encode(text), { file: 'x.md' });
  return walk(doc).find((n) => n.type === 'paragraph')!;
};
const kinds = (node: Node): string[] => (node.children ?? []).map((n) => n.type);
const valueOf = (node: Node): string => (node as Node & { value: string }).value;

test('markup between two prices is parsed as Markdown', () => {
  const emphasis = para('It costs $5 and *bold* $6 total.\n');
  assert.deepEqual(kinds(emphasis), ['text', 'emphasis', 'text']);
  assert.equal(valueOf(emphasis.children![0]!), 'It costs $5 and ');
  assert.equal(valueOf(emphasis.children![2]!), ' $6 total.');

  const link = para('$5 and [link](http://x) for $6.\n');
  assert.deepEqual(kinds(link), ['text', 'link', 'text']);

  const code = para('$5 and `code` for $6.\n');
  assert.deepEqual(kinds(code), ['text', 'code', 'text']);
  assert.equal(valueOf(code.children![1]!), 'code');

  const escape = para('$5 and \\* star $6.\n');
  assert.deepEqual(kinds(escape), ['text']);
  assert.equal(valueOf(escape.children![0]!), '$5 and * star $6.');
});

test('a soft line break between two prices is a soft break', () => {
  assert.deepEqual(kinds(para('$5 and\n$6\n')), ['text', 'softBreak', 'text']);
});

test('a price before real maths does not swallow it', () => {
  assert.deepEqual(maths('Costs $5 and $x$ is maths.\n'), ['x']);
});
