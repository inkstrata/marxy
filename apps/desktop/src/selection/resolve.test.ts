import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parseMarkdown, renderDocumentSafeHtml } from '@marxy/core';
import { buildNodeMap } from '../render/post.ts';
import { resolve } from './resolve.ts';

const read = (text: string): Parameters<typeof renderDocumentSafeHtml>[0] =>
  parseMarkdown(new TextEncoder().encode(text), { file: 't.md' });

/** The page's first `tag` that carries a range, as the renderer wrote it: all of an element that `resolve` reads. */
function pressed(text: string, tag: string): Element {
  const html = renderDocumentSafeHtml(read(text)).html;
  const open = new RegExp(`<${tag}\\b[^>]*\\bdata-marxy-s="(\\d+)"[^>]*>`).exec(html);
  assert.ok(open, `no <${tag}> with a range in ${html}`);
  const attributes: Record<string, string | undefined> = {
    'data-marxy-s': open[1],
    'data-marxy-e': /\bdata-marxy-e="(\d+)"/.exec(open[0])?.[1],
  };
  const el = { localName: tag, closest: () => el, getAttribute: (name: string) => attributes[name] ?? null };
  return el as unknown as Element;
}

const typeOf = (text: string, tag: string, block?: boolean): string | undefined =>
  resolve(pressed(text, tag), buildNodeMap(read(text)), block)?.node.type;

test('a link alone in a list item or a paragraph is the link when it is pressed', () => {
  for (const text of ['- [a](a.md)', '- [a](a.md)\n- [b](b.md)\n', '- [a](a.md)\n\n- [b](b.md)\n', '[a](a.md)\n\nmore\n', '[a](a.md)', '> [a](a.md)\n']) {
    const found = resolve(pressed(text, 'a'), buildNodeMap(read(text)));
    assert.equal(found?.node.type, 'link', JSON.stringify(text));
    assert.equal((found?.node as { url?: string }).url, 'a.md');
  }
});

test('the paragraph around a lone link, code span or picture is still the paragraph', () => {
  for (const text of ['[a](a.md)\n\nmore\n', '`a`\n\nmore\n', '![a](a.png)\n\nmore\n']) assert.equal(typeOf(text, 'p'), 'paragraph', text);
});

test('every other inline alone in a paragraph is itself when it is pressed', () => {
  assert.equal(typeOf('`a`\n\nmore\n', 'code'), 'code');
  assert.equal(typeOf('- `a`\n', 'code'), 'code');
  assert.equal(typeOf('![a](a.png)\n\nmore\n', 'img'), 'image');
  assert.equal(typeOf('$a$\n\nmore\n', 'code'), 'mathInline');
  assert.equal(typeOf('*a*\n\nmore\n', 'em'), 'emphasis');
  assert.equal(typeOf('**a**\n\nmore\n', 'strong'), 'strong');
  assert.equal(typeOf('~~a~~\n\nmore\n', 'del'), 'strikethrough');
  assert.equal(typeOf('[^a]\n\n[^a]: note\n', 'sup'), 'footnoteReference');
});

test('the code of a fence is the fence', () => {
  assert.equal(typeOf('```js\na\n```\n', 'code'), 'codeBlock');
  assert.equal(typeOf('```js\na\n```\n', 'pre'), 'codeBlock');
});

test('asked for the block, a tight list item\'s lone link stands for its paragraph', () => {
  assert.equal(typeOf('- [a](a.md)\n  - b\n', 'a', true), 'paragraph');
});

test('a range no node has is nothing', () => {
  const forged = { localName: 'a', closest: () => forged, getAttribute: () => '7' };
  assert.equal(resolve(forged as unknown as Element, buildNodeMap(read('[a](a.md)\n'))), null);
});
