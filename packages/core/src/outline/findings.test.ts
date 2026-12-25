import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parseMarkdown } from '../parse/parse.ts';
import { findingsOf, headingIsFinding, isId, leadOf, listHasFindings, sentenceColumn } from './findings.ts';

const parse = (text: string) => parseMarkdown(new TextEncoder().encode(text), { file: '/r/report.md' });
const parts = (text: string): readonly string[] | null => {
  const lead = leadOf(text);
  return lead && [text.slice(lead.idStart, lead.idEnd), text.slice(lead.idEnd, lead.separatorEnd), text.slice(lead.tagStart, lead.tagStart + lead.tag.length), text.slice(lead.end)];
};
const found = (text: string) => findingsOf(parse(text)).map((f) => [f.place, f.id, f.tag, f.sentence]);

test('an id is one to three groups of capitals and a number, and nothing longer', () => {
  for (const id of ['MT-02', 'OUT-01', 'B174', 'F3', 'Q-06', 'REL-WIN-12b', 'A-B-C-1234']) assert.ok(isId(id) && leadOf(`${id} x`)?.id === id, id);
  for (const no of ['mt-02', 'MT-02345', 'MT-', 'MT', '02', 'A-B-C-D-1', 'ABCDEFGHI-1', 'B174abc', 'MT-02-x1', '']) assert.ok(!isId(no), no);
  assert.equal(leadOf('B174abc is a name'), null);
});

test('the id, its separator and its tag are told apart, and the text after them is whole', () => {
  assert.deepEqual(parts('MT-02 [SHOULD] The sentence.'), ['MT-02', '', '[SHOULD]', ' The sentence.']);
  assert.deepEqual(parts('Q-06 \u00b7 How?'), ['Q-06', ' \u00b7', '', ' How?']);
  assert.deepEqual(parts('B5: The weight'), ['B5', ':', '', ' The weight']);
  assert.deepEqual(parts('\n  B5 \u2014 x'), ['B5', ' \u2014', '', ' x']);
  assert.deepEqual(parts('REL-1 [BLOCKER for CI] x'), ['REL-1', '', '[BLOCKER for CI]', ' x']);
  assert.deepEqual(parts('B140 Two panes'), ['B140', '', '', ' Two panes']);
  assert.deepEqual(parts('F4 [a tag that is far too long for one]'), ['F4', '', '', ' [a tag that is far too long for one]']);
  assert.equal(parts('F4:x')?.[1], '', 'a separator has a space after it');
});

test('a block is read to 64 characters, however long it is', () => {
  const long = `ABCDEFGH-ABCDEFGH-ABCDEFGH-1234b [${'x'.repeat(24)}] ${'y '.repeat(500_000)}`;
  assert.equal(leadOf(long)?.tag.length, 26);
  assert.equal(leadOf(' '.repeat(70) + 'MT-02 x'), null);
});

test('an id is alone when no word of its block stands after it', () => {
  for (const text of ['F63', '  F63\n', 'F63 ', 'F63: ', 'MT-01 \u2014\n  ']) assert.equal(leadOf(text)?.alone, true, text);
  // A colon with no space after it is in the line, as are a tag and a word.
  for (const text of ['F63:', 'F63 [SHOULD]', 'F63 x', 'F63: x', 'F63 \u00b7 x']) assert.equal(leadOf(text)?.alone, false, text);
  assert.equal(leadOf(`F63${' '.repeat(80)}x`)?.alone, false, 'what follows was not read');
});

test('a list has findings when half its items open with an id and two share letters or one has a tag', () => {
  const list = (...items: string[]) => listHasFindings(items.map(leadOf));
  assert.ok(list('MT-01 a', 'MT-02 b'));
  assert.ok(list('MT-01 a', 'MT-02 b', 'c', 'd'));
  assert.ok(!list('MT-01 a', 'MT-02 b', 'c', 'd', 'e'));
  assert.ok(list('SEC-01 [BLOCKER] a'), 'one item with a tag');
  assert.ok(!list('F3 is the key that opens it'), 'one item without');
  assert.ok(!list('UTF-8 is read', 'ISO-8601 is not'), 'two terms that share nothing');
  assert.ok(!list());
});

