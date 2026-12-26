import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { containerOf, heldInZip } from './held.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);

test('a head is a zip, a compound file or neither, however short', () => {
  assert.equal(containerOf(new Uint8Array([0x50, 0x4b, 3, 4, 0])), 'zip');
  assert.equal(containerOf(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])), 'compound');
  for (const b of [[], [0x50, 0x4b], [0xd0, 0xcf, 0x11, 0xe0], [1, 2, 3, 4, 5, 6, 7, 8]]) assert.equal(containerOf(new Uint8Array(b)), null);
});

test('a zip is the document its parts or its stated type say, its name’s own format first, and nothing when neither says', () => {
  const types = '[content_types].xml';
  assert.equal(heldInZip([types, 'word/document2.xml', 'word/embeddings/xl/a.xml'], null, 'doc'), 'docx');
  assert.equal(heldInZip([types, 'ppt/presentation.xml'], null, 'docx'), 'pptx');
  assert.equal(heldInZip([types, 'xl/workbook.xml'], null, 'doc'), 'xlsx');
  assert.equal(heldInZip([types, 'word/a.xml', 'ppt/b.xml'], null, 'pptx'), 'pptx');
  assert.equal(heldInZip(['content.xml'], enc('application/vnd.oasis.opendocument.text-template'), 'doc'), 'odt');
  assert.equal(heldInZip(['content.xml'], enc('application/vnd.oasis.opendocument.presentation'), 'odt'), 'odp');
  assert.equal(heldInZip(['content.xml'], enc('application/vnd.oasis.opendocument.spreadsheet'), 'odt'), 'ods');
  // A folder called word in an ordinary zip is no document, nor is an EPUB.
  assert.equal(heldInZip(['word/list.txt'], null, 'doc'), null);
  assert.equal(heldInZip(['OEBPS/a.xhtml'], enc('application/epub+zip'), 'doc'), null);
});
