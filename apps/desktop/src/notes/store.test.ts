import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { AppHandle } from '../app-types.ts';
import { installChangesWatch } from '../changes/state.ts';
import { createMoved } from '../files/moved.ts';
import type { Note } from './anchor.ts';

const FILE = '/data/notes.json';
const note = (l0: number, key: string, text = 'n'): Note => ({ l0, l1: l0 + 1, key, text });
const enc = new TextEncoder();
const dec = new TextDecoder();

type Change = { kind: string; renamedFrom?: string; from?: string };

/** A fake document in a pane: its text can be changed and its path moved, as a store's transitions do. */
function fakeDoc(path: string, text: string) {
  const subs = new Set<(snap: unknown, change: Change) => void>();
  let snap = { path, buffer: { text, bytes: enc.encode(text) }, dirty: false, disk: null };
  const store = {
    snapshot: () => snap,
    subscribe(cb: (snap: unknown, change: Change) => void) {
      subs.add(cb);
      return () => subs.delete(cb);
    },
  };
  const set = (next: Partial<{ path: string; text: string }>, change: Change): void => {
    const t = next.text ?? snap.buffer.text;
    snap = { ...snap, path: next.path ?? snap.path, buffer: { text: t, bytes: enc.encode(t) } };
    for (const cb of [...subs]) cb(snap, change);
  };
  return { store, set };
}

/** A fresh notes store (its module state is its own) over a fake shell. */
async function setup(opts: { read: () => Promise<Uint8Array>; configPaths?: () => Promise<{ data: string }>; docs?: ReturnType<typeof fakeDoc>[] }) {
  const mod = (await import(`./store.ts?${Math.random()}`)) as typeof import('./store.ts');
  const writes: string[] = [];
  const shell = {
    readFile: async (p: string) => {
      assert.equal(p, FILE);
      return opts.read();
    },
    writeFileAtomic: async (_p: string, bytes: Uint8Array) => {
      writes.push(dec.decode(bytes));
    },
    can: { ownFolder: true },
    configPaths: opts.configPaths ?? (async () => ({ data: '/data' })),
  };
  const panes = (opts.docs ?? []).map((d) => ({ path: () => d.store.snapshot().path, content: { store: () => d.store } }));
  const moved = createMoved();
  const handle = { shell, panes: () => ({ panes, moved, onChange: () => () => {}, onAnyDocumentChange: () => () => {} }) } as unknown as AppHandle;
  const offWatch = installChangesWatch(handle);
  const offNotes = mod.installNotesStore(handle);
  await mod.notesLoaded();
  return { mod, moved, writes, shell, off: () => (offNotes(), offWatch()) };
}

const ioError = (): Promise<never> => Promise.reject(Object.assign(new Error('denied'), { code: 'io' }));
const missing = (): Promise<never> => Promise.reject(Object.assign(new Error('not found'), { code: 'not-found' }));
const fileOf = (files: Record<string, Note[]>): Uint8Array => enc.encode(JSON.stringify({ version: 1, files }));

test('notes.json that could not be read is never written over; a later read that works merges and then writes', async () => {
  let read: () => Promise<Uint8Array> = ioError;
  const { mod, writes, off } = await setup({ read: () => read() });
  mod.setNotes('/r/a.md', [note(0, 'a')]);
  await mod.flushNotes();
  assert.deepEqual(writes, [], 'a read that failed is not an empty file');
  read = async () => fileOf({ '/r/b.md': [note(2, 'b', 'kept')] });
  await mod.flushNotes();
  assert.equal(writes.length, 1);
  assert.deepEqual(Object.keys(JSON.parse(writes[0]!).files), ['/r/a.md', '/r/b.md'], "the file's notes are kept beside the new one");
  off();
});

test('notes.json with no data folder answer yet is not written; a missing one is written', async () => {
  let paths: () => Promise<{ data: string }> = () => Promise.reject(new Error('no paths'));
  const failed = await setup({ read: missing, configPaths: () => paths() });
  failed.mod.setNotes('/r/a.md', [note(0, 'a')]);
  await failed.mod.flushNotes();
  assert.deepEqual(failed.writes, []);
  paths = async () => ({ data: '/data' });
  await failed.mod.flushNotes();
  assert.equal(failed.writes.length, 1, 'once the folder is known and the file is missing, it is written');
  failed.off();
});