test('a heading is a finding at level 2 to 4, with a separator or a tag', () => {
  assert.ok(headingIsFinding(3, leadOf('B174: x')));
  assert.ok(headingIsFinding(2, leadOf('REL-04 [SHOULD] x')));
  assert.ok(!headingIsFinding(3, leadOf('B174 x')));
  assert.ok(!headingIsFinding(1, leadOf('B174: x')) && !headingIsFinding(5, leadOf('B174: x')));
});

const cells = (...rows: string[][]) => rows.map((row) => row.map((text) => ({ text: text.replaceAll('`', ''), plain: text.replace(/`[^`]*`/g, ' ') })));

test('the sentence is the first column of words after the id', () => {
  assert.equal(sentenceColumn(cells(['MT-01', 'The installer is never checked against the build'])), 1);
  assert.equal(sentenceColumn(cells(['MT-01', '[SHOULD]', '5 Dec', '`packages/theme/src/font-faces.ts:120`', 'The first screen waits for a font'])), 4);
  assert.equal(sentenceColumn(cells(['MT-01', 'packages/theme/src/font-faces.ts and src/b.ts', 'The first screen waits for a font'])), 2, 'a path is not words');
  assert.equal(sentenceColumn(cells(['MT-01', '[a tag of twenty-four ch]', 'x'])), -1, 'nor is a tag');
  assert.equal(sentenceColumn(cells(['MT-01', '212 ms', '340 ms'], ['MT-02', '18 ms', '22 ms'])), -1, 'a table of figures has none');
  assert.equal(sentenceColumn(cells(['MT-01', ''], ['MT-02', 'The first screen waits for a font'])), 1, 'an empty cell is not counted');
  assert.equal(sentenceColumn([]), -1);
});

test('a wide character counts as two, so a short Chinese or Japanese finding is a sentence', () => {
  assert.equal(sentenceColumn(cells(['MT-01', '高', '首屏等待一个从未用到的字体'])), 2);
  assert.equal(sentenceColumn(cells(['MT-01', '高', 'フォントを待って表示が遅れる'])), 2);
  assert.equal(sentenceColumn(cells(['MT-01', '严重程度', '一二三四五六七八九十'])), -1, 'ten are twenty, and no more than twenty');
});

test('the findings of a page, in its order: headings, items and rows', () => {
  const page = `# Report

## REL-04 [SHOULD] The workflow never checks \`src-tauri\`

Text.

- **MT-01 [BLOCKER] A strong sentence. Of two.** Then more.
- **MT-02** Plain to its first stop, at v0.1.0. Not this.
- \`MT-03\`: *slanted* words
- no id

1. MT-08 a numbered list is left alone
2. MT-09 as it is

- [ ] MT-10 [SHOULD] a task has its box

> - \`B12\`: In a quote.
> - B13: And there.

| ID | Severity | Finding |
| --- | --- | --- |
| WEB-01 | [BLOCKER] | The first screen waits for a font that is never used |
| WEB-02 | [SHOULD] | A held key opens the same file eleven times |

| ID | Median |
| --- | --- |
| WEB-01 | 212 ms |

### WEB-03 x
`;
  assert.deepEqual(found(page), [
    ['heading', 'REL-04', '[SHOULD]', 'The workflow never checks src-tauri'],
    ['list', 'MT-01', '[BLOCKER]', 'A strong sentence. Of two.'],
    ['list', 'MT-02', '', 'Plain to its first stop, at v0.1.0.'],
    ['list', 'MT-03', '', 'slanted words'],
    ['list', 'B12', '', 'In a quote.'],
    ['list', 'B13', '', 'And there.'],
    ['table', 'WEB-01', '[BLOCKER]', 'The first screen waits for a font that is never used'],
    ['table', 'WEB-02', '[SHOULD]', 'A held key opens the same file eleven times'],
  ]);
  assert.equal(findingsOf(parse(page), 3).length, 3);
  assert.deepEqual(found('Plain words, `UTF-8`, and no list.\n'), []);
});
