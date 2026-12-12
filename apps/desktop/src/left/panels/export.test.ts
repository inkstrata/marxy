// Export reads and writes a file that is not UTF-8 as the file: closed ones decoded, an open one in its own encoding. Over the memory shell.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryShell } from '../../shell/memory.ts';
import { chooseEncoding, clearEncodingChoices, encodedIo, forgetEncoding, textForStore } from '../../document/encoding.ts';
import { openDocumentStore } from '../../document/store.ts';
import { joinedMarkdown } from '../../export/model.ts';
import { asWrittenBytes, textOfFile } from './export.ts';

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
const SJIS = Uint8Array.from([0x23, 0x20, 0x82, 0xa0, 0x0a]); // "# あ\n"
const LATIN1 = Uint8Array.from([0x43, 0x61, 0x66, 0xe9, 0x0a]); // "Café\n"

async function open(shell: ReturnType<typeof createMemoryShell>, path: string) {
  const text = await textForStore(shell, path, await shell.peekFile(path), null);
  return openDocumentStore(encodedIo({ writeFileAtomic: (p, b) => shell.writeFileAtomic(p, b), peekFile: (p) => shell.peekFile(p) }, shell, path), path, text);
}

test('One Markdown file of ticked, closed UTF-16 and Shift_JIS files has their text, not NULs or mojibake', async () => {
  const shell = createMemoryShell({ '/r/u.md': utf16('# Title\n'), '/r/s.md': SJIS });
  chooseEncoding('/r/s.md', 'shift_jis');
  const files = [];
  for (const path of ['/r/u.md', '/r/s.md']) files.push({ path, text: await textOfFile(shell, path, null) });
  const md = joinedMarkdown(files);
  assert.ok(md.includes('# Title\n') && md.includes('# あ\n'), md);
  assert.ok(!md.includes('\0') && !md.includes('\uFFFD'), md);
  clearEncodingChoices();
});

test('Export as written of an open UTF-16 file with an edit is the edited text in UTF-16 with its byte-order mark', async () => {
  const shell = createMemoryShell({ '/r/u.md': utf16('# Old\n') });
  const store = await open(shell, '/r/u.md');
  assert.deepEqual([...(await asWrittenBytes(shell, '/r/u.md', store.snapshot()))], [...utf16('# Old\n')], 'unedited: the file');
  await store.apply({ range: { file: '/r/u.md', start: 2, end: 5 }, replacement: 'New', label: 'edit' });
  const bytes = await asWrittenBytes(shell, '/r/u.md', store.snapshot());
  assert.deepEqual([...bytes], [...utf16('# New\n')]);
  store.close();
  forgetEncoding('/r/u.md');
});

test('Export as written of an open Latin-1 file is the file\'s bytes, and a text its encoding cannot hold is refused', async () => {
  const shell = createMemoryShell({ '/r/l.md': LATIN1 });
  chooseEncoding('/r/l.md', 'windows-1252');
  const store = await open(shell, '/r/l.md');
  assert.deepEqual([...(await asWrittenBytes(shell, '/r/l.md', store.snapshot()))], [...LATIN1]);
  await store.apply({ range: { file: '/r/l.md', start: 0, end: 3 }, replacement: 'あ', label: 'edit' });
  await assert.rejects(asWrittenBytes(shell, '/r/l.md', store.snapshot()), /./);
  store.close();
  forgetEncoding('/r/l.md');
  clearEncodingChoices();
});