test("a scratch's notes stay in memory, and a Save As takes them to the new path", async () => {
  const doc = fakeDoc('untitled', 'one\ntwo\n');
  const { mod, writes, off } = await setup({ read: missing, docs: [doc] });
  mod.setNotes('untitled', [note(1, 'two')]);
  await mod.flushNotes();
  assert.deepEqual(JSON.parse(writes.at(-1)!).files, {}, 'nothing of the scratch is written');
  doc.set({ path: '/r/saved.md' }, { kind: 'save', renamedFrom: 'untitled' });
  assert.deepEqual(mod.notesFor('untitled'), []);
  assert.deepEqual(mod.notesFor('/r/saved.md'), [note(1, 'two')]);
  await mod.flushNotes();
  assert.deepEqual(Object.keys(JSON.parse(writes.at(-1)!).files), ['/r/saved.md']);
  off();
});

test('a note follows edits to its file, and an edit that moves nothing writes nothing', async () => {
  const doc = fakeDoc('/r/a.md', 'a\nb\nc\n');
  const { mod, writes, off } = await setup({ read: async () => fileOf({ '/r/a.md': [note(1, 'b')] }), docs: [doc] });
  await mod.flushNotes();
  const before = writes.length;
  doc.set({ text: 'a!\nb\nc\n' }, { kind: 'apply' });
  await mod.flushNotes();
  assert.equal(writes.length, before + 1, 'flush writes once');
  const list = mod.notesFor('/r/a.md');
  doc.set({ text: 'a!!\nb\nc\n' }, { kind: 'apply' });
  assert.equal(mod.notesFor('/r/a.md'), list, 'an edit above that adds no line: the same notes');
  doc.set({ text: 'a!!\nb, edited\nc\n' }, { kind: 'apply' });
  assert.deepEqual(mod.notesFor('/r/a.md'), [note(1, 'b, edited')], 'the noted line edited: key refreshed');
  doc.set({ text: 'new\na!!\nb, edited\nc\n' }, { kind: 'apply' });
  assert.deepEqual(mod.notesFor('/r/a.md'), [note(2, 'b, edited')], 'a line added above: moved down');
  off();
});

test('notes kept under a backslash path by an earlier build read under the slashed path, merged, each note once', async () => {
  const mod = (await import(`./store.ts?${Math.random()}`)) as typeof import('./store.ts');
  const read = mod.parseNotesFile(
    JSON.stringify({ version: 1, files: { 'C:\\n\\a.md': [note(1, 'k1'), note(3, 'k2')], 'C:/n/a.md': [note(3, 'k2'), note(5, 'k3')] } }),
  );
  assert.deepEqual([...read.keys()], ['C:/n/a.md']);
  assert.deepEqual(read.get('C:/n/a.md')!.map((n) => n.key), ['k1', 'k2', 'k3']);
});

test('a notes.json that is not notes is kept as .bad-<ms>, and notes written after it are saved', async () => {
  const mod = (await import(`./store.ts?${Math.random()}`)) as typeof import('./store.ts');
  const files = new Map<string, string>([[FILE, '{{ not json']]);
  const shell = {
    readFile: async (p: string) => {
      const f = files.get(p);
      if (f === undefined) throw Object.assign(new Error('nf'), { code: 'not-found' });
      return enc.encode(f);
    },
    writeFileAtomic: async (p: string, bytes: Uint8Array) => void files.set(p, dec.decode(bytes)),
    can: { ownFolder: true },
    configPaths: async () => ({ data: '/data' }),
  };
  const handle = { shell, panes: () => ({ panes: [], moved: createMoved(), onChange: () => () => {}, onAnyDocumentChange: () => () => {} }) } as unknown as AppHandle;
  const offWatch = installChangesWatch(handle);
  const off = mod.installNotesStore(handle);
  await mod.notesLoaded();
  mod.setNotes('/r/a.md', [note(0, 'a')]);
  await mod.flushNotes();
  const aside = [...files.keys()].find((k) => k.startsWith(`${FILE}.bad-`));
  assert.ok(aside, 'a copy is kept');
  assert.equal(files.get(aside!), '{{ not json');
  assert.deepEqual(Object.keys(JSON.parse(files.get(FILE)!).files), ['/r/a.md']);
  off();
  offWatch();
});

