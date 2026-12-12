import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runTransform } from './registry.ts';
import { parseMarkdown } from '../parse/parse.ts';
import { resetProseCaches } from './prose.ts';

const SAFE = ['upper', 'lower', 'smart-punct', 'straight-punct', 'strip-bold', 'strip-citations', 'strip-emoji'];

test('code-safe transforms leave inline maths as it is', () => {
  for (const id of SAFE) {
    for (const math of ['$x$', '$Ab "q" -- c...$', '$**B**[^1]$']) {
      const text = `Left ${math} right\n`;
      const out = runTransform(id, text);
      assert.ok(out.includes(math), `${id} rewrote ${math}: ${JSON.stringify(out)}`);
    }
  }
});

test('transforms still change the prose around inline maths', () => {
  assert.equal(runTransform('upper', 'a $x$ b\n'), 'A $x$ B\n');
  assert.equal(runTransform('strip-bold', '**a** $**b**$ **c**\n'), 'a $**b**$ c\n');
  assert.equal(runTransform('smart-punct', 'say "hi" $y"z$\n'), 'say “hi” $y"z$\n');
  assert.equal(runTransform('strip-citations', 'a[^1] $x[^1]$\n\n[^1]: note\n'), 'a $x[^1]$\n\n');
});

test('a selection inside a fence or front matter is left as it is', () => {
  const fenced = { before: '# T\n\n```\n', after: '```\n' };
  const selection = 'it\'s "quoted"\nwrapped line\nmore text\n';
  for (const id of ['smart-punct', 'upper', 'lower', 'unwrap', 'strip-bold', 'wrap-80']) {
    assert.equal(runTransform(id, selection, { surround: fenced }), selection, id);
  }
  const matter = { before: '---\n', after: '---\n\nBody\n' };
  assert.equal(runTransform('upper', 'title: x\nmore: y\n', { surround: matter }), 'title: x\nmore: y\n');
  // The same text outside a fence is prose.
  assert.equal(runTransform('upper', selection, { surround: { before: 'Intro\n\n', after: '' } }), selection.toUpperCase());
});

test('a selection that reaches out of a fence keeps the fenced part as it is', () => {
  const text = 'inner\n```\nkeep me\n```\nouter\n';
  assert.equal(runTransform('upper', text, { surround: { before: '', after: '' } }), 'INNER\n```\nkeep me\n```\nOUTER\n');
  // The selection starts inside the fence and runs past its end.
  const sel = 'keep me\n```\nouter\n';
  assert.equal(runTransform('upper', sel, { surround: { before: '```\n', after: '' } }), 'keep me\n```\nOUTER\n');
});

test('a selection that starts inside a fence and runs past it joins only the lines outside', () => {
  const sel = 'a\nb\n```\nouter one\nouter two\n';
  const surround = { before: '```\n', after: '' };
  assert.equal(runTransform('unwrap', sel, { surround }), 'a\nb\n```\nouter one outer two\n');
  const long = 'x '.repeat(60).trim();
  const out = runTransform('wrap-80', `${long}\n\`\`\`\n${long}\n`, { surround: { before: '', after: '' } });
  assert.equal(out.split('\n').filter((l) => l === long).length, 1, 'the fenced line stays whole');
  // And one that ends inside a fence.
  assert.equal(runTransform('unwrap', 'p\nq\n```\nz\ny\n', { surround: { before: '', after: '```\n' } }), 'p q\n```\nz\ny\n');
});

test('a selection reads the document around it from a parse it is given, not a new one', () => {
  const before = 'Intro\n\n```\n';
  const sel = 'a "b"\n';
  const after = '```\n' + 'filler paragraph\n\n'.repeat(50);
  const full = before + sel + after;
  let reads = 0;
  const real = parseMarkdown(new TextEncoder().encode(full), { file: 'transform' });
  const doc = new Proxy(real, {
    get(target, key, receiver) {
      if (key === 'children') reads++;
      return Reflect.get(target, key, receiver);
    },
  });
  resetProseCaches();
  const out = runTransform('smart-punct', sel, { surround: { before, after }, parsed: { text: full, doc } });
  assert.equal(out, sel);
  assert.ok(reads > 0, 'the given parse was not used: the document was parsed again');
});
