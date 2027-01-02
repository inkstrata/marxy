// Heading ids match github-slugger with duplicate suffixes; authored `{#id}` is kept.

import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parseMarkdown } from '../parse/parse.ts';
import { authoredHeadingId, fragmentId, HeadingIdSlugger, headingIdsForDocument, headingForFragment, headingInPart, fragmentLanding, headingStartsById, lineFragment } from './heading-ids.ts';
import { renderSafeHtml } from './pipeline.ts';

test('github-slugger duplicate suffixes are -1 then -2', () => {
  const slugger = new HeadingIdSlugger();
  assert.equal(slugger.slug('Install'), 'install');
  assert.equal(slugger.slug('Install'), 'install-1');
  assert.equal(slugger.slug('Install'), 'install-2');
});

test('authored {#id} on a heading is kept', () => {
  const doc = parseMarkdown('## Setup {#my-setup}\n', { file: 't.md' });
  const ids = headingIdsForDocument(doc);
  const heading = doc.children.find((b) => b.type === 'heading');
  assert.ok(heading);
  const key = `${heading.src.start}-${heading.src.end}`;
  assert.equal(ids.get(key), 'my-setup');
});

test('renderSafeHtml emits heading ids and marks external links', () => {
  const { html } = renderSafeHtml('# Title\n\nSee [x](https://example.invalid/).\n', { file: 't.md' });
  assert.match(html, /<h1 id="title"/);
  assert.match(html, /class="marxy-external"/);
});

test('authoredHeadingId parses the suffix from inline text', () => {
  const doc = parseMarkdown('## Hello {#custom}\n', { file: 't.md' });
  const heading = doc.children.find((b) => b.type === 'heading');
  assert.ok(heading && heading.type === 'heading');
  assert.equal(authoredHeadingId(heading.children), 'custom');
});

