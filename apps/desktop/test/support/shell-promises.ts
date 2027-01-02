/**
 * What every shell promises of files, taken from the comments of the `Shell` interface (packages/shell-api). A
 * case is given a shell and a scratch folder and asks nothing about which shell it is, so the shell in memory, the app's
 * own and any later one are held to the same answers: `src/shell/memory-promises.test.ts` runs them over the first, and a cargo test
 * (src-tauri/src/shell_suite.rs) over the second, with real files.
 *
 * What the record says a shell can do (`can`) is asked only where it says no: a yes would open a browser or start a program.
 *
 * Not asked here: the tables (`tablesOpen` and the rest, whose reader in memory is a stand-in), an archive's limits, a
 * tree watch that grows too large, and whatever a window, the system or the network answers.
 *
 * Nothing of Node is used, so a shell that lives in a browser can be held to them there. Bytes are compared as bytes.
 */
import type { Shell, ShellNeed, WatchEvent } from '@marxy/shell-api';
import type { AppShell } from '../../src/app-types.ts';
import { LOCKDOWN_STOPS } from '../../src/lockdown.ts';

/**
 * The calls the record (`ShellCan`) speaks for and no other case makes: a shell that cannot do one may lack it or refuse it.
 */
type RecordCalls = Partial<
  Pick<Shell, 'configPaths' | 'openDialog' | 'openExternal' | 'revealInExternalEditor' | 'fetchRemoteImage' | 'computer'> &
    Pick<AppShell, 'openInSystem' | 'runCommand' | 'runPage' | 'historyLog' | 'historyRead'>
>;

/** The calls the cases make: each a `Shell` member that a file on disk can answer, and what the app adds around them. */
export type SuiteShell = Pick<
  Shell,
  | 'can'
  | 'lockdown'
  | 'lockDown'
  | 'readFile'
  | 'readHead'
  | 'readTail'
  | 'readRange'
  | 'stat'
  | 'readDir'
  | 'realPath'
  | 'fileOrigin'
  | 'imageFacts'
  | 'listArchive'
  | 'readArchiveEntry'
  | 'readArchiveHeads'
  | 'writeFileAtomic'
  | 'writeFileNew'
  | 'watch'
  | 'markBrowsed'
  | 'browseDir'
  | 'browseAgain'
  | 'readRest'
  | 'searchContent'
> &
  RecordCalls &
  Required<Pick<AppShell, 'peekFile' | 'recordRead' | 'forgetRead' | 'markOpened' | 'imageSize' | 'allowAssetScope' | 'assetUrl'>>;

/** Another program at work on the same disk: what it does is there when the promise resolves, and any watch may hear it. */
export interface Elsewhere {
  /** Makes or replaces the file, and its folder when that is not there. */
  write(path: string, bytes: Uint8Array): Promise<void>;
  remove(path: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  /** The file's bytes, or null when there is none. */
  read(path: string): Promise<Uint8Array | null>;
  /** The names directly in `dir`, whatever they are. */
  names(dir: string): Promise<readonly string[]>;
  /** A symbolic link at `path`; false where this account may not make one. */
  link(path: string, target: string): Promise<boolean>;
}

export interface SuiteHost {
  readonly shell: SuiteShell;
  /** An empty folder of the case's own, absolute, with `/`, spelled as the disk spells it. Nothing in it has been opened. */
  readonly folder: string;
  /** Marxy's own data folder. */
  readonly own: string;
  readonly elsewhere: Elsewhere;
}

export interface Promised {
  readonly name: string;
  /** Resolves when the promise is kept, or with why it could not be asked here; rejects when it is broken. */
  run(host: SuiteHost): Promise<string | void>;
}

const bytes = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0));
const shown = (value: unknown): string => JSON.stringify(value instanceof Uint8Array ? [...value.subarray(0, 40)] : value) ?? 'undefined';

function same(actual: unknown, wanted: unknown, what: string): void {
  if (shown(actual) !== shown(wanted) || (actual instanceof Uint8Array && wanted instanceof Uint8Array && !equal(actual, wanted))) {
    throw new Error(`${what}: ${shown(actual)}, not ${shown(wanted)}`);
  }
}

const equal = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

function yes(ok: boolean, what: string): void {
  if (!ok) throw new Error(what);
}

/** How a call ended: `ok`, or the `code` it was refused with (`uncoded` when it gave none). */
const ended = (call: Promise<unknown>): Promise<string> => call.then(() => 'ok', (e: { code?: string }) => e?.code ?? 'uncoded');

const refused = async (call: Promise<unknown>, code: string, what: string): Promise<void> => same(await ended(call), code, what);

const NO_LINKS = 'this account may not make a symbolic link';

/** A watch's events as they come, and a wait for the one a case is about. */
function hearing(): { readonly heard: WatchEvent[]; readonly on: (events: readonly WatchEvent[]) => void; until(what: string, test: (e: WatchEvent) => boolean): Promise<void> } {
  const heard: WatchEvent[] = [];
  let look = (): void => {};
  return {
    heard,
    on: (events) => {
      for (const event of events) heard.push(event);
      look();
    },
    until: (what, test) =>
      new Promise((resolve, reject) => {
        const late = setTimeout(() => reject(new Error(`never heard ${what}; heard ${shown(heard)}`)), 15_000);
        look = () => {
          if (!heard.some(test)) return;
          clearTimeout(late);
          resolve();
        };
        look();
      }),
  };
}

const names = (e: WatchEvent, path: string): boolean => e.path === path || e.to === path;

/** Every byte value, a byte-order mark, both line endings and no last newline: what a decode and encode would change. */
const ODD = Uint8Array.from([0xef, 0xbb, 0xbf, 0x61, 0x0d, 0x0a, 0x62, 0x0a, 0x00, 0xff, 0xfe, 0xc3, 0x28, ...Array.from({ length: 256 }, (_, i) => i)]);
/** Names with what a header, a URL or a glob would trip on. */
const ODD_NAME = 'a b%20#c-[é] (fork).md';

/** A picture one pixel wide and high. */
const GIF = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 0xff, 0xff, 0xff, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0, 0x3b]);

