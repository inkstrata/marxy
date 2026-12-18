import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryShell } from '../shell/memory.ts';
import { encodedIo, forgetEncoding, textForStore } from '../document/encoding.ts';
import { openDocumentStore } from '../document/store.ts';
import { versionText, commitWhen, historyNote, historyReadWords, SHALLOW_NOTE, shortId, type HistoryCommit } from './history.ts';

const commit: HistoryCommit = { sha: 'a'.repeat(40), time: 1_700_000_000, author: 'Ann', subject: 'first' };

test('every listing that is not a list says why in a sentence, and a list says nothing', () => {
  assert.equal(historyNote({ kind: 'commits', commits: [commit], more: false }), null);
  for (const l of [
    { kind: 'none' },
    { kind: 'not-repository' },
    { kind: 'no-git' },
    { kind: 'refused', why: 'unc', detail: '' },
    { kind: 'refused', why: 'gitfile', detail: '' },
    { kind: 'refused', why: 'ownership', detail: '' },
    { kind: 'refused', why: 'includes', detail: '' },
    { kind: 'refused', why: 'grafts', detail: '' },
    { kind: 'refused', why: 'unreadable', detail: 'fatal: bad object' },
    { kind: 'error', message: 'boom' },
  ] as const) assert.match(historyNote(l) ?? '', /\w{4}/, l.kind);
  assert.match(historyNote({ kind: 'refused', why: 'unreadable', detail: 'fatal: bad object' })!, /fatal: bad object/);
});

test('a dropped log read says nothing, a grafts refusal and a shallow foot say why', () => {
  assert.equal(historyNote({ kind: 'superseded' }), null);
  assert.match(historyNote({ kind: 'refused', why: 'grafts', detail: '' })!, /grafts/);
  assert.match(historyReadWords('refused', 'grafts', 'x'), /grafts/);
  assert.match(SHALLOW_NOTE, /shallow/);
});

test('a version a partial clone left behind says it is not on this computer, and never that it was fetched', () => {
  const said = historyReadWords('unsupported', 'not-here', 'Today, 10:00');
  assert.match(said, /not on this computer/);
  assert.match(said, /never fetches/);
  assert.match(historyReadWords('refused', 'too-large:99000000', 'x'), /95\.4 MB|MB/);
  assert.match(historyReadWords('not-found', 'whatever', 'x'), /does not hold/);
});

test('a commit is dated by author time in seconds, and named by eight characters', () => {
  assert.equal(shortId(commit.sha), 'aaaaaaaa');
  assert.equal(commitWhen(commit, 1_700_000_000_000).startsWith('Today, '), true);
});

test('the memory shell answers History as the harness set it and refuses what it was not given', async () => {
  const shell = createMemoryShell({ '/a.md': new Uint8Array() }, {
    history: {
      '/a.md': {
        log: { kind: 'commits', commits: [commit], more: false },
        versions: { [commit.sha]: new TextEncoder().encode('old\n'), ['b'.repeat(40)]: 'not-here' },
      },
    },
  });
  assert.equal((await shell.historyLog('/a.md')).kind, 'commits');
  assert.equal((await shell.historyLog('/b.md')).kind, 'not-repository');
  assert.equal(new TextDecoder().decode(await shell.historyRead('/a.md', commit.sha)), 'old\n');
  await assert.rejects(shell.historyRead('/a.md', 'b'.repeat(40)), (e: { code?: string; message: string }) => e.code === 'unsupported' && e.message === 'not-here');
  await assert.rejects(shell.historyRead('/a.md', 'c'.repeat(40)), (e: { code?: string }) => e.code === 'not-found');
});

test('an old version in another encoding than the open file reads as its own, not as the file is held now', async () => {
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
  const path = '/r/now16.txt';
  const shell = createMemoryShell({ [path]: utf16('now in UTF-16\n') });
  const text = await textForStore(shell, path, await shell.peekFile(path), null);
  const store = await openDocumentStore(encodedIo({ writeFileAtomic: (p, b) => shell.writeFileAtomic(p, b), peekFile: (p) => shell.peekFile(p) }, shell, path), path, text);
  try {
    // an earlier commit held UTF-8
    const old = new TextEncoder().encode('hello old version\n');
    assert.equal(new TextDecoder().decode(await versionText(shell, path, old)), 'hello old version\n');
    // and one held UTF-16, which reads as text too
    assert.equal(new TextDecoder().decode(await versionText(shell, path, utf16('older, in UTF-16\n'))), 'older, in UTF-16\n');
  } finally {
    store.close();
    forgetEncoding(path);
  }
});
