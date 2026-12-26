// What is held for a file read in another encoding follows its store: to a new name (a rename on disk, a Save As)
// and away when the store closes. Over the memory shell, whose decoder is the port of the Rust module.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryShell, type MemoryShell } from '../shell/memory.ts';
import { chooseEncoding, clearEncodingChoices, encodedIo, encodingChoiceOf, encodingChoicesNow, forgetEncoding, bytesOnDisk, heldEncoding, restoreEncodingChoices, textForStore, textOfClosedBytes, textOfHead, textOfPath } from './encoding.ts';
import { holdEntry } from './entries.ts';
import { openDocumentStore, type DocumentStore } from './store.ts';
import { restoreCopy } from '../versions/restore.ts';
import { documentCommands } from '../commands/document.ts';
import type { AppContext } from '../commands/registry.ts';

/** UTF-16LE with its byte-order mark. */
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
const NOTES = 'Field notes: Ærø at low water, Θάλασσα.\n';

async function opened(shell: MemoryShell, path: string): Promise<DocumentStore> {
  const text = await textForStore(shell, path, await shell.peekFile(path), null);
  const io = encodedIo(
    {
      writeFileAtomic: (p, b) => shell.writeFileAtomic(p, b),
      peekFile: (p) => shell.peekFile(p),
    },
    shell,
    path,
  );
  return openDocumentStore(io, path, text);
}

test('a UTF-16 file renamed on disk while open keeps its encoding at the new name, and saves there in it', async () => {
  const shell = createMemoryShell({ '/r/a.txt': utf16(NOTES) });
  const store = await opened(shell, '/r/a.txt');
  assert.equal(heldEncoding('/r/a.txt')?.found.label, 'utf-16le');
  await store.apply({ range: { file: '/r/a.txt', start: 0, end: 5 }, replacement: 'Shore', label: 'edit' });
  // The file is renamed by another program; the store follows it.
  shell.plant('/r/b.txt', await shell.peekFile('/r/a.txt'));
  await store.rename('/r/b.txt');
  assert.equal(heldEncoding('/r/b.txt')?.found.label, 'utf-16le', 'held at the new name');
  assert.equal(heldEncoding('/r/a.txt'), null, 'and not at the old one');
  const saved = await store.save();
  assert.equal(saved.result, 'saved', String(saved.error));
  assert.deepEqual([...(await shell.peekFile('/r/b.txt'))], [...utf16(`Shore${NOTES.slice(5)}`)]);
  store.close();
  forgetEncoding('/r/b.txt');
});

test('Save As writes the encoding and byte-order mark the file was read in, and the old name holds nothing', async () => {
  const shell = createMemoryShell({ '/r/a.txt': utf16(NOTES) });
  const store = await opened(shell, '/r/a.txt');
  const saved = await store.save({ to: '/r/copy.txt' });
  assert.equal(saved.result, 'saved', String(saved.error));
  assert.deepEqual([...(await shell.peekFile('/r/copy.txt'))], [...utf16(NOTES)]);
  assert.equal(heldEncoding('/r/copy.txt')?.found.label, 'utf-16le');
  assert.equal(heldEncoding('/r/a.txt'), null);
  // And on from there: a save in place at the new name is in the same encoding.
  await store.apply({ range: { file: '/r/copy.txt', start: 0, end: 5 }, replacement: 'Shore', label: 'edit' });
  assert.equal((await store.save()).result, 'saved');
  assert.deepEqual([...(await shell.peekFile('/r/copy.txt'))], [...utf16(`Shore${NOTES.slice(5)}`)]);
  store.close();
});