test('a notes.json that is not notes and cannot be copied is not written over', async () => {
  const mod = (await import(`./store.ts?${Math.random()}`)) as typeof import('./store.ts');
  const writes: string[] = [];
  const shell = {
    readFile: async () => enc.encode('{{ not json'),
    writeFileAtomic: async (p: string) => {
      writes.push(p);
      throw new Error('refused');
    },
    can: { ownFolder: true },
    configPaths: async () => ({ data: '/data' }),
  };
  const handle = { shell, panes: () => ({ panes: [], moved: createMoved(), onChange: () => () => {}, onAnyDocumentChange: () => () => {} }) } as unknown as AppHandle;
  const offWatch = installChangesWatch(handle);
  const off = mod.installNotesStore(handle);
  await mod.notesLoaded();
  mod.setNotes('/r/a.md', [note(0, 'a')]);
  await mod.flushNotes();
  assert.ok(writes.length > 0, 'the copy was tried');
  assert.ok(writes.every((p) => p.includes('.bad-')), 'only the copy was tried');
  off();
  offWatch();
});

const written = (writes: string[]): Record<string, Note[]> => JSON.parse(writes.at(-1)!).files;

test('a renamed file takes its notes, said twice or not, and back again; those of the file it replaced are kept with them', async () => {
  const mine = [note(1, 'b', 'mine')];
  const { mod, moved, writes, off } = await setup({ read: async () => fileOf({ '/r/a.md': mine, '/r/b.md': [note(0, 'x', "another file's")], '/r/c.md': [note(0, 'c')] }) });
  const told: string[] = [];
  mod.onNotes((path) => told.push(path));
  assert.deepEqual(await moved.move('/r/a.md', '/r/b.md'), []);
  assert.deepEqual(told.sort(), ['/r/a.md', '/r/b.md']);
  await moved.move('/r/a.md', '/r/b.md');
  await moved.move('/r/a.md', '/r/b.md', { again: true });
  assert.deepEqual(mod.notesFor('/r/a.md'), []);
  const theirs = note(0, 'x', "another file's");
  assert.deepEqual(mod.notesFor('/r/b.md'), [theirs, ...mine]);
  await mod.flushNotes();
  assert.deepEqual(written(writes), { '/r/b.md': [theirs, ...mine], '/r/c.md': [note(0, 'c')] });
  await moved.move('/r/b.md', '/r/a.md');
  await mod.flushNotes();
  assert.deepEqual(written(writes), { '/r/a.md': [theirs, ...mine], '/r/c.md': [note(0, 'c')] });
  off();
});

test('a note kept under the old name while the page changes over joins the others; none is lost', async () => {
  const { mod, moved, off } = await setup({ read: async () => fileOf({ '/r/a.md': [note(1, 'b', 'first')] }) });
  await moved.move('/r/a.md', '/r/b.md');
  mod.setNotes('/r/a.md', [note(4, 'e', 'late')]);
  await moved.move('/r/a.md', '/r/b.md', { again: true });
  assert.deepEqual(mod.notesFor('/r/b.md'), [note(1, 'b', 'first'), note(4, 'e', 'late')]);
  assert.deepEqual(mod.notesFor('/r/a.md'), []);
  off();
});

test('a change of case only on Windows moves the notes to the new spelling', async () => {
  const { mod, moved, writes, off } = await setup({ read: async () => fileOf({ 'C:/r/Notes.md': [note(0, 'a')] }) });
  await moved.move('C:/r/Notes.md', 'C:/r/notes.md');
  await mod.flushNotes();
  assert.deepEqual(written(writes), { 'C:/r/notes.md': [note(0, 'a')] });
  off();
});

