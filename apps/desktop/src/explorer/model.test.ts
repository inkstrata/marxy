// The column page's model: which folders its columns hold for an address, a listing's rows, widths and facts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BrowseEntry, ComputerVolume } from '@marxy/shell-api';
import {
  chainOf, completed, completionOf, jumpTo, parentOf, readTyped, computerRows, COLUMN_MAX, COLUMN_MIN, crumbsOf, cutWords, factsOf, fitWidth, glanceLine, glances, headOf, listingRows, looksItself, nearestListed, pickedEntry, placeIn, readsHead, opensColumn, plainPath, rootOf, sameListing, stampTells,
} from './model.ts';

const GB = 1_000_000_000;
const volume = (path: string, label: string): ComputerVolume => ({ path, label, kind: 'local', total: 10 * GB, free: 4 * GB });
const win = [volume('C:/', 'Windows (C:)'), volume('D:/', 'Data (D:)')];
const mac = [volume('/', 'Macintosh HD'), volume('/Volumes/Backup', 'Backup')];

const entry = (path: string, o: Partial<BrowseEntry> = {}): BrowseEntry => ({ path, name: path.slice(path.lastIndexOf('/') + 1), isDir: false, size: 10, mtimeMs: 0, ...o });

test('a path is held with forward slashes and no trailing one but a root’s', () => {
  assert.equal(plainPath('C:\\Users\\ada\\'), 'C:/Users/ada');
  assert.equal(plainPath('C:\\'), 'C:/');
  assert.equal(plainPath('/'), '/');
  assert.equal(plainPath('/a/b/'), '/a/b');
});

test('a lower-case drive letter finds its volume and its columns', () => {
  assert.equal(plainPath('c:\\Users\\ada'), 'C:/Users/ada');
  assert.equal(rootOf('c:/Users', win), 'C:/');
  assert.deepEqual(chainOf('c:/Users/ada', win), ['C:/', 'C:/Users', 'C:/Users/ada']);
  assert.deepEqual(chainOf('d:\\', win), ['D:/']);
});

test('the columns for a folder run from the volume root that holds it', () => {
  assert.deepEqual(chainOf('C:/Users/ada/Docs', win), ['C:/', 'C:/Users', 'C:/Users/ada', 'C:/Users/ada/Docs']);
  assert.deepEqual(chainOf('D:/', win), ['D:/']);
  assert.deepEqual(chainOf('/Users/ada', mac), ['/', '/Users', '/Users/ada']);
  assert.deepEqual(chainOf('/Volumes/Backup/2026', mac), ['/Volumes/Backup', '/Volumes/Backup/2026']);
  assert.equal(rootOf('/Volumes/BackupTwo/x', mac), '/', 'a volume whose name only starts the same does not hold it');
  assert.equal(rootOf('E:/x', win), null, 'a drive the list does not know holds nothing');
  assert.equal(chainOf('E:/x', win), null);
  assert.equal(chainOf('/home/deck', []), null, 'no root, no columns');
});

test('an address that is not an absolute path under a root of the computer draws no columns', () => {
  for (const bad of ['\\\\server\\share\\x', '//server/share/x', '\\\\?\\C:\\x', '//?/C:/x', 'rel/a', 'a', 'C:x', '/Users/../etc', 'C:/Users/./ada', '%2e%2e/%2fetc']) {
    assert.equal(chainOf(bad, [...win, ...mac]), null, bad);
  }
});

test('a backslash is part of a name outside Windows', () => {
  assert.equal(plainPath('/Users/ada/a\\b'), '/Users/ada/a\\b');
  assert.deepEqual(chainOf('/Users/ada/a\\b', mac), ['/', '/Users', '/Users/ada', '/Users/ada/a\\b']);
});

test('This computer lists Home, then each volume, and every one of them opens a column', () => {
  const rows = computerRows({ home: 'C:\\Users\\ada', volumes: win });
  assert.deepEqual(rows.map((r) => [r.name, r.kind, r.key]), [['Home', 'home', 'home:C:/Users/ada'], ['Windows (C:)', 'volume', 'C:/'], ['Data (D:)', 'volume', 'D:/']]);
  assert.ok(rows.every(opensColumn));
});

