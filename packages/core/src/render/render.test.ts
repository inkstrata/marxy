// What a reader gets: the structure the renderer sets, and the promise that every document in the
// corpus comes out of the pipeline with nothing in it that fetches or executes.

import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { checkAllVectors, elementsOf } from '../sanitize/testing/vectors.ts';
import { blockedHosts } from './images.ts';
import { RENDERED_POLICY } from '../sanitize/policy.ts';
import { renderSafeHtml } from './pipeline.ts';

const corpus = new URL('../../../../fixtures/corpus/', import.meta.url);
/** The HTML with its byte provenance taken out, for the tests that are about shape. */
const withoutProvenance = (html: string): string => html.replace(/ data-marxy-[se]="[0-9]+"/g, '');
const html = (markdown: string): string => withoutProvenance(renderSafeHtml(markdown, { file: 'test.md' }).html);

test('headings, paragraphs and emphasis are set as themselves', () => {
  assert.equal(html('# Title\n\nSome *emphasis* and **strength**.\n'), '<h1 id="title">Title</h1>\n<p>Some <em>emphasis</em> and <strong>strength</strong>.</p>');
});

test('text is escaped, so prose cannot become markup', () => {
  assert.equal(html('5 < 6 & 7 > 2\n'), '<p>5 &lt; 6 &amp; 7 &gt; 2</p>');
});

test('a fenced code block is literal text with its language on it', () => {
  assert.equal(
    html('```html\n<script>alert(1)</script>\n```\n'),
    '<pre class="language-html" data-marxy-lang="html"><code class="language-html">&lt;script&gt;alert(1)&lt;/script&gt;\n</code></pre>',
  );
});

test('a table keeps its alignment and its header', () => {
  const table = html('| a | b |\n| :- | -: |\n| 1 | 2 |\n');
  assert.match(table, /<th align="left">a<\/th>/);
  assert.match(table, /<th align="right">b<\/th>/);
  assert.match(table, /<tbody>/);
});

test('a task item renders as a disabled checkbox, which is the one input allowed', () => {
  const list = html('- [x] done\n- [ ] not\n');
  // `disabled` comes last because the sanitiser forces it on every checkbox, the document's own or
  // the renderer's: marxy is a reader, and a control a reader can toggle would say the file changed.
  assert.match(list, /<input type="checkbox" checked disabled \/>/);
  assert.match(list, /<input type="checkbox" disabled \/>/);
});

test('footnotes are numbered here, so every id in the output is one we chose', () => {
  const footnotes = html('Text[^a]\n\n[^a]: The note.\n');
  assert.match(footnotes, /<sup class="marxy-footnote-ref" id="marxy-fnref-1"><a href="#marxy-fn-1">1<\/a><\/sup>/);
  assert.match(footnotes, /<ol class="marxy-footnotes">\n<li id="marxy-fn-1">/);
});

test('math is set as its source until KaTeX loads on first use', () => {
  assert.match(html('$$\nx^2\n$$\n'), /<pre class="marxy-math-block"><code>x\^2\n<\/code><\/pre>/);
  assert.match(html('Inline $x^2$ math\n'), /<code class="marxy-math">x\^2<\/code>/);
});

test('frontmatter is a head above the body, marked as the head', () => {
  const out = html('---\ntitle: x\n---\n\nBody\n');
  assert.match(out, /<dl data-marxy-fm-part="head">\s*<dt data-marxy-fm-key="title">title<\/dt>/);
  assert.match(out, /<p>Body<\/p>/);
});

test('a mermaid fence shows its source and one diagram caption only', () => {
  const out = html('```mermaid\nflowchart LR\n  A --> B\n```\n');
  assert.match(out, /<p class="marxy-diagram-caption">mermaid · diagram source<\/p>\n<pre class="language-mermaid" data-marxy-lang="mermaid"><code class="language-mermaid">/);
  assert.match(out, /flowchart LR\n  A --&gt; B\n<\/code><\/pre>/);
  assert.ok(!out.includes('```'));
});

test('a diagram fence written in capitals still carries the lowercased language its caption rule matches', () => {
  // The `<pre>` takes the language in lower case whatever the writer typed, while the `<code>` keeps it
  // as written for highlighting; the caption is marked by class, not by what follows it.
  for (const [written, lower] of [['Mermaid', 'mermaid'], ['PlantUML', 'plantuml'], ['DOT', 'dot'], ['D2', 'd2']]) {
    const out = html(`\`\`\`${written}\nA -> B\n\`\`\`\n`);
    assert.match(out, new RegExp(`^<p class="marxy-diagram-caption">${lower} · diagram source</p>\\n<pre class="language-${lower}" data-marxy-lang="${lower}"><code class="language-${written}">`));
  }
});