/** A zip holding one stored entry. */
function zipped(name: string, data: Uint8Array): Uint8Array {
  let crc = ~0;
  for (const byte of data) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  const u16 = (n: number): number[] => [n & 255, (n >>> 8) & 255];
  const u32 = (n: number): number[] => [...u16(n & 0xffff), ...u16(n >>> 16)];
  // From the version needed to the length of the extra field, the same in the entry's header and in the directory.
  const facts = [...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0x21), ...u32(~crc >>> 0), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)];
  const entry = [...u32(0x04034b50), ...facts, ...bytes(name), ...data];
  const directory = [...u32(0x02014b50), ...u16(20), ...facts, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(0), ...bytes(name)];
  return Uint8Array.from([...entry, ...directory, ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(1), ...u16(1), ...u32(directory.length), ...u32(entry.length), ...u16(0)]);
}

/**
 * What each yes or no of the record speaks for: the calls that are refused where it says no. An answer added to `ShellCan`
 * is given its calls here, or this does not compile; `menuBar` and `drawHtml` have none of their own.
 */
const SPOKEN_FOR: Readonly<Record<ShellNeed, (shell: SuiteShell, file: string, folder: string) => readonly (Promise<unknown> | undefined)[]>> = {
  ownFolder: (shell) => [shell.configPaths?.()],
  watch: (shell, _file, folder) => [shell.watch(folder, () => {}), shell.watch(folder, () => {}, { recursive: true })],
  pick: (shell) => [shell.openDialog?.({}), shell.openDialog?.({ directory: true })],
  openLinks: (shell) => [shell.openExternal?.('https://example.org/')],
  openFiles: (shell, file) => [shell.openInSystem?.(file, 'open')],
  reveal: (shell, file) => [shell.openInSystem?.(file, 'reveal')],
  runPrograms: (shell, file) => [shell.runCommand?.('any', new Uint8Array(), null), shell.revealInExternalEditor?.(file, 1)],
  readHistory: (shell, file) => [shell.historyLog?.(file), shell.historyRead?.(file, 'HEAD')],
  fetchImages: (shell) => [shell.fetchRemoteImage?.('https://example.org/a.png')],
  drawHtml: () => [],
  runPages: (shell, file) => [shell.runPage?.(file, new Uint8Array())],
  menuBar: () => [],
};

/** Asks for whatever the record says no to: each is refused, or not there to be called. How many were asked. */
async function everyNoIsRefused({ shell, folder, elsewhere }: SuiteHost): Promise<number> {
  const file = `${folder}/a.md`;
  await elsewhere.write(file, bytes('a'));
  await shell.markOpened(file, 'file');
  await shell.markOpened(folder, 'root');
  // Each is listened to as it is made: one refused while an earlier one is still awaited would otherwise end the process.
  const calls: [string, Promise<string> | undefined][] = [];
  const ask = (need: string, call: Promise<unknown> | undefined): void => void calls.push([need, call && ended(call)]);
  for (const need of Object.keys(SPOKEN_FOR) as ShellNeed[]) {
    if (!shell.can[need]) for (const call of SPOKEN_FOR[need](shell, file, folder)) ask(need, call);
  }
  if (shell.can.files === 'granted') {
    ask('files', shell.computer?.());
    ask('files', shell.markBrowsed(folder));
  }
  const denied = calls.filter((c): c is [string, Promise<string>] => c[1] !== undefined);
  for (const [what, how] of denied) same(await how, 'unsupported', `\`${what}\` is no`);
  return denied.length;
}

/**
 * What Lockdown does to a shell. It is asked last, or of a shell of its own, since nothing turns it off again. What must be
 * refused is asked for in earnest: a shell that broke this would open a browser and start a program.
 */
export const LOCKDOWN: Promised = {
  name: 'Lockdown turns every way out of the file to no at once, and each is refused; files are read, saved and shown as before',
  async run(host) {
    const { shell, folder, elsewhere } = host;
    const { can, lockdown } = shell;
    same(lockdown.why, null, 'why it is on, before');
    const before = { ...can };
    await shell.lockDown();
    yes(shell.can === can && shell.lockdown === lockdown, 'the shell gave another record');
    same(lockdown.why, 'set', 'why it is on');
    const wanted = { ...before };
    for (const need of LOCKDOWN_STOPS) wanted[need] = false;
    same(can, wanted, 'the record');
    yes((await everyNoIsRefused(host)) > 0, 'nothing was asked for');
    same(await shell.readFile(`${folder}/a.md`), bytes('a'), 'the file');
    await shell.writeFileAtomic(`${folder}/a.md`, bytes('b'));
    same(await elsewhere.read(`${folder}/a.md`), bytes('b'), 'the file saved');
    if (can.reveal && shell.openInSystem) {
      // A file nobody opened, so nothing comes up here: refused for that, and not as something the shell cannot do.
      same(await ended(shell.openInSystem(`${folder}/not-opened.md`, 'reveal')), 'refused', 'showing a file in its folder');
    }
  },
};