test('a listing is in the folder order, hidden names are left out until asked for, and left-out folders are dim', () => {
  const listing = {
    total: 5,
    entries: [entry('/d/b.md'), entry('/d/a.md'), entry('/d/.git', { isDir: true, hidden: true, leftOut: 'dot' }), entry('/d/node_modules', { isDir: true, leftOut: 'denied' }), entry('/d/img10.png')],
  };
  assert.deepEqual(listingRows(listing, false).map((r) => r.name), ['node_modules', 'a.md', 'b.md', 'img10.png']);
  const all = listingRows(listing, true);
  assert.deepEqual(all.map((r) => r.name), ['.git', 'node_modules', 'a.md', 'b.md', 'img10.png']);
  assert.deepEqual(all.filter((r) => r.dim).map((r) => r.name), ['.git', 'node_modules']);
});

test('a column fits its names between 180 and 320 px, and a cut listing says how much it shows', () => {
  assert.equal(fitWidth(10), COLUMN_MIN);
  assert.equal(fitWidth(5000), COLUMN_MAX);
  assert.ok(fitWidth(150) > COLUMN_MIN && fitWidth(150) < COLUMN_MAX);
  assert.equal(cutWords({ entries: [entry('/a')], total: 1 }), null);
  assert.equal(cutWords({ entries: new Array(100_000).fill(entry('/a')), total: 100_050 }), 'the first 100,000 of 100,050');
});

test('the crumbs hold the whole path, each with the address that opens it', () => {
  assert.deepEqual(crumbsOf(['C:/', 'C:/Users', 'C:/Users/ada'], win), [
    { label: 'This computer', address: 'marxy:files' },
    { label: 'C:/', address: 'marxy:files:C:/' },
    { label: 'Users', address: 'marxy:files:C:/Users' },
    { label: 'ada', address: 'marxy:files:C:/Users/ada' },
  ]);
});

test('the facts say what the listing knows, and a volume says how full it is', () => {
  const md = listingRows({ total: 1, entries: [entry('/notes/a.md', { size: 2048, link: { to: '/x/a.md', leads: 'file' } })] }, false)[0]!;
  const f = factsOf(md, ['/notes']);
  assert.equal(f.title, 'a.md');
  assert.deepEqual(f.facts.map((x) => x.label), ['Kind', 'Size', 'Place', 'Link']);
  assert.equal(f.facts.find((x) => x.label === 'Kind')!.value, 'Markdown');
  assert.equal(f.facts.find((x) => x.label === 'Place')!.value, 'notes');
  const vol = computerRows({ volumes: win })[0]!;
  assert.match(factsOf(vol, []).facts.map((x) => x.value).join(' '), /4\.\d MB|free of/);
  const denied = listingRows({ total: 1, entries: [entry('/p/x', { noAccess: true })] }, false)[0]!;
  assert.match(factsOf(denied, []).facts[0]!.value, /No access/);
});

test('the head is the first lines of text, cut at a screen, and nothing for bytes that are not text', () => {
  const enc = new TextEncoder();
  assert.equal(headOf('/a/b.txt', enc.encode('one\r\ntwo\n')), 'one\ntwo');
  assert.equal(headOf('/a/b.txt', enc.encode(Array.from({ length: 40 }, (_, i) => `l${i}`).join('\n')))?.split('\n').length, 14);
  assert.ok((headOf('/a/b.txt', enc.encode('x'.repeat(5000)))?.length ?? 0) <= 700);
  assert.equal(headOf('/a/b.txt', new Uint8Array([97, 0, 98])), null);
  assert.equal(headOf('/a/b.txt', enc.encode('  \n\n')), null);
  assert.equal(headOf('/a/b.txt', enc.encode('caf\u00e9').slice(0, 4)), 'caf');
});