test('a heading never takes an id the page reserves: a footnote\'s, or a name that shadows a global', () => {
  const ids = (md: string): string[] => [...renderSafeHtml(md, { file: 't.md' }).html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
  const footnoted = ids('# Marxy fn 1\n\nx[^a]\n\n[^a]: note\n');
  assert.equal(footnoted.filter((id) => id === 'marxy-fn-1').length, 1, footnoted.join());
  assert.ok(footnoted.includes('user-content-marxy-fn-1'), footnoted.join());
  assert.deepEqual(ids('# Location\n\n# Cookie\n\n# Forms\n'), ['user-content-location', 'user-content-cookie', 'user-content-forms']);
  assert.deepEqual(ids('# T {#cookie}\n\n# U {#marxy-fnref-1}\n\n# V {#Marxy-x}\n\n# W {#fine}\n'), ['t', 'u', 'v', 'fine']);
  assert.deepEqual(ids('# Location\n\n# Location\n'), ['user-content-location', 'user-content-location-1']);
});

test('a heading keeps the id its words make: not plain ASCII, a digit first, or long', () => {
  const long = 'word '.repeat(30).trim();
  const md = `# 1. Intro\n\n## Café\n\n## Привет мир\n\n## 日本語\n\n## 🎉 Party\n\n## _private\n\n## ${long}\n`;
  const ids = ['1-intro', 'café', 'привет-мир', '日本語', '🎉-party', '_private', long.replace(/ /g, '-')];
  const { html, removed } = renderSafeHtml(md, { file: 't.md' });
  assert.deepEqual([...html.matchAll(/<h\d id="([^"]*)"/g)].map((m) => m[1]), ids);
  assert.deepEqual(removed, []);
});

test('an id in a document\'s own HTML is held to the strict shape, on a heading too', () => {
  for (const id of ['café', '1-intro', 'a'.repeat(80), 'a b', 'location', 'marxy-fn-1']) {
    for (const md of [`<h2 id="${id}">x</h2>\n`, `a <h2 id="${id}" data-marxy-s="0">x</h2> b\n`, `> <h2 id="${id}">x</h2>\n`]) {
      const { html } = renderSafeHtml(md, { file: 't.md' });
      assert.match(html, /<h2[ >]/, md);
      assert.doesNotMatch(html, / id=/, md);
    }
  }
  // A `{#id}` the author wrote with ASCII punctuation the slugger never makes stays off the page.
  assert.doesNotMatch(renderSafeHtml('# T {#a/b}\n', { file: 't.md' }).html, / id=/);
});

test('a fragment names its heading by the id the page gives it, percent-decoded once', () => {
  const md = '# snake_case name\n\n## a -- b\n\n## Repeat\n\n## Repeat\n\n## Custom {#my-id}\n\n> ## Café\n';
  const doc = parseMarkdown(md, { file: 't.md' });
  const starts = headingStartsById(doc);
  const at = (fragment: string): string | undefined => {
    const byte = starts.get(fragmentId(fragment));
    return byte === undefined ? undefined : md.slice(byte, md.indexOf('\n', byte));
  };
  assert.equal(at('#snake_case-name'), '# snake_case name');
  assert.equal(at('#a----b'), '## a -- b');
  assert.equal(at('#repeat'), '## Repeat');
  assert.equal(starts.get('repeat-1'), md.lastIndexOf('## Repeat'));
  assert.equal(at('#my-id'), '## Custom {#my-id}');
  assert.equal(at('caf%C3%A9'), '## Café', 'a heading inside a quote, by a percent-encoded fragment without its #');
  assert.equal(at('#nowhere'), undefined);
  assert.equal(fragmentId('#100%'), '100%', 'a fragment that does not decode is read as written');
});

test('a fragment finds a heading whose id the page prefixes, or whose case differs', () => {
  const md = '# Forms\n\n## Location\n\n## Cookie\n\n# Setup\n\n## Custom {#MyId}\n';
  const doc = parseMarkdown(md, { file: 't.md' });
  const starts = headingStartsById(doc);
  const at = (fragment: string): string | undefined => {
    const hit = headingForFragment(starts, fragment);
    return hit === undefined ? undefined : md.slice(hit.start, md.indexOf('\n', hit.start));
  };
  assert.equal(at('#forms'), '# Forms');
  assert.equal(at('#Location'), '## Location');
  assert.equal(at('#cookie'), '## Cookie');
  assert.equal(at('#Setup'), '# Setup');
  assert.equal(at('#MyId'), '## Custom {#MyId}');
  assert.equal(headingForFragment(starts, '#forms')?.id, 'user-content-forms', 'the id the page gives, for the click to find in the DOM');
  assert.equal(at('#nowhere'), undefined);
});

test('a line fragment is L12, L12-L20 or L12-20, and L2-cache is a heading id', () => {
  assert.equal(lineFragment('#L12'), 12);
  assert.equal(lineFragment('L12-L20'), 12);
  assert.equal(lineFragment('L12-20'), 12);
  assert.equal(lineFragment('L2-cache'), undefined);
  assert.equal(lineFragment('Later'), undefined);
});

test('an exact id wins over the same name in another case', () => {
  const md = '# setup\n\n## Other {#Setup}\n';
  const starts = headingStartsById(parseMarkdown(md, { file: 't.md' }));
  const at = (fragment: string): string | undefined => {
    const hit = headingForFragment(starts, fragment);
    return hit === undefined ? undefined : md.slice(hit.start, md.indexOf('\n', hit.start));
  };
  assert.equal(at('#Setup'), '## Other {#Setup}');
  assert.equal(at('#setup'), '# setup');
  assert.equal(at('#SETUP'), '# setup');
});

test('a fragment copied from a GitHub page, with its user-content- prefix, finds the heading', () => {
  const md = '# Setup\n\n# Forms\n';
  const starts = headingStartsById(parseMarkdown(md, { file: 't.md' }));
  assert.equal(headingForFragment(starts, '#user-content-setup')?.start, 0);
  assert.equal(headingForFragment(starts, '#user-content-Forms')?.id, 'user-content-forms');
  assert.equal(headingForFragment(starts, '#user-content-'), undefined);
});

test('a click on a line fragment lands on the line, as the Links panel goes; a heading id lands on its heading', () => {
  const md = '# Top\n\ntext\n\n## L2-cache\n';
  const starts = headingStartsById(parseMarkdown(md, { file: 't.md' }));
  const lineByte = (line: number): number => line * 100;
  assert.deepEqual(fragmentLanding(starts, '#L3', lineByte), { kind: 'line', start: 300 });
  assert.deepEqual(fragmentLanding(starts, 'L3-L5', lineByte), { kind: 'line', start: 300 });
  const cache = fragmentLanding(starts, '#L2-cache', lineByte);
  assert.equal(cache?.kind, 'heading');
  assert.equal(cache?.start, md.indexOf('## L2-cache'));
  assert.equal(fragmentLanding(starts, '#nowhere', lineByte), undefined);
});

test('a heading of the first part answers a fragment only when nothing below the part can change the answer', () => {
  const at = (part: string, fragment: string) => headingInPart(parseMarkdown(part, { file: 't.md' }), new TextEncoder().encode(part), fragment);
  const part = '# Top\n\n## Setup\n\n## Setup\n\n## See [one][far]\n\n## Last\n';
  assert.deepEqual(at(part, '#setup'), { id: 'setup', start: part.indexOf('## Setup') });
  assert.deepEqual(at(part, '#setup-1'), { id: 'setup-1', start: part.lastIndexOf('## Setup') });
  assert.equal(at(part, '#Setup'), undefined, 'a heading below may be given {#Setup}');
  assert.equal(at(part, '#last'), undefined, 'a link above it may be defined below, and its heading take the id');
  assert.equal(at(part, '#nowhere'), undefined);
  // What it says holds in the whole document, whatever follows.
  const whole = parseMarkdown(`${part}\n## Setup\n\n[far]: /last\n`, { file: 't.md' });
  for (const id of ['top', 'setup', 'setup-1']) assert.equal(at(part, `#${id}`)?.start, headingStartsById(whole).get(id));
});
