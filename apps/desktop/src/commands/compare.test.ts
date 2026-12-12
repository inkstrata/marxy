// Compare reads a file that is not UTF-8 as the reader does: decoded, never as its raw bytes. Over the memory shell.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryShell } from '../shell/memory.ts';
import { chooseEncoding, clearEncodingChoices, encodedIo, forgetEncoding, textForStore } from '../document/encoding.ts';
import { openDocumentStore } from '../document/store.ts';
import { changesDocument, sameness, sideOf } from './compare.ts';

const LATIN1 = Uint8Array.from([0x43, 0x61, 0x66, 0xe9, 0x0a]); // "Café\n"
const UTF8 = new TextEncoder().encode('Café\n');
const utf16 = (text: string): Uint8Array => {
  const out = new Uint8Array(2 + text.length * 2);
  out[0] = 0xff;
  out[1] = 0xfe;
  for (let i = 0; i < text.length; i++) {
    out[2 + i * 2] = text.charCodeAt(i) & 0xff;
    out[3 + i * 2] = text.charCodeAt(i) >> 8;
  }
  return out;
};
const read = (b: Uint8Array): string => new TextDecoder().decode(b);

test('a closed Latin-1 file the reader chose an encoding for is compared as text, with no U+FFFD', async () => {
  const shell = createMemoryShell({ '/r/a.md': LATIN1, '/r/b.md': new TextEncoder().encode('Café!\n') });
  chooseEncoding('/r/a.md', 'windows-1252');
  const a = await sideOf(shell, '/r/a.md', null);
  const b = await sideOf(shell, '/r/b.md', null);
  const d = changesDocument('b.md', a.text, b.text, 'x');
  assert.equal(d.kind, 'document');
  if (d.kind === 'document') {
    assert.ok(!d.text.includes('\uFFFD'), d.text);
    assert.ok(d.text.includes('-Café') && d.text.includes('+Café!'), d.text);
  }
  assert.deepEqual([...a.raw], [...LATIN1], 'its size is the file\'s bytes');
  clearEncodingChoices();
});

test('a closed UTF-16 file is compared as text, and the same text in two encodings says so', async () => {
  const shell = createMemoryShell({ '/r/u.md': utf16('Café\n'), '/r/p.md': UTF8 });
  const u = await sideOf(shell, '/r/u.md', null);
  const p = await sideOf(shell, '/r/p.md', null);
  assert.equal(read(u.text), 'Café\n');
  assert.equal(changesDocument('p.md', u.text, p.text, 'x').kind, 'none');
  assert.equal(sameness(u, p), 'text');
  assert.equal(sameness(p, await sideOf(shell, '/r/p.md', null)), 'bytes');
});

test('an open file is its text as it stands, and its size is its bytes on disk', async () => {
  const shell = createMemoryShell({ '/r/u.md': utf16('Café\n') });
  const text = await textForStore(shell, '/r/u.md', await shell.peekFile('/r/u.md'), null);
  const store = await openDocumentStore(encodedIo({ writeFileAtomic: (p, b) => shell.writeFileAtomic(p, b), peekFile: (p) => shell.peekFile(p) }, shell, '/r/u.md'), '/r/u.md', text);
  await store.apply({ range: { file: '/r/u.md', start: 0, end: 5 }, replacement: 'Tea', label: 'edit' });
  const side = await sideOf(shell, '/r/u.md', store.snapshot());
  assert.equal(read(side.text), 'Tea\n');
  assert.deepEqual([...side.raw], [...utf16('Café\n')]);
  store.close();
  forgetEncoding('/r/u.md');
});