test('only a text file that is here and not empty is read for its head', () => {
  const row = (path: string, o: Partial<BrowseEntry> = {}) => ({ key: path, name: path, path, kind: 'file' as const, dim: false, entry: entry(path, o) });
  assert.equal(readsHead(row('/a/b.txt')), true);
  assert.equal(readsHead(row('/a/b.md')), true);
  assert.equal(readsHead(row('/a/b.png')), false);
  assert.equal(readsHead(row('/a/b.txt', { onlineOnly: true })), false);
  assert.equal(readsHead(row('/a/b.txt', { size: 0 })), false);
  assert.equal(readsHead(row('/a', { isDir: true })), false);
});

test('a file kept online says so in its facts', () => {
  const r = { key: '/a/b.txt', name: 'b.txt', path: '/a/b.txt', kind: 'file' as const, dim: false, entry: entry('/a/b.txt', { onlineOnly: true }) };
  assert.ok(factsOf(r, []).facts.some((f) => f.label === 'Online'));
});

test('the head skips leading blank lines and reads UTF-16 text', () => {
  const enc = new TextEncoder();
  assert.equal(headOf('/a/b.txt', enc.encode(`${'\n'.repeat(20)}hello\nthere`)), 'hello\nthere');
  const utf16 = new Uint8Array([0xff, 0xfe, ...[...'hi\nyou'].flatMap((c) => [c.charCodeAt(0), 0])]);
  assert.equal(headOf('/a/u.txt', utf16), 'hi\nyou');
});

test('the glance line says what the file reads as, how big and when, and that it is kept online', () => {
  const row = (path: string, o: Partial<BrowseEntry> = {}) => ({ key: path, name: path, path, kind: 'file' as const, dim: false, entry: entry(path, o) });
  const line = glanceLine(row('/a/b.md', { size: 2048, mtimeMs: Date.UTC(2026, 11, 1) }));
  assert.match(line, /2\.0 KB/);
  assert.ok(line.split(' · ').length >= 3, line);
  assert.match(glanceLine(row('/a/b.md', { onlineOnly: true })), /kept online$/);
});

test('only a file is glanced at, not a folder, a drive or an entry the system would not describe', () => {
  const file = { key: '/a/b.md', name: 'b.md', path: '/a/b.md', kind: 'file' as const, dim: false, entry: entry('/a/b.md') };
  assert.equal(glances(file), true);
  assert.equal(glances({ ...file, kind: 'folder' as const, entry: entry('/a/b', { isDir: true }) }), false);
  assert.equal(glances({ ...file, kind: 'noaccess' as const }), false);
  assert.equal(glances({ ...file, kind: 'volume' as const, entry: undefined }), false);
});

// ---- what the head's field is given ----
const HOME = 'C:/Users/ada';

test('a name with no separator is a name, and a drive path or a home path is a path', () => {
  assert.deepEqual(readTyped('notes', HOME), { kind: 'name', name: 'notes' });
  assert.deepEqual(readTyped('  ~notes ', HOME), { kind: 'name', name: '~notes' });
  assert.deepEqual(readTyped('C:\\Users\\ada\\Documents\\', HOME), { kind: 'path', path: 'C:/Users/ada/Documents' });
  assert.deepEqual(readTyped('c:/users//ada///', HOME), { kind: 'path', path: 'C:/users/ada' });
  assert.deepEqual(readTyped('"D:\\Data"', HOME), { kind: 'path', path: 'D:/Data' });
  assert.deepEqual(readTyped('/Users/ada/', '/Users/ada'), { kind: 'path', path: '/Users/ada' });
});

test('~ is home only at the start, and only as the whole or before a separator', () => {
  assert.deepEqual(readTyped('~', HOME), { kind: 'path', path: HOME });
  assert.deepEqual(readTyped('~/Documents', HOME), { kind: 'path', path: `${HOME}/Documents` });
  assert.deepEqual(readTyped('~\\Documents', HOME), { kind: 'path', path: `${HOME}/Documents` });
  assert.equal(readTyped('C:/a/~/b', HOME).kind, 'path');
  assert.deepEqual(readTyped('C:/a/~/b', HOME), { kind: 'path', path: 'C:/a/~/b' });
  assert.equal(readTyped('~ada/x', HOME).kind, 'refused');
  assert.equal(readTyped('~', undefined).kind, 'refused');
});