export const PROMISES: readonly Promised[] = [
  // Reading.
  {
    name: 'what the record says the shell cannot do is refused as `unsupported`, or not there to be called',
    async run(host) {
      if ((await everyNoIsRefused(host)) === 0) return 'it says yes to everything';
    },
  },
  {
    name: 'a file is read as the bytes on disk, by a name with odd characters, and the bytes are the caller\'s own',
    async run({ shell, folder, elsewhere }) {
      const path = `${folder}/${ODD_NAME}`;
      await elsewhere.write(path, ODD);
      await shell.markOpened(path);
      const read = await shell.readFile(path);
      same(read, ODD, 'the bytes');
      read.fill(1);
      same(await shell.readFile(path), ODD, 'the bytes after a caller wrote in its copy');
      same(await shell.peekFile(path), ODD, 'the bytes a look gives');
    },
  },
  {
    name: 'an empty file is read as no bytes',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/empty.md`, new Uint8Array());
      await shell.markOpened(`${folder}/empty.md`);
      same((await shell.readFile(`${folder}/empty.md`)).length, 0, 'its length');
      same((await shell.readHead(`${folder}/empty.md`, 10)).length, 0, 'its head\'s length');
      same((await shell.readTail(`${folder}/empty.md`, 10)).length, 0, 'its end\'s length');
      same((await shell.stat(`${folder}/empty.md`))?.size, 0, 'its size');
    },
  },
  {
    name: 'a file that is not there is `not-found`, and `stat` says null',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/there.md`, bytes('x'));
      const gone = `${folder}/gone.md`;
      await shell.markOpened(gone);
      const error = await shell.readFile(gone).then(() => null, (e: { code?: string; path?: string }) => e);
      same([error?.code, error?.path], ['not-found', gone], 'the refusal and the path it names');
      await refused(shell.peekFile(gone), 'not-found', 'peekFile');
      await refused(shell.readHead(gone, 10), 'not-found', 'readHead');
      await refused(shell.readTail(gone, 10), 'not-found', 'readTail');
      await refused(shell.realPath(gone), 'not-found', 'realPath');
      same(await shell.stat(gone), null, 'stat');
    },
  },
  {
    name: 'a folder is no file: its bytes and its head are refused',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/notes.md/inside.md`, bytes('x'));
      await shell.markOpened(folder, 'root');
      await refused(shell.readFile(`${folder}/notes.md`), 'refused', 'readFile');
      await refused(shell.readHead(`${folder}/notes.md`, 10), 'invalid', 'readHead');
      await refused(shell.readTail(`${folder}/notes.md`, 10), 'invalid', 'readTail');
    },
  },
  {
    name: 'a head is at most what was asked for, and never past 256 KB',
    async run({ shell, folder, elsewhere }) {
      const big = Uint8Array.from({ length: 300 * 1024 }, (_, i) => i % 251);
      await elsewhere.write(`${folder}/big.md`, big);
      await shell.markOpened(`${folder}/big.md`);
      same(await shell.readHead(`${folder}/big.md`, 3), big.slice(0, 3), 'three bytes');
      same(await shell.readHead(`${folder}/big.md`, big.length), big.slice(0, 256 * 1024), 'the cap');
      same(await shell.readTail(`${folder}/big.md`, 3), big.slice(-3), 'the last three bytes');
      same(await shell.readTail(`${folder}/big.md`, big.length), big.slice(-256 * 1024), 'the same cap from its end');
    },
  },
  {
    name: 'a range is a window of an opened file, short at its end and empty past it; a file not opened is refused',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.bin`, bytes('0123456789'));
      await elsewhere.write(`${folder}/b.bin`, bytes('0123456789'));
      await shell.markOpened(`${folder}/a.bin`);
      same(await shell.readRange(`${folder}/a.bin`, 2, 3), bytes('234'), 'inside');
      same(await shell.readRange(`${folder}/a.bin`, 8, 5), bytes('89'), 'at the end');
      same((await shell.readRange(`${folder}/a.bin`, 20, 5)).length, 0, 'past the end');
      same((await shell.readRange(`${folder}/a.bin`, 2, 0)).length, 0, 'of nothing');
      await refused(shell.readRange(`${folder}/b.bin`, 0, 3), 'refused', 'its neighbour');
    },
  },
  {
    name: 'a link to a document is read and saved as the document, but has no head and no facts of its own',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/real/doc.md`, bytes('one'));
      if (!(await elsewhere.link(`${folder}/link.md`, `${folder}/real/doc.md`))) return NO_LINKS;
      await shell.markOpened(`${folder}/link.md`);
      same(await shell.readFile(`${folder}/link.md`), bytes('one'), 'read through the link');
      same(await shell.stat(`${folder}/link.md`), null, 'stat');
      await refused(shell.readHead(`${folder}/link.md`, 3), 'invalid', 'readHead');
      await refused(shell.readTail(`${folder}/link.md`, 3), 'invalid', 'readTail');
      await shell.writeFileAtomic(`${folder}/link.md`, bytes('two'));
      same(await elsewhere.read(`${folder}/real/doc.md`), bytes('two'), 'the document after a save');
      same([...(await elsewhere.names(folder))].sort(), ['link.md', 'real'], 'the link is still there');
      same(await shell.stat(`${folder}/link.md`), null, 'and is still a link');
    },
  },
  {
    name: 'a path that is not absolute is `invalid`, whatever is asked of it',
    async run({ shell }) {
      for (const path of ['notes.md', 'archive-entry:4/notes.md', './notes.md']) {
        await refused(shell.readFile(path), 'invalid', `readFile ${path}`);
        await refused(shell.peekFile(path), 'invalid', `peekFile ${path}`);
        await refused(shell.readHead(path, 3), 'invalid', `readHead ${path}`);
        await refused(shell.readTail(path, 3), 'invalid', `readTail ${path}`);
        await refused(shell.stat(path), 'invalid', `stat ${path}`);
        await refused(shell.readDir(path), 'invalid', `readDir ${path}`);
        await refused(shell.realPath(path), 'invalid', `realPath ${path}`);
        await refused(shell.markBrowsed(path), 'invalid', `markBrowsed ${path}`);
        await refused(shell.writeFileAtomic(path, bytes('x')), 'invalid', `writeFileAtomic ${path}`);
        await refused(shell.writeFileNew(path, bytes('x')), 'invalid', `writeFileNew ${path}`);
        await refused(shell.watch(path, () => {}), 'invalid', `watch ${path}`);
      }
    },
  },
  {
    name: 'a file the reader has not opened, in no folder they chose, is `outside`: not read, not described, not written',
    async run({ shell, folder, elsewhere }) {
      const path = `${folder}/theirs/secret.md`;
      await elsewhere.write(path, bytes('secret'));
      await refused(shell.readFile(path), 'outside', 'readFile');
      await refused(shell.peekFile(path), 'outside', 'peekFile');
      await refused(shell.readHead(path, 3), 'outside', 'readHead');
      await refused(shell.readTail(path, 3), 'outside', 'readTail');
      await refused(shell.readRest(path, 3), 'outside', 'readRest');
      await refused(shell.stat(path), 'outside', 'stat');
      await refused(shell.realPath(path), 'outside', 'realPath');
      await refused(shell.readDir(`${folder}/theirs`), 'outside', 'readDir');
      await refused(shell.browseDir(`${folder}/theirs`), 'outside', 'browseDir');
      await refused(shell.writeFileAtomic(path, bytes('x')), 'outside', 'writeFileAtomic');
      await refused(shell.writeFileNew(`${folder}/theirs/new.md`, bytes('x')), 'outside', 'writeFileNew');
      yes((await ended(shell.watch(`${folder}/theirs`, () => {}))) !== 'ok', 'its folder was watched');
      same(await elsewhere.read(path), bytes('secret'), 'the file');
      same(await elsewhere.names(`${folder}/theirs`), ['secret.md'], 'its folder');
    },
  },
  {
    name: 'a folder the reader chose is read throughout and written nowhere',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/docs/deep/a.md`, bytes('a'));
      await shell.markOpened(folder, 'root');
      same(await shell.readFile(`${folder}/docs/deep/a.md`), bytes('a'), 'a file deep in it');
      await refused(shell.writeFileAtomic(`${folder}/docs/deep/a.md`, bytes('b')), 'outside', 'a save');
      await refused(shell.writeFileNew(`${folder}/docs/deep/b.md`, bytes('b')), 'outside', 'a new file');
    },
  },
  {
    name: 'a path with `..` in it is refused, wherever it leads',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/docs/a.md`, bytes('a'));
      await shell.markOpened(folder, 'root');
      await refused(shell.readFile(`${folder}/docs/../docs/a.md`), 'outside', 'readFile');
      await refused(shell.realPath(`${folder}/docs/..`), 'outside', 'realPath');
    },
  },
  // Listing.
  {
    name: '`stat` gives the path as it was asked, a size and a time; a folder is one; a folder of tools is null',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/docs/a.md`, bytes('12345'));
      await elsewhere.write(`${folder}/node_modules/x.js`, bytes('x'));
      await elsewhere.write(`${folder}/docs/build`, bytes('a file named like one'));
      await shell.markOpened(folder, 'root');
      const file = await shell.stat(`${folder}/docs/a.md`);
      same([file?.path, file?.size, file?.isDir], [`${folder}/docs/a.md`, 5, false], 'the file');
      yes((file?.mtimeMs ?? 0) > 1_000_000_000_000, `no time in milliseconds: ${file?.mtimeMs}`);
      same([(await shell.stat(`${folder}/docs`))?.isDir, (await shell.stat(`${folder}/docs`))?.size], [true, 0], 'the folder');
      same(await shell.stat(`${folder}/node_modules`), null, 'a folder of tools');
      same((await shell.stat(`${folder}/docs/build`))?.isDir, false, 'a file with such a name');
    },
  },
  {
    name: 'a folder is listed one level deep, in path order, without links or the folders of tools',
    async run({ shell, folder, elsewhere }) {
      for (const at of ['b.md', 'B.md', 'a/inside.md', 'node_modules/x.js', 'é.md', '.hidden']) await elsewhere.write(`${folder}/${at}`, bytes('x'));
      await elsewhere.link(`${folder}/link.md`, `${folder}/b.md`);
      await shell.markOpened(folder, 'root');
      const listed = (await shell.readDir(folder)).map((e) => e.path);
      // `b.md` and `B.md` are one file where the disk folds case.
      const wanted = ['.hidden', 'B.md', 'a', 'b.md', 'é.md'].map((n) => `${folder}/${n}`);
      same(listed, listed.length === 4 ? wanted.filter((p) => listed.includes(p)) : wanted, 'the listing');
      yes(listed.length >= 4, 'an entry is missing');
      const inside = (await shell.readDir(folder)).find((e) => e.path === `${folder}/a`);
      same(inside?.isDir, true, 'the folder in it');
    },
  },
  {
    name: 'a folder that is not there is `not-found`, never an empty listing',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.md`, bytes('x'));
      await shell.markOpened(folder, 'root');
      await refused(shell.readDir(`${folder}/gone`), 'not-found', 'readDir');
      await refused(shell.readDir(`${folder}/a.md`), 'not-found', 'readDir of a file');
    },
  },
  {
    name: 'a folder reached through a link is listed as the folder it leads to',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/real/a.md`, bytes('x'));
      if (!(await elsewhere.link(`${folder}/linked`, `${folder}/real`))) return NO_LINKS;
      await shell.markOpened(folder, 'root');
      same((await shell.readDir(`${folder}/linked`)).map((e) => e.path), [`${folder}/real/a.md`], 'its listing');
      same(await shell.realPath(`${folder}/linked`), `${folder}/real`, 'its canonical path');
    },
  },
  {
    name: '`realPath` spells a path as the listings do, with every link followed',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/real/a.md`, bytes('x'));
      await shell.markOpened(folder, 'root');
      same(await shell.realPath(`${folder}/real/a.md`), `${folder}/real/a.md`, 'a plain path');
      same(await shell.realPath(`${folder}/./real/a.md`), `${folder}/real/a.md`, 'a path with a `.`');
      if (!(await elsewhere.link(`${folder}/to-a.md`, `${folder}/real/a.md`))) return NO_LINKS;
      same(await shell.realPath(`${folder}/to-a.md`), `${folder}/real/a.md`, 'a link');
    },
  },
  {
    name: 'a file opened is answered with its name as the disk spells it, and one the disk tells apart by its case is its own file',
    async run({ shell, folder, elsewhere }) {
      const [path, other] = [`${folder}/Notes.md`, `${folder}/NOTES.md`];
      await elsewhere.write(path, bytes('one'));
      same(await shell.markOpened(path), path, 'by its own name');
      const oneName = (await elsewhere.read(other)) !== null;
      if (!oneName) await elsewhere.write(other, bytes('two'));
      same(await shell.markOpened(other), oneName ? path : other, 'by the name in capitals');
      same(await shell.markOpened(folder, 'root'), null, 'a folder');
    },
  },
  {
    name: 'a file that is no picture, no archive and from nowhere says so with null',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.md`, bytes('# plain words\n'));
      await shell.markOpened(`${folder}/a.md`);
      same(await shell.imageSize(`${folder}/a.md`), null, 'imageSize');
      same(await shell.imageFacts(`${folder}/a.md`), null, 'imageFacts');
      same(await shell.listArchive(`${folder}/a.md`), null, 'listArchive');
      same(await shell.fileOrigin(`${folder}/a.md`), null, 'fileOrigin');
    },
  },
  {
    name: 'a picture\'s size and facts are read from its bytes, and only for a file the page has opened',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.gif`, GIF);
      await elsewhere.write(`${folder}/b.gif`, GIF);
      await shell.markOpened(`${folder}/a.gif`);
      await shell.readHead(`${folder}/a.gif`, 100);
      const size = await shell.imageSize(`${folder}/a.gif`);
      same([size?.width, size?.height], [1, 1], 'its size');
      const facts = await shell.imageFacts(`${folder}/a.gif`);
      same([facts?.width, facts?.height], [1, 1], 'its facts');
      same(await shell.imageFacts(`${folder}/b.gif`), null, 'facts of its neighbour');
      await refused(shell.imageSize(`${folder}/b.gif`), 'outside', 'the size of its neighbour');
    },
  },
  {
    name: 'an archive the page has opened is listed and its entries read, whole and by their first bytes; its neighbour is not',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.zip`, zipped('docs/a.md', ODD));
      await elsewhere.write(`${folder}/b.zip`, zipped('docs/a.md', ODD));
      await shell.markOpened(`${folder}/a.zip`);
      await shell.readHead(`${folder}/a.zip`, 100);
      const listing = await shell.listArchive(`${folder}/a.zip`);
      const at = listing?.entries.findIndex((e) => e.path === 'docs/a.md') ?? -1;
      yes(at >= 0, `the entry is not listed: ${shown(listing)}`);
      same(listing!.entries[at]!.size, ODD.length, 'its size');
      same(await shell.readArchiveEntry(`${folder}/a.zip`, at, 'docs/a.md'), ODD, 'the entry');
      await refused(shell.readArchiveEntry(`${folder}/a.zip`, at, 'docs/b.md'), 'invalid', 'an entry by another name');
      const heads = await shell.readArchiveHeads(`${folder}/a.zip`, [{ index: at, name: 'docs/a.md' }, { index: at, name: 'docs/b.md' }], 3);
      same(heads.map((h) => (h.refused === null ? [...h.bytes] : 'refused')), [[...ODD.slice(0, 3)], 'refused'], 'the first bytes of two');
      await refused(shell.listArchive(`${folder}/b.zip`), 'outside', 'its neighbour listed');
      await refused(shell.readArchiveEntry(`${folder}/b.zip`, at, 'docs/a.md'), 'outside', 'an entry of its neighbour');
      await refused(shell.readArchiveHeads(`${folder}/b.zip`, [{ index: at, name: 'docs/a.md' }], 3), 'outside', 'heads of its neighbour');
    },
  },
  {
    name: 'a file has an address for the page only in a folder scoped for it',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.png`, bytes('x'));
      await shell.markOpened(folder, 'root');
      let code = 'ok';
      try {
        shell.assetUrl(`${folder}/a.png`);
      } catch (e) {
        code = (e as { code?: string }).code ?? 'uncoded';
      }
      same(code, 'permission', 'before');
      await shell.allowAssetScope(folder);
      yes(shell.assetUrl(`${folder}/a.png`).length > 0, 'no address after');
    },
  },
  // The explorer.
  {
    name: 'a browsed folder is listed and a file directly in it read on rest; nothing below it, nothing whole, nothing written',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.md`, bytes('12345'));
      await elsewhere.write(`${folder}/docs/deep.md`, bytes('deep'));
      same(await shell.markBrowsed(`${folder}/`), folder, 'its canonical path');
      same((await shell.browseDir(folder)).entries.map((e) => [e.name, e.path, e.isDir]), [['a.md', `${folder}/a.md`, false], ['docs', `${folder}/docs`, true]], 'its entries');
      same(await shell.readRest(`${folder}/a.md`, 3), bytes('123'), 'the first bytes');
      same((await shell.stat(`${folder}/a.md`))?.size, 5, 'a file\'s facts');
      await refused(shell.readRest(`${folder}/docs`, 3), 'invalid', 'a folder read on rest');
      await refused(shell.readRest(`${folder}/docs/deep.md`, 3), 'outside', 'a file one folder down');
      await refused(shell.browseDir(`${folder}/docs`), 'outside', 'the folder below');
      await refused(shell.readFile(`${folder}/a.md`), 'outside', 'the file whole');
      await refused(shell.writeFileAtomic(`${folder}/a.md`, bytes('x')), 'outside', 'a save');
      await refused(shell.writeFileNew(`${folder}/new.md`, bytes('x')), 'outside', 'a new file');
    },
  },
  {
    name: 'a file is not browsed, nor is a folder that is not there',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.md`, bytes('x'));
      await refused(shell.markBrowsed(`${folder}/a.md`), 'invalid', 'a file');
      await refused(shell.markBrowsed(`${folder}/gone`), 'not-found', 'a missing folder');
    },
  },
  {
    name: 'the explorer\'s listing keeps what `readDir` leaves out, and says what each is',
    async run({ shell, folder, elsewhere }) {
      for (const at of ['.env', 'node_modules/x.js', '.cache/x', 'z.md']) await elsewhere.write(`${folder}/${at}`, bytes('x'));
      const links = await elsewhere.link(`${folder}/gone.md`, `${folder}/nowhere.md`);
      await shell.markBrowsed(folder);
      const listed = await shell.browseDir(folder);
      const at = (name: string) => listed.entries.find((e) => e.name === name);
      same([at('.env')?.hidden, at('.cache')?.hidden, at('z.md')?.hidden ?? false], [true, true, false], 'hidden');
      same([at('node_modules')?.leftOut, at('.cache')?.leftOut, at('z.md')?.leftOut ?? null], ['denied', 'dot', null], 'left out of search');
      same(listed.total, listed.entries.length, 'the count');
      if (!links) return NO_LINKS;
      same(at('gone.md')?.link?.leads, 'nowhere', 'a link to nothing');
    },
  },
  {
    name: 'a browsed folder is asked again by its stamp: null while no name in it changed, a new listing once one did, and nothing above it is held',
    async run({ shell, folder, elsewhere }) {
      const dir = `${folder}/up/docs`;
      await elsewhere.write(`${dir}/a.md`, bytes('x'));
      await shell.markBrowsed(dir);
      // A folder that has only just changed has no stamp yet.
      const settled = async (): Promise<string> => {
        for (const until = Date.now() + 15_000; Date.now() < until; await new Promise((done) => setTimeout(done, 250))) {
          const { stamp } = await shell.browseDir(dir);
          if (stamp !== undefined) return stamp;
        }
        throw new Error('a folder left alone never had a stamp');
      };
      const listed = async (known: string): Promise<unknown> => (await shell.browseAgain(dir, known))?.entries.map((e) => e.name) ?? null;
      const first = await settled();
      same(await listed(first), null, 'nothing changed');
      await elsewhere.write(`${dir}/b.md`, bytes('y'));
      same(await listed(first), ['a.md', 'b.md'], 'a file made');
      const second = await settled();
      await elsewhere.rename(`${dir}/b.md`, `${dir}/c.md`);
      same(await listed(second), ['a.md', 'c.md'], 'a file renamed');
      const third = await settled();
      await elsewhere.remove(`${dir}/c.md`);
      same(await listed(third), ['a.md'], 'a file removed');
      const last = await settled();
      await elsewhere.rename(`${folder}/up`, `${folder}/away`);
      await refused(shell.browseAgain(dir, last), 'not-found', 'the folder gone with the one above it');
      await refused(shell.browseAgain(`${folder}/away`, last), 'outside', 'a folder the reader did not browse');
    },
  },
  // Saving over a file.
  {
    name: 'a save puts exactly its bytes at the name and nothing else in the folder',
    async run({ shell, folder, elsewhere }) {
      const path = `${folder}/${ODD_NAME}`;
      await elsewhere.write(path, bytes('before'));
      await shell.markOpened(path);
      const given = ODD.slice();
      await shell.writeFileAtomic(path, given);
      same(await elsewhere.read(path), ODD, 'the file');
      same((await elsewhere.names(folder)).length, 1, 'the names in its folder');
      await shell.writeFileAtomic(path, new Uint8Array());
      same((await elsewhere.read(path))?.length, 0, 'an empty save');
    },
  },
  {
    name: 'a save that says what it expects is written over those bytes and `changed` over any others',
    async run({ shell, folder, elsewhere }) {
      const path = `${folder}/a.md`;
      await elsewhere.write(path, bytes('one'));
      await shell.markOpened(path);
      await shell.writeFileAtomic(path, bytes('two'), bytes('one'));
      same(await elsewhere.read(path), bytes('two'), 'over what it expected');
      for (const theirs of ['six', 'longer']) {
        await elsewhere.write(path, bytes(theirs));
        await refused(shell.writeFileAtomic(path, bytes('mine'), bytes('two')), 'changed', `over ${theirs}`);
        same(await elsewhere.read(path), bytes(theirs), 'their bytes');
      }
      same(await elsewhere.names(folder), ['a.md'], 'the names in its folder');
    },
  },
  {
    name: 'a save that does not say is held to what was last read there: `changed` when another program wrote since',
    async run({ shell, folder, elsewhere }) {
      const path = `${folder}/a.md`;
      await elsewhere.write(path, bytes('one'));
      await shell.markOpened(path);
      await shell.readFile(path);
      await elsewhere.write(path, bytes('theirs'));
      await refused(shell.writeFileAtomic(path, bytes('mine')), 'changed', 'over their write');
      same(await elsewhere.read(path), bytes('theirs'), 'their bytes');
      await refused(shell.writeFileAtomic(path, bytes('mine')), 'changed', 'asked again');
      await shell.readFile(path);
      await shell.writeFileAtomic(path, bytes('mine'));
      same(await elsewhere.read(path), bytes('mine'), 'once their bytes were read');
    },
  },
  {
    name: 'a save is held to the last save too, and a run of saves needs no read between them',
    async run({ shell, folder, elsewhere }) {
      const path = `${folder}/a.md`;
      await elsewhere.write(path, bytes('one'));
      await shell.markOpened(path);
      await shell.readFile(path);
      await shell.writeFileAtomic(path, bytes('two'));
      await shell.writeFileAtomic(path, bytes('three'));
      same(await elsewhere.read(path), bytes('three'), 'after two saves');
      await elsewhere.write(path, bytes('theirs'));
      await refused(shell.writeFileAtomic(path, bytes('four')), 'changed', 'over their write');
    },
  },
  {
    name: 'saves of one file asked for at once are made in turn, none taken for another program\'s',
    async run({ shell, folder, elsewhere }) {
      const path = `${folder}/a.md`;
      await elsewhere.write(path, bytes('one'));
      await shell.markOpened(path);
      await shell.readFile(path);
      await Promise.all(['two', 'three', 'four'].map((s) => shell.writeFileAtomic(path, bytes(s))));
      same(await elsewhere.read(path), bytes('four'), 'the last one asked for');
    },
  },
  {
    name: 'a look, a head and a listing are not a read: a save after one is still held to what was read',
    async run({ shell, folder, elsewhere }) {
      const path = `${folder}/a.md`;
      await elsewhere.write(path, bytes('one'));
      await shell.markOpened(path);
      await shell.readFile(path);
      await elsewhere.write(path, bytes('theirs'));
      await shell.peekFile(path);
      await shell.readHead(path, 100);
      await shell.readRest(path, 100);
      await shell.readDir(folder);
      await refused(shell.writeFileAtomic(path, bytes('mine')), 'changed', 'the save');
      shell.recordRead(path, bytes('theirs'));
      await shell.writeFileAtomic(path, bytes('mine'));
      same(await elsewhere.read(path), bytes('mine'), 'once the app says it took them');
    },
  },
  {
    name: 'a file never read, or let go of, is saved over as it stands',
    async run({ shell, folder, elsewhere }) {
      const path = `${folder}/a.md`;
      await elsewhere.write(path, bytes('one'));
      await shell.markOpened(path);
      await shell.writeFileAtomic(path, bytes('two'));
      const letGo = shell.forgetRead(path);
      await elsewhere.write(path, bytes('theirs'));
      letGo();
      await shell.writeFileAtomic(path, bytes('three'));
      same(await elsewhere.read(path), bytes('three'), 'the file');
      const late = shell.forgetRead(path);
      await shell.readFile(path);
      late();
      await elsewhere.write(path, bytes('theirs'));
      await refused(shell.writeFileAtomic(path, bytes('four')), 'changed', 'a file read again since it was let go of');
    },
  },
  {
    name: 'a file that is gone is made again by a save, whatever the save expected',
    async run({ shell, folder, elsewhere }) {
      const path = `${folder}/a.md`;
      await elsewhere.write(path, bytes('one'));
      await shell.markOpened(path);
      await shell.readFile(path);
      await elsewhere.remove(path);
      await shell.writeFileAtomic(path, bytes('two'), bytes('one'));
      same(await elsewhere.read(path), bytes('two'), 'the file');
    },
  },
  {
    name: 'a save over a folder is refused and leaves it as it was',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/notes.md/inside.md`, bytes('x'));
      await shell.markOpened(`${folder}/notes.md`);
      await refused(shell.writeFileAtomic(`${folder}/notes.md`, bytes('y')), 'permission', 'the save');
      same(await elsewhere.names(`${folder}/notes.md`), ['inside.md'], 'the folder');
    },
  },
  {
    name: 'a write into a folder that is not there is `not-found` and makes no folder',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.md`, bytes('x'));
      await shell.markOpened(`${folder}/gone/a.md`);
      await refused(shell.writeFileAtomic(`${folder}/gone/a.md`, bytes('y')), 'not-found', 'a save');
      await refused(shell.writeFileNew(`${folder}/gone/a.md`, bytes('y')), 'not-found', 'a new file');
      same(await elsewhere.names(folder), ['a.md'], 'the names in the folder above');
    },
  },
  {
    name: 'Marxy\'s own folder is read and written without being opened, and a folder missing in it is made',
    async run({ shell, own, elsewhere }) {
      await shell.writeFileAtomic(`${own}/state.json`, bytes('{}'));
      same(await shell.readFile(`${own}/state.json`), bytes('{}'), 'a file in it');
      same(await ended(shell.readFile(`${own}/looks/mine.toml`)), 'not-found', 'a file in a folder it does not have yet');
      await shell.writeFileAtomic(`${own}/looks/mine.toml`, bytes('a'));
      await shell.writeFileNew(`${own}/deep/er/new.toml`, bytes('b'));
      same(await elsewhere.read(`${own}/looks/mine.toml`), bytes('a'), 'a save into a new folder');
      same(await elsewhere.read(`${own}/deep/er/new.toml`), bytes('b'), 'a new file two folders down');
    },
  },
  // Making a file.
  {
    name: 'a new file is made with exactly its bytes beside an opened one, and nothing else with it',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.md`, bytes('x'));
      await shell.markOpened(`${folder}/a.md`);
      await shell.writeFileNew(`${folder}/${ODD_NAME}`, ODD);
      same(await elsewhere.read(`${folder}/${ODD_NAME}`), ODD, 'the file');
      same([...(await elsewhere.names(folder))].sort(), ['a.md', ODD_NAME].sort(), 'the names in its folder');
    },
  },
  {
    name: 'a new file never replaces: a file, a folder and a link at the name are `exists` and keep what they were',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.md`, bytes('x'));
      await elsewhere.write(`${folder}/taken`, bytes('theirs'));
      await elsewhere.write(`${folder}/dir/inside.md`, bytes('x'));
      const links = (await elsewhere.link(`${folder}/link`, `${folder}/taken`)) && (await elsewhere.link(`${folder}/dangling`, `${folder}/nowhere`));
      await shell.markOpened(`${folder}/a.md`);
      const before = [...(await elsewhere.names(folder))].sort();
      await refused(shell.writeFileNew(`${folder}/taken`, bytes('mine')), 'exists', 'over a file');
      await refused(shell.writeFileNew(`${folder}/dir`, bytes('mine')), 'exists', 'over a folder');
      if (links) {
        await refused(shell.writeFileNew(`${folder}/link`, bytes('mine')), 'exists', 'over a link');
        await refused(shell.writeFileNew(`${folder}/dangling`, bytes('mine')), 'exists', 'over a link to nothing');
      }
      same(await elsewhere.read(`${folder}/taken`), bytes('theirs'), 'their file');
      same([...(await elsewhere.names(folder))].sort(), before, 'the names in the folder');
      if (!links) return `only the file and the folder: ${NO_LINKS}`;
    },
  },
  {
    name: 'of two new files asked for at once under one name, one is made and the other is `exists`',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.md`, bytes('x'));
      await shell.markOpened(`${folder}/a.md`);
      const how = await Promise.all(['one', 'two'].map((s) => ended(shell.writeFileNew(`${folder}/new.md`, bytes(s)))));
      same([...how].sort(), ['exists', 'ok'], 'how they ended');
      same(await elsewhere.read(`${folder}/new.md`), bytes(how[0] === 'ok' ? 'one' : 'two'), 'the file');
    },
  },
  // Watching.
  {
    name: 'a watched folder says which of its own files was made, changed, renamed and removed',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.md`, bytes('x'));
      await shell.markOpened(`${folder}/a.md`);
      const ear = hearing();
      const watch = await shell.watch(folder, ear.on);
      try {
        same(ear.heard, [], 'before anything happened');
        await elsewhere.write(`${folder}/new.md`, bytes('new'));
        await ear.until('the new file', (e) => e.kind === 'created' && e.path === `${folder}/new.md`);
        await elsewhere.write(`${folder}/a.md`, bytes('longer than it was'));
        await ear.until('the change', (e) => e.kind === 'modified' && e.path === `${folder}/a.md`);
        await elsewhere.rename(`${folder}/new.md`, `${folder}/named.md`);
        await ear.until('the rename', (e) => e.kind === 'renamed' && e.path === `${folder}/new.md` && e.to === `${folder}/named.md`);
        await elsewhere.remove(`${folder}/named.md`);
        await ear.until('the removal', (e) => e.kind === 'removed' && e.path === `${folder}/named.md`);
      } finally {
        watch.close();
      }
    },
  },
  {
    name: 'a watched folder hears a change to a document linked in it',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/real/doc.md`, bytes('one'));
      await elsewhere.write(`${folder}/here/a.md`, bytes('x'));
      if (!(await elsewhere.link(`${folder}/here/link.md`, `${folder}/real/doc.md`))) return NO_LINKS;
      await shell.markOpened(folder, 'root');
      const ear = hearing();
      const watch = await shell.watch(`${folder}/here`, ear.on);
      try {
        await elsewhere.write(`${folder}/real/doc.md`, bytes('longer than it was'));
        // Named by the link, or by where the document is: the systems differ, and either is the file the page shows.
        await ear.until('the change', (e) => e.kind === 'modified' && (e.path === `${folder}/real/doc.md` || e.path === `${folder}/here/link.md`));
      } finally {
        watch.close();
      }
    },
  },
  {
    name: 'a folder watched through a link names its files as it was asked for, beside a watch that asked by its own name',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/real/a.md`, bytes('x'));
      if (!(await elsewhere.link(`${folder}/linked`, `${folder}/real`))) return NO_LINKS;
      await shell.markOpened(folder, 'root');
      const [flat, tree, own] = [hearing(), hearing(), hearing()];
      const watches = [
        await shell.watch(`${folder}/real`, own.on),
        await shell.watch(`${folder}/linked`, flat.on),
        await shell.watch(`${folder}/linked`, tree.on, { recursive: true }),
      ];
      try {
        // An editor's save: written beside the file, then renamed over it.
        await elsewhere.write(`${folder}/real/a.md.tmp`, bytes('longer than it was'));
        for (const [ear, at] of [[flat, 'linked'], [tree, 'linked'], [own, 'real']] as const) {
          await ear.until(`the file beside it, in ${at}`, (e) => e.kind === 'created' && e.path === `${folder}/${at}/a.md.tmp`);
        }
        await elsewhere.rename(`${folder}/real/a.md.tmp`, `${folder}/real/a.md`);
        for (const [ear, at] of [[flat, 'linked'], [tree, 'linked'], [own, 'real']] as const) {
          await ear.until(`the save, in ${at}`, (e) => names(e, `${folder}/${at}/a.md`));
          same(ear.heard.filter((e) => ![e.path, e.to ?? e.path].every((p) => p.startsWith(`${folder}/${at}/`))), [], `what ${at} was called besides`);
        }
      } finally {
        for (const watch of watches) watch.close();
      }
    },
  },
  {
    name: 'a watched folder says nothing of a folder in it or of one beside it',
    async run({ shell, folder, elsewhere }) {
      for (const at of ['here/a.md', 'here/below/b.md', 'beside/c.md', 'here2/d.md']) await elsewhere.write(`${folder}/${at}`, bytes('x'));
      await shell.markOpened(folder, 'root');
      const ear = hearing();
      const others = hearing();
      const watch = await shell.watch(`${folder}/here`, ear.on);
      const tree = await shell.watch(folder, others.on, { recursive: true });
      try {
        for (const at of ['here/below/b.md', 'beside/c.md', 'here2/d.md']) {
          await elsewhere.write(`${folder}/${at}`, bytes('changed'));
          await others.until(`the change of ${at}`, (e) => names(e, `${folder}/${at}`));
        }
        await elsewhere.write(`${folder}/here/a.md`, bytes('changed'));
        await ear.until('its own file', (e) => names(e, `${folder}/here/a.md`));
        same(ear.heard.filter((e) => !names(e, `${folder}/here/a.md`)), [], 'what else it said');
      } finally {
        watch.close();
        tree.close();
      }
    },
  },
  {
    name: 'a tree watch hears every folder but those of tools and those it was told to leave out, until told again',
    async run({ shell, folder, elsewhere }) {
      for (const at of ['a/deep/er/a.md', 'node_modules/x.js', 'left/b.md']) await elsewhere.write(`${folder}/${at}`, bytes('x'));
      await shell.markOpened(folder, 'root');
      const ear = hearing();
      const watch = await shell.watch(folder, ear.on, { recursive: true, ignore: [`${folder}/left`] });
      try {
        await elsewhere.write(`${folder}/node_modules/x.js`, bytes('changed'));
        await elsewhere.write(`${folder}/left/b.md`, bytes('changed'));
        await elsewhere.write(`${folder}/a/deep/er/a.md`, bytes('changed'));
        await ear.until('the deep file', (e) => names(e, `${folder}/a/deep/er/a.md`));
        same(ear.heard.filter((e) => !names(e, `${folder}/a/deep/er/a.md`)), [], 'what else it said');
        yes(watch.setIgnore !== undefined, 'the folders it leaves out cannot be changed');
        await watch.setIgnore!([]);
        await ear.until('the file in the folder no longer left out', (e) => e.kind === 'created' && e.path === `${folder}/left/b.md`);
        await elsewhere.write(`${folder}/left/b.md`, bytes('changed once more'));
        await ear.until('its change', (e) => e.kind === 'modified' && e.path === `${folder}/left/b.md`);
      } finally {
        watch.close();
      }
    },
  },
  {
    name: 'a closed watch says nothing more, and another of the same folder goes on',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.md`, bytes('x'));
      await shell.markOpened(`${folder}/a.md`);
      const [closed, open] = [hearing(), hearing()];
      const first = await shell.watch(folder, closed.on);
      const second = await shell.watch(folder, open.on);
      try {
        first.close();
        const before = closed.heard.length;
        await elsewhere.write(`${folder}/a.md`, bytes('changed'));
        await open.until('the change', (e) => names(e, `${folder}/a.md`));
        same(closed.heard.length, before, 'what the closed one said since');
      } finally {
        second.close();
      }
    },
  },
  {
    name: 'a folder that is not there is not watched',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.md`, bytes('x'));
      await shell.markOpened(folder, 'root');
      yes((await ended(shell.watch(`${folder}/gone`, () => {}))) !== 'ok', 'a flat watch opened');
      yes((await ended(shell.watch(`${folder}/gone`, () => {}, { recursive: true }))) !== 'ok', 'a tree watch opened');
    },
  },
  // Searching.
  {
    name: 'a search reads only the paths it was given inside its folders, in the order given, and says where each match is',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/in/b.md`, bytes('\xef\xbb\xbfone\r\nthe Needle here\r\n'));
      await elsewhere.write(`${folder}/in/a.md`, bytes('needle\nNEEDLE'));
      await elsewhere.write(`${folder}/in/unasked.md`, bytes('needle'));
      await elsewhere.write(`${folder}/out/c.md`, bytes('needle'));
      await shell.markOpened(`${folder}/in`, 'root');
      const paths = [`${folder}/in/b.md`, `${folder}/out/c.md`, `${folder}/in/a.md`];
      const small = await shell.searchContent(paths, 'needle', { roots: [`${folder}/in`] });
      same(small.hits.map((h) => [h.path, h.line, h.byteOffset]), [[`${folder}/in/b.md`, 2, 12], [`${folder}/in/a.md`, 1, 0], [`${folder}/in/a.md`, 2, 7]], 'in any case');
      const exact = await shell.searchContent(paths, 'Needle', { roots: [`${folder}/in`] });
      same(exact.hits.map((h) => [h.path, h.preview.slice(h.matchStart, h.matchEnd)]), [[`${folder}/in/b.md`, 'Needle']], 'in its own case');
      const capped = await shell.searchContent(paths, 'needle', { roots: [`${folder}/in`], limit: 1 });
      same([capped.hits.length, capped.truncated], [1, true], 'stopped at its limit');
    },
  },
  {
    name: 'a search that is called off rejects as an `AbortError`',
    async run({ shell, folder, elsewhere }) {
      await elsewhere.write(`${folder}/a.md`, bytes('needle'));
      await shell.markOpened(folder, 'root');
      const off = new AbortController();
      off.abort();
      const error = await shell.searchContent([`${folder}/a.md`], 'needle', { roots: [folder], signal: off.signal }).then(() => null, (e: Error) => e);
      same(error?.name, 'AbortError', 'how it ended');
    },
  },
];

/** One case over one host, given up on after `ms`: a promise that is never answered is a broken one. */
export async function keeps(promised: Promised, host: SuiteHost, ms = 60_000): Promise<string | void> {
  let late: ReturnType<typeof setTimeout> | undefined;
  const never = new Promise<never>((_, reject) => {
    late = setTimeout(() => reject(new Error(`no answer in ${ms / 1000} s`)), ms);
  });
  try {
    return await Promise.race([promised.run(host), never]);
  } finally {
    clearTimeout(late);
  }
}
