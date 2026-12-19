// The DOM contract, as far as provenance goes: every
// element the renderer makes for a node carries that node's byte range, nothing else carries one, and
// raw HTML keeps the shape it had before provenance existed.

import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { Document, Node, Source } from '../contracts/ast.ts';
import { parseMarkdown } from '../parse/parse.ts';
import { policyFor } from '../sanitize/policy.ts';
import { sanitizeHtml } from '../sanitize/sanitize-html.ts';
import { bylineRanges } from './frontmatter.ts';
import { renderDocumentSafeHtml, renderSafeHtml } from './pipeline.ts';

const corpus = new URL('../../../../fixtures/corpus/', import.meta.url);
const files = readdirSync(corpus).filter((file) => file.endsWith('.md')).sort();

/**
 * Node types that render to an element of their own. `text`, `softBreak`, `html`,
 * `htmlBlock` makes a wrapper `<div>` for what is left of it once sanitised, and none when nothing is; `frontmatter` makes a `<dl>` (its rows and spans carry `data-marxy-fm-*` and no range); a tight list item's paragraph makes none (its item's
 * `<li>` is the element); a reference to an undefined footnote is set as text.
 */
const ELEMENT_TYPES: ReadonlySet<string> = new Set([
  'heading', 'paragraph', 'blockquote', 'list', 'listItem', 'codeBlock', 'thematicBreak', 'table',
  'tableRow', 'tableCell', 'mathBlock', 'footnoteDefinition', 'emphasis', 'strong', 'strikethrough',
  'code', 'link', 'image', 'hardBreak', 'footnoteReference', 'mathInline', 'taskMarker', 'frontmatter',
]);

const key = (src: Source): string => `${src.start}-${src.end}`;

/** The multiset of ranges the render must carry, walking the AST once. */
function expectedPairs(document: Document): string[] {
  const labels = new Set(document.children.flatMap((child) => (child.type === 'footnoteDefinition' ? [child.label] : [])));
  const pairs: string[] = [];
  const walk = (node: Node, tight: boolean): void => {
    const own =
      ELEMENT_TYPES.has(node.type) &&
      !(node.type === 'paragraph' && tight) &&
      !(node.type === 'footnoteReference' && !labels.has(node.label));
    if (own) pairs.push(key(node.src));
    if (node.type === 'htmlBlock' && sanitizeHtml(node.value).html.trim().length > 0) pairs.push(key(node.src));
    // A fenced block's `<code>` carries the content range, inside the `<pre>` that carries the fence.
    if (node.type === 'codeBlock') pairs.push(key(node.content));
    // A byline value carries its own bytes, inside the head that carries the front matter.
    if (node.type === 'frontmatter') for (const r of bylineRanges(node)) pairs.push(`${r.start}-${r.end}`);
    const childTight = node.type === 'list' ? node.tight : node.type === 'listItem' ? tight : false;
    for (const child of node.children ?? []) walk(child, childTight);
  };
  for (const child of document.children) walk(child, false);
  return pairs.sort();
}