test('hostile paths are refused: a share, \\\\?\\, a drive-relative path, . and .., a stream, a relative path, control characters', () => {
  for (const bad of ['\\\\server\\share', '//server/share', '\\\\?\\C:\\Windows', '\\\\.\\COM1', 'C:foo', 'C:', 'C:\\a\\..\\b', 'C:/a/./b', '/a/../etc', 'C:\\a:stream', 'sub/dir', '..\\x', '.', '..', 'a\u0000b', '', '   ']) {
    assert.equal(readTyped(bad, HOME).kind, 'refused', JSON.stringify(bad));
  }
});

test('completion names the folder to list and the start of the name, and a stem completes to its folder', () => {
  assert.deepEqual(completionOf('C:\\Users\\ad', HOME), { dir: 'C:/Users', stem: 'ad', head: 'C:\\Users\\' });
  assert.deepEqual(completionOf('~/Doc', HOME), { dir: `${HOME}`, stem: 'Doc', head: '~/' });
  assert.deepEqual(completionOf('~', HOME), { dir: HOME, stem: '', head: '~/' });
  assert.equal(completionOf('notes', HOME), null);
  assert.equal(completionOf('\\\\srv\\sh', HOME), null);
  assert.equal(completionOf('C:/a/../b', HOME), null);
  const c = completionOf('C:/Users/ad', HOME)!;
  assert.deepEqual(completed(c, ['Public', 'ada', 'Adam']), { text: 'C:/Users/ada', matches: 2 }, 'two that match: what they share');
  assert.deepEqual(completed(c, ['Public', 'ada']), { text: 'C:/Users/ada/', matches: 1 });
  assert.equal(completed(completionOf('/a/Do', undefined)!, ['Documents', 'Downloads', 'x']), null, 'two that share no more than was typed');
  assert.deepEqual(completed(completionOf('/a/Do', undefined)!, ['Documents', 'Docs']), { text: '/a/Doc', matches: 2 });
  assert.equal(completed(completionOf('/a/Zz', undefined)!, ['Documents']), null);
});

test('a typed name jumps to the row named exactly, else the first that starts with it, ignoring case', () => {
  const rows = ['alpha', 'Beta', 'beta2', 'BETA'].map((name) => ({ key: name, path: `/${name}`, name, kind: 'file' as const, dim: false }));
  assert.equal(jumpTo(rows, 'be')?.name, 'Beta');
  assert.equal(jumpTo(rows, 'BETA2')?.name, 'beta2');
  assert.equal(jumpTo(rows, 'beta')?.name, 'Beta');
  assert.equal(jumpTo(rows, 'zeta'), undefined);
});

test('the folder that holds a path, and nothing for a root', () => {
  assert.equal(parentOf('C:/Users/ada'), 'C:/Users');
  assert.equal(parentOf('C:/Users'), 'C:/');
  assert.equal(parentOf('C:/'), null);
  assert.equal(parentOf('/Users'), '/');
  assert.equal(parentOf('/'), null);
});

test('repeated separators after a drive fold to one, so C:// and C:\\\\ are the drive’s root', () => {
  assert.equal(plainPath('C://'), 'C:/');
  assert.equal(plainPath('C:\\\\'), 'C:/');
  assert.equal(plainPath('c:\\\\Users\\\\ada\\\\'), 'C:/Users/ada');
  assert.deepEqual(readTyped('C://', HOME), { kind: 'path', path: 'C:/' });
  assert.deepEqual(readTyped('C:\\\\', HOME), { kind: 'path', path: 'C:/' });
  assert.deepEqual(readTyped('C:\\\\Users//ada', HOME), { kind: 'path', path: 'C:/Users/ada' });
  // A path that is not a drive's keeps its spelling here: only the shell says what it is.
  assert.equal(plainPath('/a//b'), '/a//b');
});