test('a document whose file’s name another takes is text of its own, and the encoding held there is the other’s', async () => {
  const shell = createMemoryShell({ '/r/a.txt': utf16(NOTES), '/r/b.txt': utf16('Bravo\n') });
  const mover = await opened(shell, '/r/a.txt');
  const store = await opened(shell, '/r/b.txt');
  shell.remove('/r/b.txt');
  shell.plant('/r/b.txt', await shell.peekFile('/r/a.txt'));
  shell.remove('/r/a.txt');
  await mover.rename('/r/b.txt');
  await store.rename('untitled');
  assert.equal(heldEncoding('untitled'), null, 'as new text is, it is UTF-8');
  assert.equal(heldEncoding('/r/b.txt')?.found.label, 'utf-16le');
  await mover.apply({ range: { file: '/r/b.txt', start: 0, end: 5 }, replacement: 'Shore', label: 'edit' });
  assert.equal((await mover.save()).result, 'saved');
  assert.deepEqual([...(await shell.peekFile('/r/b.txt'))], [...utf16(`Shore${NOTES.slice(5)}`)]);
  assert.equal((await store.save({ to: '/r/c.txt' })).result, 'saved');
  assert.equal(new TextDecoder().decode(await shell.peekFile('/r/c.txt')), 'Bravo\n');
  mover.close();
  store.close();
});

test('what is held for a file in another encoding goes when its store closes', async () => {
  const shell = createMemoryShell({ '/r/a.txt': utf16(NOTES) });
  const store = await opened(shell, '/r/a.txt');
  assert.ok(heldEncoding('/r/a.txt'));
  store.close();
  assert.equal(heldEncoding('/r/a.txt'), null);
});

test('a copy kept before a save holds the file\'s own bytes, and restoring it then saving gives the file back byte for byte', async () => {
  const path = '/r/v.txt';
  const original = utf16('héllo\r\n');
  const shell = createMemoryShell({ [path]: original });
  const kept: Uint8Array[] = [];
  const io = encodedIo(
    {
      writeFileAtomic: (p, b) => shell.writeFileAtomic(p, b),
      peekFile: (p) => shell.peekFile(p),
      beforeOverwrite: async (_p, b) => void kept.push(b.slice()),
    },
    shell,
    path,
  );
  const store = openDocumentStore(io, path, await textForStore(shell, path, original, null));
  await store.apply({ range: { file: path, start: 0, end: 1 }, replacement: 'H', label: 'edit' });
  assert.equal((await store.save()).result, 'saved');
  assert.deepEqual([...kept[0]!], [...original], 'the copy is the file as it was, not the page\'s text');
  assert.equal(await restoreCopy(store, kept[0]!, 0, shell), 'staged');
  assert.equal(new TextDecoder().decode(store.snapshot().buffer.bytes), 'héllo\r\n', 'staged as the text the store holds');
  const saved = await store.save();
  assert.equal(saved.result, 'saved', String(saved.error));
  assert.deepEqual([...(await shell.peekFile(path))], [...original]);
  // The copy is what the file holds now: there is nothing to restore, and nothing is staged.
  const version = store.snapshot().version;
  assert.equal(await restoreCopy(store, original, 0, shell), 'same');
  assert.equal(store.snapshot().version, version);
  store.close();
});

/** UTF-16BE with its byte-order mark. */
const utf16be = (text: string): Uint8Array => {
  const le = utf16(text);
  const out = new Uint8Array(le.length);
  for (let i = 0; i < le.length; i += 2) [out[i], out[i + 1]] = [le[i + 1]!, le[i]!];
  return out;
};
/** A Latin-1 text in windows-1252: one byte per character, no mark. */
const cp1252 = (text: string): Uint8Array => Uint8Array.from(text, (c) => c.charCodeAt(0));
const LATIN = 'Field notes: Ærø and Åland, ½ tide, 3° colder.\n';

for (const [name, bytesOf, text] of [
  ['UTF-16LE', utf16, NOTES],
  ['UTF-16BE', utf16be, NOTES],
  ['windows-1252', cp1252, LATIN],
] as const) {
  test(`Keep mine as a copy writes the copy of a ${name} file in its own encoding, not as UTF-8`, async () => {
    const path = '/r/m.txt';
    const shell = createMemoryShell({ [path]: bytesOf(text) });
    const io = encodedIo(
      {
        writeFileAtomic: (p, b) => shell.writeFileAtomic(p, b),
        writeFileNew: (p, b) => shell.writeFileNew(p, b),
        peekFile: (p) => shell.peekFile(p),
      },
      shell,
      path,
    );
    const store = openDocumentStore(io, path, await textForStore(shell, path, bytesOf(text), null));
    assert.ok(heldEncoding(path), 'read through the decoder');
    await store.apply({ range: { file: path, start: 0, end: 5 }, replacement: 'Shore', label: 'edit' });
    const theirs = `Other${text.slice(5)}`;
    shell.plant(path, bytesOf(theirs));
    assert.equal(await store.reload(new TextEncoder().encode(theirs)), 'kept');
    const out = await store.resolveConflict('mine');
    assert.deepEqual(out, { result: 'resolved', copy: '/r/m (mine).txt' });
    assert.deepEqual([...(await shell.peekFile('/r/m (mine).txt'))], [...bytesOf(`Shore${text.slice(5)}`)], 'the copy is the edits in the file\'s encoding');
    assert.deepEqual([...(await shell.peekFile(path))], [...bytesOf(theirs)], 'the file is as the other program left it');
    store.close();
  });
}

