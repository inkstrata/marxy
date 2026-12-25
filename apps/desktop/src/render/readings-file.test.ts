// readings.json kept from the choices: read at launch into the page's choices, written after a choice, an entry gone when
// a part goes back to the guess, and every choice forgotten from Privacy.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { choosePart, onPartChoice, partChoice, partChoiceCount, restorePartChoices } from './parts.ts';
import type { ChoiceLists, PartChoices } from '@marxy/core/src/reading/part-choices.ts';
import { encodingChoiceOf } from '../document/encoding.ts';
import type { PathMove } from '../files/moved.ts';
import { forgetPartReadings, keepPartChoices } from './readings-file.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const dec = (b: Uint8Array): string => new TextDecoder().decode(b);

function memoryShell(files: Record<string, string> = {}) {
  const disk = new Map(Object.entries(files));
  return {
    disk,
    shell: {
      can: { ownFolder: true },
      configPaths: async () => ({ config: '/cfg/config.toml', data: '/data' }),
      readFile: async (path: string) => {
        const f = disk.get(path);
        if (f === undefined) throw Object.assign(new Error('no such file'), { code: 'not-found' });
        return enc(f);
      },
      writeFileAtomic: async (path: string, bytes: Uint8Array) => {
        disk.set(path, dec(bytes));
      },
    } as unknown as Parameters<typeof keepPartChoices>[0],
  };
}

const onDisk = (disk: Map<string, string>): unknown => JSON.parse(disk.get('/data/readings.json')!).parts;

test('the file is read into the choices at launch, and a page already set hears its path', async () => {
  restorePartChoices({});
  const { shell } = memoryShell({ '/data/readings.json': JSON.stringify({ version: 1, parts: { '/a.md': { 'x\u00000': 'written' } } }) });
  const heard: string[] = [];
  const off = onPartChoice((p) => heard.push(p));
  const keeper = keepPartChoices(shell);
  await keeper.loaded;
  off();
  assert.equal(partChoice('/a.md', 'x\u00000'), 'written');
  assert.deepEqual(heard, ['/a.md']);
  keeper.destroy();
});

test('a choice is written; back to the guess deletes its entry, and the file it leaves empty', async () => {
  restorePartChoices({});
  const { shell, disk } = memoryShell();
  const keeper = keepPartChoices(shell);
  await keeper.loaded;
  assert.equal(disk.size, 0, 'nothing is written by reading');
  choosePart('/b.md', 'name,size\u00000', 'written');
  choosePart('/b.md', '$ ls\u00000', 'written');
  await keeper.flush();
  assert.deepEqual(onDisk(disk), { '/b.md': { '$ ls\u00000': 'written', 'name,size\u00000': 'written' } });
  choosePart('/b.md', '$ ls\u00000', null);
  await keeper.flush();
  assert.deepEqual(onDisk(disk), { '/b.md': { 'name,size\u00000': 'written' } });
  choosePart('/b.md', 'name,size\u00000', null);
  await keeper.flush();
  assert.deepEqual(onDisk(disk), {});
  keeper.destroy();
});

test('a choice made before the file is read wins over what the file held for that path', async () => {
  restorePartChoices({});
  const { shell, disk } = memoryShell({
    '/data/readings.json': JSON.stringify({ version: 1, parts: { '/c.md': { 'k\u00000': 'data' }, '/d.md': { 'k\u00000': 'table' } } }),
  });
  const keeper = keepPartChoices(shell);
  choosePart('/c.md', 'k\u00000', 'written');
  await keeper.loaded;
  await keeper.flush();
  assert.equal(partChoice('/c.md', 'k\u00000'), 'written');
  assert.equal(partChoice('/d.md', 'k\u00000'), 'table');
  assert.deepEqual(onDisk(disk), { '/c.md': { 'k\u00000': 'written' }, '/d.md': { 'k\u00000': 'table' } });
  keeper.destroy();
});

test('Forget how parts are read empties the choices and the file; a newer file is left as it is', async () => {
  restorePartChoices({});
  const { shell, disk } = memoryShell({ '/data/readings.json': JSON.stringify({ version: 1, parts: { '/e.md': { 'k\u00000': 'data' } } }) });
  const keeper = keepPartChoices(shell);
  await keeper.loaded;
  assert.deepEqual(partChoiceCount(), { files: 1, parts: 1 });
  assert.equal(await forgetPartReadings(), 'forgotten');
  assert.deepEqual(partChoiceCount(), { files: 0, parts: 0 });
  assert.deepEqual(onDisk(disk), {});
  keeper.destroy();

  const newer = JSON.stringify({ version: 2, parts: { '/f.md': { 'k\u00000': 'data' } } });
  const second = memoryShell({ '/data/readings.json': newer });
  const kept = keepPartChoices(second.shell);
  await kept.loaded;
  assert.equal(partChoice('/f.md', 'k\u00000'), 'data', 'a newer file is read');
  choosePart('/f.md', 'k\u00000', 'written');
  await kept.flush();
  assert.equal(await forgetPartReadings(), 'newer');
  assert.equal(second.disk.get('/data/readings.json'), newer, 'and never written');
  kept.destroy();
});

