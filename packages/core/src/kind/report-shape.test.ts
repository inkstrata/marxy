// A report known by its shape: which signs count, what overrules them, what is not one, and the share of real pages it
// gets right: this repository's own working Markdown and the literature Marxy carries.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { KIND_HEAD_BYTES, detectKind } from './detect.ts';
import type { DetectInput, Reason } from './detect.ts';

const page = (...l: string[]): string => `${l.join('\n')}\n`;
const detect = (text: string, more: Partial<DetectInput> = {}) => detectKind({ path: '/r/page.md', head: new TextEncoder().encode(text), ...more });
const kindOf = (text: string, more?: Partial<DetectInput>): string => detect(text, more).kind;
const decisive = (text: string): Reason => detect(text).reasons.find((r) => r.decisive)!;

const FINDINGS = page(
  '# Saves, checked', '', 'Two of the four paths lose the last line.', '',
  '| Path | Result |', '| --- | --- |', '| `src/save.ts:88` | loses it |', '| `src/store.ts` | keeps it |', '',
  '- `W-1` high: the write is not atomic', '- `W-2` low: the message is wrong', '- `W-3` low: a second read',
);
const PARAGRAPH = 'The tide came in over the flats before anyone had thought to move the boats, and by the time the bell rang there was water in the lane and the lamps had been carried upstairs.';

test('a page of findings is a report, and says by which signs', () => {
  const why = decisive(FINDINGS);
  assert.equal(why.kind, 'report');
  assert.equal(why.tier, 6);
  assert.equal(why.signal, 'the shape of a report: code spans, paths and a table');
  assert.equal(why.at, 'line 1');
});

test('two signs are not enough, and the third may be any', () => {
  const two = ['# A', '', '## B', '', '## C', '', '- one', '- two', '- three', '- four', '- five', ''];
  assert.equal(kindOf(page(...two)), 'article');
  assert.equal(kindOf(page(...two, '```', 'x', '```')), 'report');
  assert.equal(kindOf(page(...two, '| a | b |', '|---|---|', '| 1 | 2 |')), 'report');
  assert.equal(kindOf(page(...two, 'See `a/b` and `docs/c.md:12`.')), 'report');
  assert.equal(kindOf(page(...two, 'Set `a`, `b`, `c` and `d`.')), 'report');
  assert.equal(kindOf(page(...two, 'Set `this.props` and `React.memo`.')), 'article', 'a dotted name in code is no path');
  assert.equal(kindOf(page(...two, 'a `0.4` and `1.2`')), 'article', 'nor is a number');
});

test('signs inside a fence, a comment or the front matter do not count', () => {
  const body = FINDINGS.trimEnd().split('\n').slice(4);
  assert.equal(kindOf(page('Text.', '', '```md', ...body, '```')), 'article');
  assert.equal(kindOf(page('Text.', '', '<!--', ...body, '-->')), 'article');
  assert.equal(kindOf(page('<!-- one line -->', ...body)), 'report');
  assert.equal(kindOf(page('<!--', '```', 'never closed', '-->', ...body)), 'report', 'a fence in a comment opens nothing');
  assert.equal(kindOf(page('---', 'a: "`x/y` `x/z` `q` `r`"', '---', 'Text.')), 'article');
});

test('the reader, the name and the front matter come first; so does any other shape', () => {
  assert.equal(kindOf(FINDINGS, { showAs: 'article' }), 'article');
  assert.equal(kindOf(FINDINGS, { rules: [{ glob: '/r/**', is: 'notes' }] }), 'notes');
  assert.equal(kindOf(FINDINGS, { path: '/r/README.md' }), 'readme');
  assert.equal(kindOf(FINDINGS, { path: '/r/CHANGELOG.md' }), 'changelog');
  assert.equal(kindOf(FINDINGS, { path: '/r/2026-10-10.md' }), 'notes');
  assert.equal(kindOf(FINDINGS, { path: '/r/notes/page.md' }), 'notes');
  assert.equal(kindOf(`---\nauthor: Ada\npublished: 2026-01-01\n---\n${FINDINGS}`), 'article');
  assert.equal(kindOf(`${FINDINGS}\n## You\n\na\n\n## Assistant\n\nb\n`), 'transcript');
  assert.equal(kindOf(FINDINGS, { path: '/r/a.rs' }), 'code');
});

test('a page that is only a list of links stays an article, as a list, a numbered list or a table', () => {
  const heads = ['# Contents', '', '## One', '', '## Two', ''];
  const rows = Array.from({ length: 12 }, (_, i) => `[Chapter ${i}](ch-${i}.md): what \`ch-${i}.md\` holds`);
  assert.equal(kindOf(page(...heads, ...rows.map((r) => `- ${r}`))), 'article');
  assert.equal(kindOf(page(...heads, ...rows.map((r, i) => `${i + 1}. **${r}**`))), 'article');
  assert.equal(kindOf(page(...heads, '| Page |', '| --- | --- |', ...rows.map((r) => `| ${r} | x |`))), 'article');
  // The same marks where the links are not the point.
  assert.equal(kindOf(page(...heads, ...rows.map((r, i) => `- Finding ${i}: ${r}`))), 'report');
});

test('an essay that shows code is an article, and one that is about files is a report', () => {
  const essay = (span: string): string => page(
    '# Tides', '', PARAGRAPH, '', '## Why', '', `${PARAGRAPH} Call ${span} and ${span}.`, '', '```js', 'go()', '```', '', PARAGRAPH, '',
    '## How', '', `${PARAGRAPH} Then ${span} and ${span}.`, '', ...Array.from({ length: 24 }, () => [PARAGRAPH, '']).flat(),
  );
  assert.equal(kindOf(essay('`tide.next()`')), 'article');
  assert.equal(kindOf(essay('`src/tide.ts`')), 'article', 'four paths in a long essay do not make it a report');
  assert.equal(kindOf(essay(Array.from({ length: 5 }, () => '`src/tide.ts:12`').join(' '))), 'report');
});