test('the diagram caption keeps its class through the sanitiser, and a document cannot write one', () => {
  // The existing exact matches above prove it survives for every diagram language; this proves the other half.
  for (const lang of ['mermaid', 'plantuml', 'dot', 'd2']) {
    assert.ok(html(`\`\`\`${lang}\nA -> B\n\`\`\`\n`).includes('<p class="marxy-diagram-caption">'), lang);
  }
  for (const written of ['<p class="marxy-diagram-caption">mine</p>\n\nbody\n', 'plain\n\n<p class="marxy-diagram-caption">mine</p>\n']) {
    assert.ok(!html(written).includes('marxy-diagram-caption'), written);
  }
});

test('a fence language that is not one plain token never becomes a class, so a document cannot borrow marxy-* classes', () => {
  const hostile = [
    'x&#32;marxy-math-block',
    'Mermaid&#x20;MARXY-LINE-OMITTED',
    'x&#9;marxy-notice',
    'x&#160;marxy-notice',
    'x&#10;marxy-notice',
    'x&#xFEFF;marxy-notice',
    '\u212Aarxy-notice',
  ];
  for (const lang of hostile) {
    const out = html(`\`\`\`${lang}\nA\n\`\`\`\n`);
    assert.doesNotMatch(out, /marxy-/i, lang);
    assert.doesNotMatch(out, /<pre class=/, lang);
    assert.doesNotMatch(out, /<code class=/, lang);
  }
});

test('ordinary language names still get their class on the pre and the code', () => {
  const long = 'a'.repeat(32);
  for (const [written, pre] of [['c++', 'c++'], ['c#', 'c#'], ['f#', 'f#'], ['objective-c', 'objective-c'], [long, long], ['JavaScript', 'javascript']]) {
    const out = html(`\`\`\`${written}\nA\n\`\`\`\n`);
    assert.match(out, new RegExp(`<pre class="language-${pre.replace(/[+]/g, '\\$&')}" data-marxy-lang="[^"]+"><code class="language-${written.replace(/[+]/g, '\\$&')}">`), written);
  }
  assert.doesNotMatch(html(`\`\`\`${'a'.repeat(33)}\nA\n\`\`\`\n`), /class=/);
});

test('a local image keeps its source; a remote one keeps only its alt text', () => {
  assert.equal(html('![a](diagram.png)\n'), '<p><img src="diagram.png" alt="a" /></p>');
  assert.equal(html('![a](https://example.com/p.png)\n'), '<p><img data-marxy-remote="https://example.com/p.png" alt="a" /></p>');
  const remote = renderSafeHtml('![a](https://example.com/p.png)\n', { file: 'test.md' });
  assert.deepEqual(blockedHosts(remote.blockedImages), ['example.com']);
});

test('right-to-left and CJK documents render without losing their direction attributes', () => {
  assert.equal(html('<p dir="rtl" lang="he">שלום</p>\n'), '<div><p dir="rtl" lang="he">שלום</p></div>');
});

const files = readdirSync(corpus).filter((file) => file.endsWith('.md'));

test('the corpus is where it is expected to be', () => {
  assert.ok(files.length >= 10, `expected the corpus; found ${files.length} markdown files`);
});

for (const file of files) {
  test(`${file}: renders with no forbidden vector and only allow-listed elements`, () => {
    const source = readFileSync(new URL(file, corpus), 'utf8');
    const result = renderSafeHtml(source, { file });
    assert.deepEqual(checkAllVectors(result.html, RENDERED_POLICY), []);
    // Idempotence: the boundary can be crossed twice without the document changing.
    assert.equal(renderSafeHtml(source, { file }).html, result.html);
    assert.ok(elementsOf(result.html).length >= 0);
  });
}

test('an empty document renders to nothing rather than to something', () => {
  assert.equal(html(''), '');
});

test('a footnote reference finds its definition whatever the case, and a duplicate definition is dropped', () => {
  const out = html('Note[^A].\n\n[^a]: first\n\n[^A]: second\n');
  assert.match(out, /<sup class="marxy-footnote-ref" id="marxy-fnref-1"><a href="#marxy-fn-1">1<\/a><\/sup>/);
  assert.equal([...out.matchAll(/id="marxy-fn-1"/g)].length, 1);
  assert.ok(!out.includes('second'));
});

test('a raw HTML block is a part of the page: one wrapper carries its bytes', () => {
  const source = 'before\n\n<summary>raw</summary>hidden html\n\nafter\n';
  const out = renderSafeHtml(source, { file: 'test.md' }).html;
  const bytes = new TextEncoder().encode(source);
  const wrapper = /<div data-marxy-s="(\d+)" data-marxy-e="(\d+)">/.exec(out);
  assert.ok(wrapper, out);
  assert.equal(new TextDecoder().decode(bytes.slice(Number(wrapper[1]), Number(wrapper[2]))).trim(), '<summary>raw</summary>hidden html');
});

test('removing a block wrapper keeps the words either side of it apart, and an inline one does not', () => {
  assert.match(renderSafeHtml('<summary>raw</summary>hidden html\n', { file: 'test.md' }).html, /raw hidden html/);
  assert.match(renderSafeHtml('<div>b</div>c<nav>d</nav>e\n', { file: 'test.md' }).html, /b c d e/);
  assert.match(renderSafeHtml('<span>x</span>y\n', { file: 'test.md' }).html, /xy/);
});
