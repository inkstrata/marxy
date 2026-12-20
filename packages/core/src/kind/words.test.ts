import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS } from '../contracts/kinds.ts';
import { FILE_TYPES } from './registry.ts';
import { READER_KIND_WORDS, ROW_KIND_WORDS, VIEWER_KIND_WORDS, VIEWER_KINDS, aNoun, aTitle, rowNoun, type KindWords } from './words.ts';

const all = (): KindWords[] => [...Object.values(ROW_KIND_WORDS), ...Object.values(VIEWER_KIND_WORDS), ...Object.values(READER_KIND_WORDS)];

test('every binary row the registry names has a noun in the kinds table', () => {
  const missing = FILE_TYPES.filter((r) => r.kind === 'binary' && !ROW_KIND_WORDS[r.id]).map((r) => r.id);
  assert.deepEqual(missing, [], 'a binary row with no entry in ROW_KIND_WORDS');
});

test('every row that has its own page or card has a noun in the kinds table', () => {
  const missing = FILE_TYPES.filter((r) => r.viewer !== 'text' && r.viewer !== 'html' && !ROW_KIND_WORDS[r.id]).map((r) => r.id);
  assert.deepEqual(missing, []);
});

test('every viewer kind and every reader kind has an entry', () => {
  assert.deepEqual(VIEWER_KINDS.filter((k) => !VIEWER_KIND_WORDS[k]), []);
  assert.deepEqual(KINDS.filter((k) => !READER_KIND_WORDS[k]), []);
  assert.equal(Object.keys(VIEWER_KIND_WORDS).length, VIEWER_KINDS.length, 'an entry for a viewer kind the list does not name');
  assert.equal(Object.keys(READER_KIND_WORDS).length, KINDS.length, 'an entry for a reader kind the contract does not name');
});

test('an entry is a noun, a title and a verdict, with nothing blank and no article in the noun', () => {
  for (const w of all()) {
    assert.ok(w.noun && w.title && w.verdict, JSON.stringify(w));
    assert.doesNotMatch(w.noun, /^(a|an|the) /i, `${w.noun} carries an article`);
    assert.equal(w.title.charAt(0), w.title.charAt(0).toUpperCase());
  }
});

test('the article is chosen from how the noun is said', () => {
  assert.equal(rowNoun('image'), 'an image');
  assert.equal(rowNoun('pdf'), 'a PDF');
  assert.equal(rowNoun('svg'), 'an SVG drawing');
  assert.equal(rowNoun('spreadsheet'), 'a workbook');
  assert.equal(rowNoun('audio'), 'audio');
  assert.equal(rowNoun('midi'), 'MIDI notes');
  assert.equal(aTitle(READER_KIND_WORDS.article), 'An article');
  assert.equal(aTitle(READER_KIND_WORDS.docs), 'Documentation');
  assert.equal(aNoun(VIEWER_KIND_WORDS.sheet), 'a workbook');
  assert.equal(rowNoun('nothing-like-this'), undefined);
});

test('one kind has one word in every list', () => {
  assert.equal(ROW_KIND_WORDS.spreadsheet!.noun, VIEWER_KIND_WORDS.sheet.noun);
  assert.equal(ROW_KIND_WORDS.book!.noun, VIEWER_KIND_WORDS.book.noun);
  assert.equal(ROW_KIND_WORDS.archive!.noun, VIEWER_KIND_WORDS.archive.noun);
  assert.equal(ROW_KIND_WORDS.pdf!.noun, VIEWER_KIND_WORDS.pdf.noun);
});