test('a file with unsaved typing is renamed: its notes go first, then follow the typing under the new name', async () => {
  const doc = fakeDoc('/r/a.md', 'a\nb\nc\n');
  const { mod, moved, off } = await setup({ read: async () => fileOf({ '/r/a.md': [note(1, 'b')] }), docs: [doc] });
  await moved.move('/r/a.md', '/r/b.md');
  // Source folds what was typed into the store before the store takes the new name: the noted line itself.
  doc.set({ text: 'a\nb, edited\nc\n' }, { kind: 'apply' });
  doc.set({ path: '/r/b.md' }, { kind: 'rename', from: '/r/a.md' });
  await moved.move('/r/a.md', '/r/b.md', { again: true });
  assert.deepEqual(mod.notesFor('/r/b.md'), [note(1, 'b, edited')]);
  off();
});

test('notes that cannot be written after a move stay on disk under the old name until a write lands', async () => {
  const { mod, moved, writes, shell, off } = await setup({ read: async () => fileOf({ '/r/a.md': [note(0, 'a')] }) });
  const write = shell.writeFileAtomic;
  shell.writeFileAtomic = () => Promise.reject(new Error('disk full'));
  await moved.move('/r/a.md', '/r/b.md');
  await mod.flushNotes();
  assert.deepEqual(writes, []);
  shell.writeFileAtomic = write;
  await mod.flushNotes();
  assert.deepEqual(written(writes), { '/r/b.md': [note(0, 'a')] });
  off();
});

test('a move heard while notes.json cannot be read is carried when it can', async () => {
  let read: () => Promise<Uint8Array> = ioError;
  const { mod, moved, writes, off } = await setup({ read: () => read() });
  await moved.move('/r/a.md', '/r/b.md');
  read = async () => fileOf({ '/r/a.md': [note(0, 'a')] });
  await mod.flushNotes();
  assert.deepEqual(written(writes), { '/r/b.md': [note(0, 'a')] });
  off();
});

test('a file with no notes renamed over one that has them leaves them there, and they find their lines in its text', async () => {
  const doc = fakeDoc('/r/draft.md', 'new top\na\nb\n');
  const { mod, moved, writes, off } = await setup({ read: async () => fileOf({ '/r/report.md': [note(1, 'b', 'keep me')] }), docs: [doc] });
  await moved.move('/r/draft.md', '/r/report.md');
  doc.set({ path: '/r/report.md' }, { kind: 'rename', from: '/r/draft.md' });
  await moved.move('/r/draft.md', '/r/report.md', { again: true });
  await mod.flushNotes();
  assert.deepEqual(written(writes), { '/r/report.md': [note(2, 'b', 'keep me')] });
  off();
});

test('two noted files that meet: each note stays on its own line of the text that came', async () => {
  const doc = fakeDoc('/r/draft.md', 'new top\na\nb\n');
  const { mod, moved, off } = await setup({ read: async () => fileOf({ '/r/draft.md': [note(0, 'new top', 'mine')], '/r/report.md': [note(1, 'b', 'theirs')] }), docs: [doc] });
  await moved.move('/r/draft.md', '/r/report.md');
  doc.set({ path: '/r/report.md' }, { kind: 'rename', from: '/r/draft.md' });
  assert.deepEqual(mod.notesFor('/r/report.md'), [note(0, 'new top', 'mine'), note(2, 'b', 'theirs')]);
  off();
});

test('a Save As over a noted file keeps the notes of both', async () => {
  const doc = fakeDoc('/r/a.md', 'a\nb\n');
  const { mod, off } = await setup({ read: async () => fileOf({ '/r/a.md': [note(0, 'a', 'mine')], '/r/b.md': [note(0, 'b', 'theirs')] }), docs: [doc] });
  doc.set({ path: '/r/b.md' }, { kind: 'rename', from: '/r/a.md' });
  assert.deepEqual(mod.notesFor('/r/b.md'), [note(0, 'a', 'mine'), note(1, 'b', 'theirs')]);
  assert.deepEqual(mod.notesFor('/r/a.md'), []);
  off();
});
