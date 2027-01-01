// The words a file card leads with: the kind, and what decided it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentTypeFor, nameTypeOf } from '@marxy/core';
import { sourceWords, verdictWords, whyLines, type ViewedFile } from './file.ts';

/** A file whose bytes are not text and carry no signature, under `path`. */
function noise(path: string): ViewedFile {
  const signals = { class: 'binary' } as const;
  return {
    path, size: 3, mtimeMs: null, createdMs: null, head: Uint8Array.of(7, 0, 1), signals,
    row: contentTypeFor(path, signals)!, named: nameTypeOf(path), guessed: false, magic: null,
  };
}

test('bytes that name nothing: a name that says a kind of bytes gives it, one that says text does not', () => {
  const said = (path: string): string[] => [verdictWords(noise(path), null), sourceWords(noise(path), 'card')];
  assert.deepEqual(said('/r/letter.rtf'), ['RTF document', 'from its name']);
  assert.deepEqual(said('/r/site.der'), ['Certificate', 'from its name']);
  assert.deepEqual(said('/r/notes.md'), ['Unknown kind', 'its name says .md, its bytes are not text']);
  assert.deepEqual(said('/r/mystery'), ['Unknown kind', 'not text, and nothing in its name or first bytes says more']);
});

test('the reasons never blame nothing: no line says 0 % is not printable', () => {
  const plain = { ...noise('/r/letter.rtf'), head: new TextEncoder().encode('just plain words, not rtf\n') };
  assert.ok(whyLines(plain, null).every((l) => !/ 0 %/.test(l)), whyLines(plain, null).join(' | '));
});
