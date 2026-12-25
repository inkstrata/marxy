import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parseMarkdown } from '../parse/parse.ts';
import { findingsOf, headingIsFinding, isId, leadOf, listHasFindings, NOT_TEXT, sentenceColumn } from './findings.ts';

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
});

test('an id is the line\'s own only where it ends: text that runs straight on from it leaves the line without one', () => {
  const none = {
    'a longer id': ['REL-04.1 the first part', 'MT-02-x1 a', 'MT-02_a b', 'B174B a', 'MT-02345 a'],
    'a range': ['F63\u2013F70: the rows left', 'F63-F70 a', 'F63 \u2013 F70: a', 'F63\u2013 F70 a', 'F63 - F70 a', 'F63\u201370: a', 'F63 \u2013 70: a'],
    'a list of ids': ['R10, R11: decide', 'R10,R11 a', 'R10; R11', 'R10 & F11 a', 'R10+R11 a', 'R10 \u00b7 R11 \u00b7 R12', 'B174 and B185 share', 'A4 and A5', 'B174 \u0438 B185 a'],
    'a slash': ['MT-01/MT-02 both fail', 'MT-01 / MT-02 both fail', 'F63/x.ts a'],
    'a bracket': ['F63) a', 'F63(a) b', 'F63[0].x a', 'F63[a tag that is far too long for one] b'],
    'a mark or a letter': ["TYP-04's WebKit bug", 'TYP-04\u2019s bug', 'F42, because', 'F63; a', 'F63? a', 'F63" a', 'F4:x', 'F63\u2026 a'],
    'letters of another script': ['F63\u306e\u8aac\u660e', 'F63\u060c \u05d0', '\u05d0 F63', 'F63\u200f a'],
    'what is no text': [`F63${NOT_TEXT}`, `F63${NOT_TEXT} a`],
  };
  for (const [kind, texts] of Object.entries(none)) for (const text of texts) assert.equal(leadOf(text), null, `${kind}: ${text}`);
  const own = ['F63', 'F63 a', 'F63\u00a0a', 'F63\na', 'F63: a', 'F63: B174 again', 'F63. A', 'F63 \u2013 a', 'F63 (a) b', 'F63 \u05d0', 'F63[SHOULD] a', 'F63 [SHOULD]: a', 'F63 - 3 files are lost', 'EDS-05 \u00b7 CM6 on a phone', 'BUF-11 \u00b7 SHA-256 speed', 'MT-03 repeats MT-01', `F63 ${NOT_TEXT}`];
  for (const text of own) assert.equal(leadOf(text)?.idEnd, /^[A-Z\d-]+/.exec(text)![0].length, text);
});

test('a line about another id keeps its own, and a list or a range of ids has none', () => {
  // What the line gives: its id with what is hung beside it, or null.
  const table: [string, string | null][] = [
    ['SEC-01 the S3 bucket is open', 'SEC-01'],
    ['SEC-01 the SHA-1 sum is trusted', 'SEC-01'],
    ['B174 \u0438 F50 a', 'B174'],
    ['MT-01\uff1athe page', 'MT-01\uff1a'],
    ['MT-01\uff1a\u8aac\u660e', 'MT-01\uff1a'],
    ['MT-01\uff1a', 'MT-01\uff1a'],
    ['MT-01\u2014the page', 'MT-01\u2014'],
    ['MT-01\u2014CM6 on a phone', 'MT-01\u2014'],
    ['MT-01\u2014\u2014\u8aac\u660e', 'MT-01\u2014\u2014'],
    ['MT-01 \u2014 3 files are lost', 'MT-01 \u2014'],
    ['MT-01 -- the page', 'MT-01'],
    ['MT-01 -- CM6 on a phone', 'MT-01'],
    ['MT-01 -- 3 files are lost', 'MT-01'],
    ['GPT-4 is a model', 'GPT-4'],
    ['ISO-8601 dates', 'ISO-8601'],
    ['SEC-01 and SEC-02 are open', null],
    ['A4 and A5', null],
    ['R10 / 11', null],
    ['R10 / 11 are left', null],
    ['R10 / R11', null],
    ['F63 -- F70', null],
    ['F63 -- F70: the rows left', null],
    ['F63 -- 70: the rows left', null],
    ['F63--F70', null],
    ['F63\u2014F70: the rows left', null],
    ['F63\u201470: the rows left', null],
    ['F63\u201470\uff1a\u8aac\u660e', null],
    ['F63\u2014\u2014F70\uff1a\u8aac\u660e', null],
    ['F63\u2013F70', null],
  ];
  for (const [text, gives] of table) {
    const lead = leadOf(text);
    assert.equal(lead && text.slice(lead.idStart, lead.separatorEnd), gives, text);
  }
});

test('one line about another id does not unset its list, and a term alone is no finding', () => {
  assert.deepEqual(found('- SEC-01 the S3 bucket is open\n- SEC-02 a key is in the log\n').map(([, id]) => id), ['SEC-01', 'SEC-02']);
  assert.deepEqual(found('- MT-01\uff1aone\n- MT-02\u2014two\n').map(([, id, , sentence]) => [id, sentence]), [['MT-01', 'one'], ['MT-02', 'two']]);
  for (const text of ['- GPT-4 is a model\n', '- ISO-8601 dates\n- UTF-8 text\n', '- A4 and A5\n- A3 and A4\n', '- F63 -- F70\n- F71 -- F85\n']) assert.deepEqual(found(text), [], text);
});

test('an id inside a link, code or strong words goes by the text that follows it, wherever that stands', () => {
  const ids = (text: string) => found(text).map(([, id]) => id);
  assert.deepEqual(ids('- [MT-01](#a) a\n- `MT-02`: b\n- [`MT-03` c](#c)\n'), ['MT-01', 'MT-02', 'MT-03']);
  assert.deepEqual(ids('- [MT-01](#a).1 a\n- [MT-02](#b).1 b\n'), []);
  assert.deepEqual(ids('- **R10**, **R11**: a\n- **R12**, **R13**: b\n'), []);
  assert.deepEqual(ids('- `F63.ts` a\n- `F64.ts` b\n'), []);
  assert.deepEqual(ids('- F63![a](a.png) a\n- F64[^1] b\n\n[^1]: c\n'), []);
  assert.deepEqual(found('- F63 a\n- F64 ![a](a.png) b\n').map(([, id, , sentence]) => [id, sentence]), [['F63', 'a'], ['F64', '']]);
  assert.deepEqual(ids('### REL-04.1: a\n\n### F63\u2013F70: b\n\n### R10, R11: c\n\n### B174:\n'), ['B174']);
});

test('a block is read to 64 characters, however long it is', () => {
  const long = `ABCDEFGH-ABCDEFGH-ABCDEFGH-1234b [${'x'.repeat(24)}] ${'y '.repeat(500_000)}`;
  assert.equal(leadOf(long)?.tag.length, 26);
  assert.equal(leadOf(' '.repeat(70) + 'MT-02 x'), null);
  assert.equal(leadOf(' '.repeat(59) + 'MT-02.1 x'), null, 'what stands next was not read');
});

test('an id is alone when no word of its block stands after it', () => {
  for (const text of ['F63', '  F63\n', 'F63 ', 'F63: ', 'F63:', 'MT-01 \u2014\n  ']) assert.equal(leadOf(text)?.alone, true, text);
  for (const text of ['F63 [SHOULD]', 'F63 x', 'F63: x', 'F63 \u00b7 x']) assert.equal(leadOf(text)?.alone, false, text);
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
