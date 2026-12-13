// The column page's model: which folders its columns hold for an address, a listing's rows, widths and facts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BrowseEntry, ComputerVolume } from '@marxy/shell-api';
import {
  chainOf, computerRows, COLUMN_MAX, COLUMN_MIN, crumbsOf, cutWords, factsOf, fitWidth, listingRows, opensColumn, plainPath, rootOf,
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

test('a listing is in the folder page’s order, hidden names are left out until asked for, and left-out folders are dim', () => {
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