test('a refused write is tried again by the flush at close', async () => {
  restorePartChoices({});
  const { shell, disk } = memoryShell();
  let refusing = true;
  const inner = (shell as unknown as { writeFileAtomic: (p: string, b: Uint8Array) => Promise<void> }).writeFileAtomic;
  (shell as unknown as { writeFileAtomic: unknown }).writeFileAtomic = async (p: string, b: Uint8Array) => {
    if (refusing) throw new Error('refused');
    return inner(p, b);
  };
  const keeper = keepPartChoices(shell);
  await keeper.loaded;
  choosePart('/c.md', 'x\u00000', 'written');
  await keeper.flush();
  assert.equal(disk.size, 0, 'the folder refused');
  refusing = false;
  await keeper.flush();
  assert.deepEqual(onDisk(disk), { '/c.md': { 'x\u00000': 'written' } });
  keeper.destroy();
});

/** Every list readings.json holds, with `path` in each: a list added to the file does not type-check here until it is added too. */
const everyChoice = (path: string): Omit<ChoiceLists, 'pages'> & { readonly parts: PartChoices } => ({
  parts: { [path]: { 'k\u00000': 'written' } },
  colour: [path],
  alone: [path],
  encodings: { [path]: 'shift_jis' },
  bytes: [path],
  source: [path],
});
const move = (from: string, to: string, again = false): PathMove => ({ from, to, folder: false, again });
const whole = (disk: Map<string, string>): unknown => JSON.parse(disk.get('/data/readings.json')!);

test('a renamed file takes every choice of how it is read, drops those of the file it replaced, and brings them back when renamed back', async () => {
  await forgetPartReadings();
  const both = { version: 1, ...everyChoice('/r/a.md') };
  const { shell, disk } = memoryShell({
    '/data/readings.json': JSON.stringify({ ...both, encodings: { '/r/a.md': 'shift_jis', '/r/b.md': 'macintosh' }, bytes: ['/r/a.md', '/r/other.md'] }),
  });
  const keeper = keepPartChoices(shell);
  // Said before the file is read: carried once it is.
  await keeper.moved(move('/r/a.md', '/r/b.md'));
  await keeper.moved(move('/r/a.md', '/r/b.md', true));
  await keeper.flush();
  assert.deepEqual(whole(disk), { version: 1, ...everyChoice('/r/b.md'), bytes: ['/r/b.md', '/r/other.md'] });
  assert.equal(encodingChoiceOf('/r/b.md'), 'shift_jis');
  assert.equal(encodingChoiceOf('/r/a.md'), null);
  await keeper.moved(move('/r/b.md', '/r/a.md'));
  await keeper.flush();
  assert.deepEqual(whole(disk), { version: 1, ...everyChoice('/r/a.md'), bytes: ['/r/a.md', '/r/other.md'] });
  keeper.destroy();
});

test('a change of case only on Windows moves the choices to the new spelling, once', async () => {
  await forgetPartReadings();
  const { shell, disk } = memoryShell({ '/data/readings.json': JSON.stringify({ version: 1, ...everyChoice('C:/r/Notes.md') }) });
  const keeper = keepPartChoices(shell);
  await keeper.moved(move('C:/r/Notes.md', 'C:/r/notes.md'));
  await keeper.flush();
  assert.deepEqual(whole(disk), { version: 1, ...everyChoice('C:/r/notes.md') });
  keeper.destroy();
});

test('choices whose write is refused after a move stay on disk under the old name, and the next flush carries them', async () => {
  await forgetPartReadings();
  const { shell, disk } = memoryShell({ '/data/readings.json': JSON.stringify({ version: 1, ...everyChoice('/r/a.md') }) });
  const write = shell!.writeFileAtomic;
  shell!.writeFileAtomic = async () => Promise.reject(new Error('disk full'));
  const keeper = keepPartChoices(shell);
  await keeper.moved(move('/r/a.md', '/r/b.md'));
  await keeper.flush();
  assert.deepEqual(whole(disk), { version: 1, ...everyChoice('/r/a.md') });
  shell!.writeFileAtomic = write;
  await keeper.flush();
  assert.deepEqual(whole(disk), { version: 1, ...everyChoice('/r/b.md') });
  keeper.destroy();
});

test('a file with no choices renamed over one that has them is read as it was: the choices were for the bytes that went', async () => {
  await forgetPartReadings();
  const { shell, disk } = memoryShell({ '/data/readings.json': JSON.stringify({ version: 1, ...everyChoice('/r/b.md') }) });
  const keeper = keepPartChoices(shell);
  await keeper.moved(move('/r/a.md', '/r/b.md'));
  await keeper.flush();
  assert.equal(encodingChoiceOf('/r/b.md'), null);
  assert.ok(!JSON.stringify(whole(disk)).includes('/r/b.md'));
  keeper.destroy();
});
