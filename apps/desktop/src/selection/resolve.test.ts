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

test('the paragraph around a lone link is still the paragraph', () => {
  assert.equal(typeOf('[a](a.md)\n\nmore\n', 'p'), 'paragraph');
  assert.equal(typeOf('- [a](a.md)\n\n- [b](b.md)\n', 'p'), 'paragraph');
});

test('a link alone in a table cell, and one with words beside it, are links too', () => {
  assert.equal(typeOf('| a |\n| - |\n| [a](a.md) |\n', 'a'), 'link');
  assert.equal(typeOf('see [a](a.md) there\n', 'a'), 'link');
  assert.equal(typeOf('<https://example.org/x>\n', 'a'), 'link');
});

test('any other inline alone in a paragraph is still found by its range: the paragraph', () => {
  for (const [text, tag] of [['`a`\n', 'code'], ['![a](a.png)\n', 'img'], ['*a*\n', 'em']] as const) assert.equal(typeOf(text, tag), 'paragraph', text);
});

test('asked for the block, a tight list item\'s lone link stands for its paragraph', () => {
  assert.equal(typeOf('- [a](a.md)\n  - b\n', 'a', true), 'paragraph');
});

test('a range no node has is nothing', () => {
  const forged = { localName: 'a', closest: () => forged, getAttribute: () => '7' };
  assert.equal(resolve(forged as unknown as Element, buildNodeMap(read('[a](a.md)\n'))), null);
});