test('a year that opens a wrapped line does not end a paragraph, and a fence does end a list', () => {
  const section = (i: number): string[] => [`## Part ${i}`, '', PARAGRAPH, '1984. It was cold, and `go()` and `stop()` ran.', PARAGRAPH, ''];
  assert.equal(kindOf(page('# Tides', '', ...[1, 2, 3, 4].flatMap(section), '```js', 'go()', '```')), 'article');
  const afterList = (i: number): string[] => [`## Part ${i}`, '- one', '```js', 'go()', '```', `${PARAGRAPH} ${PARAGRAPH} Call \`go()\` and \`stop()\`.`, ''];
  assert.equal(kindOf(page('# Tides', '', ...[1, 2, 3, 4].flatMap(afterList))), 'article');
});

test('blank lines around a heading or a list change nothing', () => {
  const section = (i: number): string[] => [`## Part ${i}`, '', `${PARAGRAPH} ${PARAGRAPH} Call \`go()\` and \`stop()\`.`, ''];
  const essay = page('# Tides', '', ...[1, 2, 3, 4].flatMap(section), '```js', 'go()', '```');
  const items = Array.from({ length: 8 }, (_, i) => `- finding ${i}: ${PARAGRAPH} See \`go()\`.`);
  const findings = page('# Saves', '', 'What was found:', '', ...items, '', '## Next', '', 'x', '', '## Later', '', 'y');
  assert.equal(kindOf(essay), 'article');
  assert.equal(kindOf(findings), 'report');
  const tight = (text: string): string => text.replace(/\n\n/g, '\n');
  for (const eol of ['\n', '\r\n']) {
    assert.equal(kindOf(tight(essay).replace(/\n/g, eol)), 'article');
    assert.equal(kindOf(tight(findings).replace(/\n/g, eol)), 'report');
  }
});

test('other kinds of page are not reports: a recipe, minutes, a chapter, a thesis, notes in a script without spaces', () => {
  const pages: Record<string, string> = {
    recipe: page('# Flat bread', '', '## Ingredients', '', '- 500 g flour', '- 1 tsp salt', '- water', '- oil', '- yeast', '- time', '', '## Steps', '', '1. Mix.', '2. Wait.', '3. Bake.', '', '## Notes', '', 'Eat it warm.'),
    minutes: page('# Tuesday', '', '## Present', '', '- Ada', '- Grace', '- Alan', '', '## Said', '', '- the roof first', '- then the door', '- no date yet', '', '## To do', '', '- ask the mason'),
    chapter: page('# IV', '', ...Array.from({ length: 9 }, () => [PARAGRAPH, '']).flat(), '* * *', '', PARAGRAPH),
    thesis: page('# Method', '', PARAGRAPH, '', '## Sample', '', PARAGRAPH, '', '## Measures', '', PARAGRAPH, '', '| n | mean |', '|---|---|', '| 12 | 0.4 |', '', PARAGRAPH, '', '[@ada1843, p. 4]'),
    japanese: page('# 潮の本', '', ...Array.from({ length: 6 }, () => ['潮が満ちてくる前に船を動かそうと考えた者は誰もいなかったので、鐘が鳴る頃には路地に水があふれ、灯りは二階へ運ばれていた。`潮`を見よ。', '']).flat(), '## 二', '', '本文。', '', '## 三', '', '本文。', '', '```', 'x', '```'),
  };
  for (const [name, text] of Object.entries(pages)) assert.equal(kindOf(text), 'article', name);
});

test('sixteen kilobytes made to be slow to read are read at once', () => {
  const fill = (s: string): string => s.repeat(Math.ceil((16 * 1024) / s.length));
  const hostile = ['`', '`a', '`a.', '`././', '[', '- [', '|-', '|:-:', '- ', '|---', '---|', '<!--', '`a`', ' ', '\t|', '1', '[a](', `\`${'a.'.repeat(4000)} `].flatMap((s) => [fill(s), `${fill(s)}\n`, fill(`${s}\n`)]);
  for (const text of hostile) {
    const from = performance.now();
    detect(text);
    assert.ok(performance.now() - from < 250, JSON.stringify(text.slice(0, 12)));
  }
});

// ---- real pages ----

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const markdown = execFileSync('git', ['ls-files', '*.md'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n').filter((f) => f !== '' && existsSync(`${root}/${f}`));
const head = (file: string): Uint8Array => new Uint8Array(readFileSync(`${root}/${file}`)).subarray(0, KIND_HEAD_BYTES);

test("four in five of this repository's working pages that are nothing more particular read as reports", () => {
  const working = markdown.filter((f) => !/(^|\/)(sources|fixtures|commonplace)\//.test(f));
  const kinds = working.map((f) => detectKind({ path: `/${f}`, head: head(f) }).kind);
  const reports = kinds.filter((k) => k === 'report').length;
  const plain = reports + kinds.filter((k) => k === 'article').length;
  assert.ok(plain > 300, `only ${plain} pages found`);
  assert.ok(reports / plain >= 0.8, `${reports} of ${plain}`);
});

test('none of the literature Marxy carries reads as a report, its byline taken off', () => {
  const pieces = markdown.filter((f) => f.includes('/commonplace/pieces/'));
  assert.ok(pieces.length >= 30, `only ${pieces.length} pieces found`);
  const reports = pieces.filter((f) => {
    const text = new TextDecoder().decode(head(f)).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
    return kindOf(text) === 'report';
  });
  assert.deepEqual(reports, []);
});
