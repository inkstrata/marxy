// A link peek reads up to the lines it shows, not the whole target.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryShell } from '../shell/memory.ts';
import { PEEK_MAX_BYTES, textThroughLine } from './peek-read.ts';

const enc = new TextEncoder();

test('a peek near the top of a 50 MB file reads its head only, and readFile never', async () => {
  const line = 'x'.repeat(99) + '\n';
  const shell = createMemoryShell({ '/r/big.log': enc.encode(line.repeat(500_000)) });
  const text = await textThroughLine(shell, '/r/big.log', 8);
  assert.ok(text !== null && text.split('\n').length > 8);
  assert.equal(shell.calls.filter((c) => c.method === 'readFile').length, 0);
});

test('a line deeper than the head is read through windows; every line ending counts once', async () => {
  for (const eol of ['\n', '\r\n', '\r']) {
    const lines = Array.from({ length: 40_000 }, (_, i) => `line ${i + 1} ${'.'.repeat(20)}`);
    const shell = createMemoryShell({ '/r/a.txt': enc.encode(lines.join(eol)) });
    const text = await textThroughLine(shell, '/r/a.txt', 30_005);
    const got = text!.split(/\r\n|\n|\r/);
    assert.ok(got.length > 30_005, `${JSON.stringify(eol)}: ${got.length} lines read`);
    assert.equal(got[30_004], lines[30_004]);
  }
});

test('a short file is read whole, and a line past the bound is no peek', async () => {
  const shell = createMemoryShell({ '/r/s.md': enc.encode('one\ntwo') });
  assert.equal(await textThroughLine(shell, '/r/s.md', 50), 'one\ntwo');
  const flat = createMemoryShell({ '/r/flat.bin': new Uint8Array(PEEK_MAX_BYTES + 10).fill(65) });
  assert.equal(await textThroughLine(flat, '/r/flat.bin', 3), null);
});

test('a peek of a UTF-16 or Latin-1 file shows its text, not NULs or mojibake', async () => {
  const utf16 = new Uint8Array(Buffer.from('\ufeffalpha\nbeta\ngamma', 'utf16le'));
  const french = 'Le caf\u00e9 de la gar\u00e7on est ouvert \u00e0 l ete pr\u00e8s de l h\u00f4tel.\nok';
  const shell = createMemoryShell({ '/r/w.txt': utf16, '/r/l.txt': new Uint8Array(Buffer.from(french, 'latin1')) });
  assert.equal(await textThroughLine(shell, '/r/w.txt', 3), 'alpha\nbeta\ngamma');
  assert.equal(await textThroughLine(shell, '/r/l.txt', 3), french);
});

test('a Shift_JIS peek whose read ends inside a character is still Japanese, not Western mojibake', async () => {
  // The bytes of one Shift_JIS line, repeated; one extra leading byte moves the 256 KB cut off a character boundary.
  const line = new Uint8Array([0x82, 0xa0, 0x82, 0xa2, 0x82, 0xa4, 0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea, 0x0a]);
  for (const lead of [0, 1]) {
    const bytes = new Uint8Array(lead + line.length * 25_000);
    if (lead) bytes[0] = 0x78;
    for (let i = 0; i < 25_000; i++) bytes.set(line, lead + i * line.length);
    const shell = createMemoryShell({ '/r/j.txt': bytes });
    const text = await textThroughLine(shell, '/r/j.txt', 3);
    assert.ok(text !== null && text.includes('\u3042\u3044\u3046\u65e5\u672c\u8a9e'), `lead ${lead}: ${text?.slice(0, 30)}`);
  }
});

test('a Latin-1 file that is ASCII for its first 64 KB still shows its accents', async () => {
  const ascii = 'plain english line\n'.repeat(5_000);
  const french = 'caf\u00e9 gar\u00e7on h\u00f4tel\n'.repeat(2);
  const shell = createMemoryShell({ '/r/l.txt': new Uint8Array(Buffer.from(ascii + french, 'latin1')) });
  const text = await textThroughLine(shell, '/r/l.txt', 5_003);
  assert.ok(text !== null && text.split('\n')[5_000] === 'caf\u00e9 gar\u00e7on h\u00f4tel', text?.split('\n')[5_000]);
});

test('past the decode bound a file that is not UTF-8 is too far for a peek, never another line under the number', async () => {
  const lines = Array.from({ length: 600_000 }, (_, i) => `L${i + 1}`);
  const big = new Uint8Array(Buffer.from('\ufeff' + lines.join('\n'), 'utf16le'));
  assert.ok(big.length > 4 * 1024 * 1024);
  const shell = createMemoryShell({ '/r/big16.txt': big });
  assert.equal(await textThroughLine(shell, '/r/big16.txt', 500_000), null);
  const near = await textThroughLine(shell, '/r/big16.txt', 40);
  assert.ok(near !== null && near.split('\n')[39] === 'L40');
});