test('Keep mine as a copy of a file whose encoding cannot hold the edits is refused, writes nothing, and leaves the choice pending', async () => {
  const path = '/r/odd.txt';
  // A trailing byte UTF-16 cannot read: the text would not come back to these bytes, so it cannot be written in it.
  const raw = Uint8Array.from([...utf16(NOTES), 0x41]);
  const shell = createMemoryShell({ [path]: raw });
  const io = encodedIo(
    {
      writeFileAtomic: (p, b) => shell.writeFileAtomic(p, b),
      writeFileNew: (p, b) => shell.writeFileNew(p, b),
      peekFile: (p) => shell.peekFile(p),
    },
    shell,
    path,
  );
  const store = openDocumentStore(io, path, await textForStore(shell, path, raw, null));
  assert.equal(heldEncoding(path)?.found.writable, false);
  await store.apply({ range: { file: path, start: 0, end: 5 }, replacement: 'Shore', label: 'edit' });
  shell.plant(path, utf16(`Other${NOTES.slice(5)}`));
  assert.equal(await store.reload(new TextEncoder().encode(`Other${NOTES.slice(5)}`)), 'kept');
  const out = await store.resolveConflict('mine');
  assert.equal(out.result, 'failed');
  assert.equal(shell.hasFile('/r/odd (mine).txt'), false, 'no copy in another encoding');
  assert.ok(store.conflict(), 'the choice is still pending');
  store.close();
});

// The save waits in the copy kept before it, and then at the shell's write (where the file is checked).
for (const where of ['beforeOverwrite', 'writeFileAtomic'] as const) {
  test(`closing a UTF-16 file while its save waits in ${where} still writes UTF-16, not UTF-8`, async () => {
    const path = `/r/closing-${where}.txt`;
    const shell = createMemoryShell({ [path]: utf16(NOTES) });
    let reached: () => void = () => {};
    const waiting = new Promise<void>((r) => (reached = r));
    let go: () => void = () => {};
    const held = new Promise<void>((r) => (go = r));
    const wait = async (): Promise<void> => {
      reached();
      await held;
    };
    const io = encodedIo(
      {
        writeFileAtomic: async (p, b, expected) => {
          if (where === 'writeFileAtomic') await wait();
          return shell.writeFileAtomic(p, b, expected);
        },
        peekFile: (p) => shell.peekFile(p),
        beforeOverwrite: async () => {
          if (where === 'beforeOverwrite') await wait();
        },
      },
      shell,
      path,
    );
    const store = openDocumentStore(io, path, await textForStore(shell, path, utf16(NOTES), null));
    await store.apply({ range: { file: path, start: 0, end: 5 }, replacement: 'Shore', label: 'edit' });
    const saving = store.save();
    await waiting;
    store.close();
    go();
    const saved = await saving;
    assert.equal(saved.result, 'saved', String(saved.error));
    assert.deepEqual([...(await shell.peekFile(path))], [...utf16(`Shore${NOTES.slice(5)}`)]);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(heldEncoding(path), null, 'and what was held for it goes once the save is done');
  });
}

