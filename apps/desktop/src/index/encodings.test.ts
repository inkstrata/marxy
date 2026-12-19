// The Line's index reads a Markdown file as the reader opens it: title and headings of a file that is not UTF-8, and
// places that are places in the text the open file holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { walkRoot } from './walk.ts';
import { createMemoryShell } from '../shell/memory.ts';
import { textOfPath } from '../document/encoding.ts';
import { sectionPreview } from '../render/palette-preview.ts';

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
const latin1 = (text: string): Uint8Array => Uint8Array.from(text, (c) => c.charCodeAt(0));
// Shift_JIS for 日本語 (nihongo) and あ.
const SJIS_TITLE = [0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea];
const sjis = (...parts: (string | number[])[]): Uint8Array =>
  Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));

const BODY1 = '\n\nfirst words of the section.\n\n';
const BODY2 = '\n\nsecond.\n';

async function indexOf(files: Record<string, Uint8Array>) {
  const shell = createMemoryShell({ '/r/.git/HEAD': new TextEncoder().encode('ref\n'), ...files }, { scoped: true });
  await shell.markOpened('/r', 'root');
  const walk = await walkRoot(shell, '/r');
  return { shell, entries: new Map(walk.entries.map((e) => [e.path, e])) };
}

test('the index gives a UTF-16 file its title and headings, at places in the text the file opens as', async () => {
  const text = `# Café notes${BODY1}## Second part${BODY2}`;
  const { shell, entries } = await indexOf({ '/r/u16.md': utf16(text) });
  const e = entries.get('/r/u16.md')!;
  assert.equal(e.title, 'Café notes');
  assert.deepEqual(e.headings.map((h) => h.text), ['Café notes', 'Second part']);
  const open = await textOfPath(shell, '/r/u16.md', null);
  for (const h of e.headings) assert.equal(new TextDecoder().decode(open.subarray(h.byteOffset, h.byteOffset + h.level)), '#'.repeat(h.level), `${h.text} lands on its #`);
  // The Line's section preview of the second heading reads the text, not the raw UTF-16 head.
  const p = sectionPreview(e, 1, new Uint8Array(await shell.readHead('/r/u16.md', 1 << 20)));
  assert.equal(p.body?.text, `## Second part${BODY2}`);
});

test('the index gives a Latin-1 file its accented title, not mojibake', async () => {
  const { entries } = await indexOf({ '/r/l1.md': latin1(`# Caf\u00e9 \u00fcber\n\ntext\n\n## Se\u00f1or \u00e9\u00e8\u00e0\u00fc\n`) });
  const e = entries.get('/r/l1.md')!;
  assert.equal(e.title, 'Caf\u00e9 \u00fcber');
  assert.deepEqual(e.headings.map((h) => h.text), ['Caf\u00e9 \u00fcber', 'Se\u00f1or \u00e9\u00e8\u00e0\u00fc']);
});

test('the index gives a Shift_JIS file its Japanese headings at places in the text the file opens as', async () => {
  const bytes = sjis('# ', SJIS_TITLE, '\n\n', 'body body\n\n', '## ', SJIS_TITLE, '\n');
  const { shell, entries } = await indexOf({ '/r/j.md': bytes });
  const e = entries.get('/r/j.md')!;
  assert.deepEqual(e.headings.map((h) => h.text), ['日本語', '日本語']);
  const open = await textOfPath(shell, '/r/j.md', null);
  const second = e.headings[1]!;
  assert.equal(new TextDecoder().decode(open.subarray(second.byteOffset, second.byteOffset + 3)), '## ');
  assert.ok(second.byteOffset > bytes.indexOf(0x0a, 12), 'the text is longer than the file: the place is the text\'s, not the raw bytes\'');
});