/** The multiset of ranges the HTML carries, read with a tag scanner rather than a DOM. */
function renderedPairs(html: string): string[] {
  const pairs: string[] = [];
  for (const tag of html.matchAll(/<[a-z][a-z0-9]*((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
    const attributes = tag[1] ?? '';
    const start = /\sdata-marxy-s="([0-9]+)"/.exec(attributes)?.[1];
    const end = /\sdata-marxy-e="([0-9]+)"/.exec(attributes)?.[1];
    assert.equal(start === undefined, end === undefined, `half a pair: ${tag[0]}`);
    if (start !== undefined) pairs.push(`${start}-${end}`);
  }
  return pairs.sort();
}

for (const file of files) {
  test(`${file}: every element made for a node carries its byte range, and nothing else carries one`, () => {
    const document = parseMarkdown(readFileSync(new URL(file, corpus)), { file });
    assert.deepEqual(renderedPairs(renderDocumentSafeHtml(document).html), expectedPairs(document));
  });
}

test('the sample of the render table: the element for each node type carries that node', () => {
  const source = [
    '# Head', '', 'Para *em* **st** ~~del~~ `code` [link](https://x.test/) ![alt](i.png) end  ', 'next[^1]', '',
    '> quote', '', '- [x] done', '- two', '', '1. one', '', '---', '', '```js', 'let a;', '```', '',
    '| a |', '| - |', '| 1 |', '', '$$', 'x', '$$', '', '$y$', '', '[^1]: note', '',
  ].join('\n');
  const bytes = new TextEncoder().encode(source);
  const html = renderSafeHtml(bytes, { file: 't.md' }).html;
  const slice = (tag: string): string => {
    const match = new RegExp(`<${tag}(?=[\\s/>])[^>]*\\sdata-marxy-s="([0-9]+)" data-marxy-e="([0-9]+)"`).exec(html);
    assert.ok(match, `no <${tag}> with provenance in ${html}`);
    return new TextDecoder().decode(bytes.slice(Number(match[1]), Number(match[2])));
  };
  assert.equal(slice('h1'), '# Head');
  assert.equal(slice('em'), '*em*');
  assert.equal(slice('strong'), '**st**');
  assert.equal(slice('del'), '~~del~~');
  assert.equal(slice('a'), '[link](https://x.test/)');
  assert.equal(slice('img'), '![alt](i.png)');
  assert.equal(slice('br'), '  \n');
  assert.equal(slice('blockquote'), '> quote');
  assert.equal(slice('input'), '[x]');
  assert.equal(slice('hr'), '---');
  assert.equal(slice('pre'), '```js\nlet a;\n```');
  assert.equal(slice('code class="language-js"'), 'let a;\n');
  assert.equal(slice('th'), '| a |');
  assert.equal(slice('sup'), '[^1]');
});

test('inline raw HTML keeps its shape across the two raw-HTML nodes that make it', () => {
  // `<kbd>` and `</kbd>` are separate inline `html` nodes. Sanitising each alone, as was first
  // proposed, closes the first at once and drops the second: `<kbd></kbd>Ctrl`.
  const html = renderSafeHtml('Press <kbd>Ctrl</kbd> now\n', { file: 't.md' }).html;
  assert.match(html, /<kbd>Ctrl<\/kbd>/);
});

test('the secret names never reach the output, so two renders of one document agree byte for byte', () => {
  // The renderer writes under names drawn per call (see `renderDocumentSafeHtml`); the rename to the
  // public names is the only way a `data-marxy-s` reaches the output.
  const a = renderSafeHtml('# a\n', { file: 't.md' }).html;
  const b = renderSafeHtml('# a\n', { file: 't.md' }).html;
  assert.equal(a, b);
  assert.equal(a, '<h1 id="a" data-marxy-s="0" data-marxy-e="3">a</h1>');
});

// a heading that names a speaker carries its role, so the transcript profile can set it. Every kind gets the
// attribute; a document cannot write one itself, under any policy.
test('a heading naming a speaker carries data-marxy-speaker with its role; other headings carry none', () => {
  const html = renderSafeHtml('## You\n\n### Tool · bash\n\n## **Assistant**\n\n## Tool use\n\n## Summary\n', { file: 't.md' }).html;
  assert.match(html, /<h2 id="you" data-marxy-speaker="you" data-marxy-s="0"/);
  assert.match(html, /<h3 id="tool--bash" data-marxy-speaker="tool" /);
  assert.match(html, /<h2 id="assistant" data-marxy-speaker="assistant" /);
  assert.equal((html.match(/data-marxy-speaker/g) ?? []).length, 3);
});

test('a document cannot write data-marxy-speaker: raw HTML, and a forged role, lose it', () => {
  const src = '## Summary\n\n<h2 data-marxy-speaker="you">Forged</h2>\n\n<h3 data-marxy-speaker="admin">x</h3>\n\n' +
    'x <h2 data-marxy-speaker="you">inline</h2> y\n\n<div><h4 data-marxy-speaker="tool">nested</h4></div>\n';
  for (const policy of [undefined, policyFor({ html: true })]) {
    const result = renderSafeHtml(src, { file: 't.md', policy });
    assert.equal((result.html.match(/data-marxy-speaker/g) ?? []).length, 0, result.html);
  }
});

// the front-matter head marks itself, names each row's key and marks the byline; a paragraph wholly in emphasis says
// so. Every kind gets the attributes; a document cannot write one itself.
test('the head carries data-marxy-fm-key on every row and data-marxy-fm-part on itself, the byline and its quotes', () => {
  const src = '---\ntitle: T\nsummary: s\nauthor: "A"\nsource: https://example.org/a\n---\n\n# T\n\n*whole*\n\n*part* not\n';
  const html = renderSafeHtml(src, { file: 't.md' }).html;
  assert.equal((html.match(/<dt data-marxy-fm-key="/g) ?? []).length, 4);
  assert.equal((html.match(/<dd data-marxy-fm-key="/g) ?? []).length, 4);
  assert.match(html, /<dl data-marxy-fm-part="head" data-marxy-s="0" data-marxy-e="[0-9]+">\n<dt data-marxy-fm-key="title">/);
  assert.match(html, /<dt data-marxy-fm-key="author" data-marxy-fm-part="byline">/);
  assert.match(html, /<span data-marxy-fm-part="quote">&quot;<\/span>A<span data-marxy-fm-part="quote">&quot;<\/span>/);
  assert.match(html, /<dd data-marxy-fm-key="source">https:\/\/example.org\/a<\/dd>/);
  assert.doesNotMatch(html, /<a /);
  assert.match(html, /<p data-marxy-emphasis="whole" data-marxy-s="[0-9]+" data-marxy-e="[0-9]+"><em /);
  assert.equal((html.match(/data-marxy-emphasis/g) ?? []).length, 1, 'only the paragraph wholly in emphasis');
});

test('a document cannot write data-marxy-fm-key, data-marxy-fm-part or data-marxy-emphasis, and its spans unwrap as before', () => {
  const src = '<dl><dt data-marxy-fm-key="author" data-marxy-fm-part="byline">a</dt><dd data-marxy-fm-part="dek">b</dd></dl>\n\n' +
    '<p data-marxy-emphasis="whole"><em>x</em></p>\n\nx <span data-marxy-fm-part="quote" class="c">"</span> y <span>z</span>\n';
  for (const policy of [undefined, policyFor({ html: true })]) {
    const result = renderSafeHtml(src, { file: 't.md', policy });
    assert.doesNotMatch(result.html, /data-marxy-(?:fm-key|fm-part|emphasis)/, result.html);
    assert.doesNotMatch(result.html, /<span/, 'a document\'s span is unwrapped, as it was');
    assert.match(result.html, /x ["“] y z/);
    const spans = result.removed.filter((r) => r.name === 'span');
    assert.equal(spans.length, 2, 'one removal per span, as before');
    assert.ok(spans.every((r) => r.what === 'element' && /contents were kept/.test(r.reason)), JSON.stringify(spans));
    assert.ok(!result.removed.some((r) => r.what === 'attribute' && r.on === 'span'), 'no attribute removals for an unwrapped span');
  }
});