test('a Windows file\'s encoding and its "Read as" choice are the same under every spelling of its path', async () => {
  const path = 'C:\\Notes\\Tide.txt';
  const other = 'c:/notes/./TIDE.txt';
  chooseEncoding(path, 'windows-1252');
  assert.equal(encodingChoiceOf(other), 'windows-1252', 'the choice holds under another spelling');
  assert.deepEqual(encodingChoicesNow(), { 'C:/Notes/Tide.txt': 'windows-1252' }, 'and readings.json keeps the spelling it was made under');
  chooseEncoding(other, null);
  assert.equal(encodingChoiceOf(path), null, 'cleared under the other spelling, it is cleared');
  // A choice the reader made this session, under any spelling, wins over the one read back from readings.json.
  chooseEncoding(other, 'utf-16le');
  restoreEncodingChoices({ 'C:/Notes/Tide.txt': 'windows-1252' }, new Set([other]));
  assert.equal(encodingChoiceOf(path), 'utf-16le');
  clearEncodingChoices();
  const shell = createMemoryShell({});
  await textForStore(shell, path, utf16(NOTES), null);
  assert.equal(heldEncoding(other)?.found.label, 'utf-16le', 'what was read is held for every spelling');
  forgetEncoding(other);
  assert.equal(heldEncoding(path), null);
});