test('a picked name is matched exactly, else by the one entry that is it in another case', () => {
  const two = [entry('/a/readme.md'), entry('/a/Readme.md')];
  assert.equal(pickedEntry(two, 'Readme.md')?.path, '/a/Readme.md');
  assert.equal(pickedEntry(two, 'README.md'), undefined, 'two in another case: no guess');
  assert.equal(pickedEntry([entry('/a/.Env', { hidden: true }), entry('/a/b')], '.env')?.path, '/a/.Env');
  assert.equal(pickedEntry(two, 'other.md'), undefined);
});

test('a cursor whose row left the list goes to the next row below, else above', () => {
  const rows = listingRows({ entries: ['a', 'b', 'c', 'd'].map((n) => entry(`/x/${n}`)), total: 4 }, true);
  const [a, , , d] = rows;
  assert.equal(nearestListed(rows, [a!, d!], '/x/b')?.key, '/x/d');
  assert.equal(nearestListed(rows, [a!], '/x/c')?.key, '/x/a');
  assert.equal(nearestListed(rows, [], '/x/b'), undefined);
});

test('a folder listed again reads the same only when every name says the same of itself', () => {
  const link = { to: '/y', leads: 'folder' } as const;
  const was = { entries: [entry('/x/a'), entry('/x/b', { link })], total: 2, stamp: '1' };
  assert.equal(sameListing(was, { ...was, entries: [entry('/x/a'), entry('/x/b', { link: { ...link } })], stamp: '2' }), true, 'the stamp is not part of it');
  assert.equal(sameListing(was, { ...was, total: 3 }), false);
  assert.equal(sameListing(was, { ...was, entries: [was.entries[0]!, entry('/x/c', { link })] }), false);
  for (const o of [{ size: 11 }, { mtimeMs: 1 }, { isDir: true }, { hidden: true }, { leftOut: 'dot' }, { noAccess: true }, { onlineOnly: true }, { link }] as Partial<BrowseEntry>[]) {
    assert.equal(sameListing(was, { ...was, entries: [entry('/x/a', o), was.entries[1]!] }), false, JSON.stringify(o));
  }
});

test('a row is found again by name, and where one is gone the next still listed stands in its place', () => {
  const rows = listingRows({ entries: ['a', 'b', 'c', 'd'].map((n) => entry(`/x/${n}`)), total: 4 }, true);
  const [a, b, , d] = rows;
  const made = listingRows({ entries: [entry('/x/0')], total: 1 }, true)[0]!;
  assert.equal(placeIn(rows, [made, a!, b!, d!], 1), 2, 'b, one further down');
  assert.equal(placeIn(rows, [made, a!, b!, d!], 2), 3, 'c is gone: d');
  assert.equal(placeIn(rows, [a!], 2), 1, 'nothing below is left: the end');
  assert.equal(placeIn([], [a!, b!], 0), 2);
});

test('the page looks again by itself at a disk of this computer, never at a network volume or a disc', () => {
  const vols: ComputerVolume[] = [volume('C:/', 'C'), { ...volume('F:/', 'Card'), kind: 'removable' }, { ...volume('Z:/', 'Share'), kind: 'network' }, { ...volume('E:/', 'Disc'), kind: 'disc' }];
  const listing = { entries: [], total: 0 };
  assert.deepEqual(['C:/a', 'F:/', 'Z:/', 'Z:/a/b', 'E:/a'].map((d) => looksItself(d, listing, vols)), [true, true, false, false, false]);
  assert.deepEqual(['C:/a', 'F:/', 'F:/a'].map((d) => stampTells(d, vols)), [true, false, false], 'a stick may keep no time for its folders');
  assert.equal(looksItself('C:/a', { ...listing, network: true }, vols), false, 'a folder of a local disk that the shell says is on the network');
});