// The two ways a copy cannot be in the file's encoding: a character it has no bytes for, and bytes it does not read back.
for (const [what, path, raw, edit] of [
  ['a character windows-1252 has no bytes for', '/r/latin-mine.txt', cp1252(LATIN), '✓ Shore'],
  ['a file whose bytes UTF-16 does not read back', '/r/odd-mine.txt', Uint8Array.from([...utf16(NOTES), 0x41]), 'Shore'],
] as const) {
  test(`Keep my version as a copy, refused for ${what}, says to copy the text out of Source rather than to try again`, async () => {
    const shell = createMemoryShell({ [path]: raw });
    const io = encodedIo(
      {
        writeFileAtomic: (p, b) => shell.writeFileAtomic(p, b),
        writeFileNew: (p, b) => shell.writeFileNew(p, b),
        peekFile: (p) => shell.peekFile(p),
      },
      shell,
      path,
    );
    const store = openDocumentStore(io, path, await textForStore(shell, path, raw, null));
    await store.apply({ range: { file: path, start: 0, end: 5 }, replacement: edit, label: 'edit' });
    shell.plant(path, cp1252(`Other${LATIN.slice(5)}`));
    assert.equal(await store.reload(new TextEncoder().encode(`Other${LATIN.slice(5)}`)), 'kept');
    const notices: { text: string; kind: string | undefined }[] = [];
    const ctx = { document: store, showNotice: (text: string, opts?: { kind?: string }) => void notices.push({ text, kind: opts?.kind }) } as unknown as AppContext;
    const keepMine = documentCommands().find((c) => c.id === 'document.keep-mine-as-copy')!;
    await keepMine.run(ctx);
    assert.equal(notices.length, 1, JSON.stringify(notices));
    assert.equal(notices[0]!.kind, 'error');
    assert.match(notices[0]!.text, /Could not save a copy in .+, the file's encoding/);
    assert.match(notices[0]!.text, /Open Source \(Mod\+E\) and copy your text out to keep it/);
    assert.doesNotMatch(notices[0]!.text, /Try again/);
    assert.ok(store.conflict(), 'the choice is still pending');
    store.close();
  });
}

test('a UTF-16 file changed underneath: the save is checked against the bytes read, not the page text, and leaves the file as the other program wrote it', async () => {
  const path = '/r/guarded.txt';
  const shell = createMemoryShell({ [path]: utf16(NOTES) });
  const text = await textForStore(shell, path, await shell.peekFile(path), null);
  const expectations: (Uint8Array | undefined)[] = [];
  const io = encodedIo(
    {
      writeFileAtomic: (p, b, expected) => {
        expectations.push(expected);
        return shell.writeFileAtomic(p, b, expected);
      },
      peekFile: (p) => shell.peekFile(p),
    },
    shell,
    path,
  );
  const store = openDocumentStore(io, path, text);
  await store.apply({ range: { file: path, start: 0, end: 5 }, replacement: 'Shore', label: 'edit' });
  const theirs = utf16(`Moved${NOTES.slice(5)}`);
  shell.plant(path, theirs);
  const refused = await store.save();
  assert.equal(refused.result, 'failed');
  assert.equal((refused.error as { code?: string }).code, 'changed');
  assert.deepEqual([...expectations[0]!], [...utf16(NOTES)], 'the file\'s bytes as read, in UTF-16');
  assert.deepEqual([...(await shell.peekFile(path))], [...theirs]);
  // Unchanged underneath, the same save goes through, in the file's encoding.
  shell.plant(path, utf16(NOTES));
  assert.equal((await store.save()).result, 'saved');
  assert.deepEqual([...(await shell.peekFile(path))], [...utf16(`Shore${NOTES.slice(5)}`)]);
  store.close();
});

test('a baseline that is not the text held for the file: the file is read and decoded, and stands only if it reads as that text', async () => {
  const path = '/r/unheld.txt';
  const shell = createMemoryShell({ [path]: utf16(NOTES) });
  // What is held is the file's text; the store's baseline is other text, so the file's bytes for it are not known.
  await textForStore(shell, path, await shell.peekFile(path), null);
  const baseline = new TextEncoder().encode(`Other${NOTES.slice(5)}`);
  const expectations: (Uint8Array | undefined)[] = [];
  const io = encodedIo(
    {
      writeFileAtomic: (p, b, expected) => {
        expectations.push(expected);
        return shell.writeFileAtomic(p, b, expected);
      },
      peekFile: (p) => shell.peekFile(p),
    },
    shell,
    path,
  );
  const store = openDocumentStore(io, path, baseline);
  await store.apply({ range: { file: path, start: 0, end: 5 }, replacement: 'Shore', label: 'edit' });
  const refused = await store.save();
  assert.equal(refused.result, 'failed', 'the file does not read as the baseline');
  assert.equal((refused.error as { code?: string }).code, 'changed');
  assert.deepEqual(expectations, [], 'refused before the shell was asked');
  assert.deepEqual([...(await shell.peekFile(path))], [...utf16(NOTES)]);
  // The file now reads as the baseline: its bytes are what the shell checks.
  shell.plant(path, utf16(`Other${NOTES.slice(5)}`));
  assert.equal((await store.save()).result, 'saved');
  assert.deepEqual([...expectations[0]!], [...utf16(`Other${NOTES.slice(5)}`)]);
  store.close();
});

/** Latin-1: "Café ñ" with one byte for each accented letter. */
const LATIN1 = Uint8Array.from([0x43, 0x61, 0x66, 0xe9, 0x20, 0xf1, 0x0a]);

test('a closed file that is not UTF-8 is read as text as the shell detects it, as the reader reads the open one', async () => {
  const shell = createMemoryShell({ '/r/l.md': LATIN1, '/r/u.md': utf16('# Title\n'), '/r/p.md': new TextEncoder().encode('# Plain\n') });
  chooseEncoding('/r/l.md', 'windows-1252');
  const latin = new TextDecoder().decode(await textOfPath(shell, '/r/l.md', null));
  assert.ok(!latin.includes('\uFFFD'), latin);
  assert.equal(latin, 'Café ñ\n', 'a file the reader read as Windows-1252');
  clearEncodingChoices();
  assert.equal(new TextDecoder().decode(await textOfPath(shell, '/r/u.md', null)), '# Title\n', 'UTF-16, found by its byte-order mark');
  const plain = await shell.peekFile('/r/p.md');
  assert.equal(await textOfClosedBytes(shell, '/r/p.md', plain), plain, 'UTF-8 comes back as it is');
  assert.equal(heldEncoding('/r/l.md'), null, 'reading it holds nothing');
});

test('an open file is its store text; its bytes on disk are the file as last read, whatever its encoding, even after an edit', async () => {
  const shell = createMemoryShell({ '/r/l.txt': LATIN1 });
  chooseEncoding('/r/l.txt', 'windows-1252');
  const store = await opened(shell, '/r/l.txt');
  assert.equal(heldEncoding('/r/l.txt')?.found.label, 'windows-1252', 'the open holds the encoding the reader chose');
  await store.apply({ range: { file: '/r/l.txt', start: 0, end: 3 }, replacement: 'Tea', label: 'edit' });
  const snap = store.snapshot();
  const text = new TextDecoder().decode(await textOfPath(shell, '/r/l.txt', snap.buffer.bytes));
  assert.equal(text, new TextDecoder().decode(snap.buffer.bytes), 'an open file is its store text');
  assert.ok(text.startsWith('Teaé ñ'), 'edited, and read as the reader chose');
  const fallback = new TextEncoder().encode('not the file');
  assert.deepEqual([...bytesOnDisk('/r/l.txt', fallback)], [...LATIN1], 'the file\'s bytes as last read, not the text or the fallback');
  assert.deepEqual([...bytesOnDisk('/r/none.txt', LATIN1)], [...LATIN1], 'a UTF-8 file: what was given');
  store.close();
  forgetEncoding('/r/l.txt');
  clearEncodingChoices();
});

test('textOfHead decodes a head that is not UTF-8 without the shell, and leaves UTF-8 and binary alone', () => {
  clearEncodingChoices();
  const text = (b: Uint8Array): string => new TextDecoder().decode(b);
  assert.equal(text(textOfHead('/r/a.md', utf16('# Title\nbody'), false)), '# Title\nbody');
  const utf8 = new TextEncoder().encode('# plain é');
  assert.equal(textOfHead('/r/b.md', utf8, true), utf8);
  const binary = new Uint8Array([0x89, 0x50, 0x00, 0x01, 0x02]);
  assert.equal(textOfHead('/r/c.bin', binary, false), binary);
});

test('textOfHead reads a Shift_JIS head cut inside a character as Japanese', () => {
  clearEncodingChoices();
  const line = [0x82, 0xa0, 0x82, 0xa2, 0x82, 0xa4, 0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea, 0x0a];
  const bytes = new Uint8Array(1 + line.length * 40);
  bytes[0] = 0x78;
  for (let i = 0; i < 40; i++) bytes.set(line, 1 + i * line.length);
  // Cut so the head ends after a lead byte.
  const cut = bytes.subarray(0, 1 + line.length * 39 + 1);
  const text = new TextDecoder().decode(textOfHead('/r/j.txt', cut, true));
  assert.ok(text.includes('\u3042\u3044\u3046\u65e5\u672c\u8a9e'), text.slice(0, 20));
});

test('an attachment is read in the charset its part names only where its bytes do not say what it is', async () => {
  const shell = createMemoryShell({});
  const reads = async (raw: Uint8Array, textIn: string): Promise<string> => {
    const { path } = holdEntry({ archive: '/r/w.eml', name: 'a.txt', index: 0, bytes: raw, mtimeMs: null, of: 'message', textIn });
    const got = new TextDecoder().decode(await textForStore(shell, path, raw, null));
    const how = heldEncoding(path)?.found.how ?? null;
    forgetEncoding(path);
    return how === 'said' ? `said: ${got}` : got;
  };
  const utf8 = (s: string): Uint8Array => new TextEncoder().encode(s);
  const letters = 'café — naïve';
  for (const wrong of ['iso-8859-1', 'windows-1252', 'koi8-r', 'gb2312', 'shift_jis', 'utf-16le', 'utf-16be']) assert.equal(await reads(utf8(letters), wrong), letters, wrong);
  // Of an even length, so every pair of its bytes would be a character.
  for (const wide of ['utf-16le', 'utf-16be']) assert.equal(await reads(utf8('plain ascii text\r\n'), wide), 'plain ascii text\r\n', wide);
  // Where the bytes are not UTF-8, the part's own word is the best there is.
  assert.equal(await reads(Uint8Array.from([0xf0, 0xd2, 0xc9, 0xcc, 0xc9, 0xd7]), 'koi8-r'), 'said: Прилив');
  assert.equal(await reads(Uint8Array.from([0xb3, 0xb1, 0xcf, 0xab, 0xb1, 0xed]), 'gb2312'), 'said: 潮汐表');
  assert.equal(await reads(utf8('\x1b$B$"\x1b(B'), 'iso-2022-jp'), 'said: あ', 'written all in ASCII');
  assert.equal(await reads(utf16('Tide').subarray(2), 'utf-16le'), 'said: Tide');
  assert.equal(await reads(Uint8Array.from([0x6e, 0x6f, 0x1f, 0x04]), 'utf-16le'), 'said: \u6f6eП', 'no byte above ASCII, and no text in it');
});
