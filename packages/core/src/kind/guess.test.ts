import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAME_GUESSES } from './guess-table.ts';
import { containerOf, guessLines, guessTable, guessVerdict, judgeName, nameGuessOf } from './guess.ts';
import { nameTypeOf } from './registry.ts';

test('every entry names its kind, its program and a source that is a web address', () => {
  assert.ok(NAME_GUESSES.length >= 150, `only ${NAME_GUESSES.length} entries`);
  for (const g of NAME_GUESSES) {
    assert.match(g.ext, /^[a-z0-9]+$/, g.ext);
    assert.ok(g.kind.trim() && g.app.trim(), g.ext);
    assert.match(g.source, /^https:\/\/[^\s]+$/, `${g.ext} has no source`);
    assert.ok(['high', 'medium', 'low'].includes(g.confidence), g.ext);
  }
});

test('the table names nothing the registry already has a row for', () => {
  const owned = [...new Set(NAME_GUESSES.map((g) => g.ext))].filter((x) => nameTypeOf(`/r/file.${x}`));
  assert.deepEqual(owned, []);
});

test('no entry repeats another kind of the same extension', () => {
  const seen = new Set<string>();
  for (const g of NAME_GUESSES) {
    const key = `${g.ext}/${g.kind}`;
    assert.ok(!seen.has(key), `${key} twice`);
    seen.add(key);
  }
});

test('a name several formats share lists every one of them, and says one of', async () => {
  const shared = ['dat', 'dmp', 'pak', 'asset', 'prt', 'pkg', 'sav', '3ds', 'mdf', 'ase', 'par', 'mod', 'pdb', 'bak', 'key'];
  const table = await guessTable();
  for (const ext of shared) assert.ok((table.get(ext)?.length ?? 0) >= 2, `${ext} lists fewer than two formats`);
  const g = (await nameGuessOf('/r/winmail.dat'))!;
  assert.equal(g.candidates.length, table.get('dat')!.length);
  assert.equal(guessVerdict(g), 'One of several kinds');
  const lines = guessLines(g);
  assert.equal(lines.length, g.candidates.length + 1);
  assert.match(lines[0]!, /\.dat, which more than one format uses/);
});

test('a lone guess says probably, and a name the registry knows or the table lacks says nothing', async () => {
  assert.equal(guessVerdict((await nameGuessOf('/r/art/logo.sketch'))!), 'Probably a Sketch design file');
  assert.equal(guessVerdict((await nameGuessOf('/r/vm/disk.vmdk'))!), 'Probably a VMware virtual disk');
  assert.equal(await nameGuessOf('/r/vm/disk.vmdk').then((g) => g?.candidates.length), 1);
  assert.equal(await nameGuessOf('/r/notes.md'), null);
  assert.equal(await nameGuessOf('/r/a.png'), null);
  assert.equal(await nameGuessOf('/r/a.zzzzq'), null);
  assert.equal(await nameGuessOf('/r/Makefile'), null);
});

const ZIP = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0, 0, 0, ...Array(40).fill(7)]);
const OPAQUE = new Uint8Array(Array.from({ length: 64 }, (_, i) => (i % 5 === 0 ? 0 : 0x80 + (i % 40))));
const OLE = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, ...Array(40).fill(0)]);
const DER_KEY = new Uint8Array([0x30, 0x82, 0x04, 0xa4, 0x02, 0x01, 0x00, 0x02, 0x82, 0x01, 0x01, 0x00, 0xb3, 0x81, 0xff, ...Array(30).fill(0xfe)]);

test('the name decides only when the bytes are the container its format lives in', async () => {
  assert.equal(containerOf(ZIP), 'zip');
  assert.equal(containerOf(OLE), 'ole');
  assert.equal(containerOf(OPAQUE), 'none');
  const sketch = await judgeName('/r/a.sketch', ZIP);
  assert.equal(guessVerdict(sketch.guess!), 'Probably a Sketch design file');
  const vmdkZip = await judgeName('/r/a.vmdk', ZIP);
  assert.deepEqual(vmdkZip, { guess: null, clash: true }, 'a zip named .vmdk is a disagreement');
  assert.equal(guessVerdict((await judgeName('/r/a.vmdk', OPAQUE)).guess!), 'Probably a VMware virtual disk');
  assert.deepEqual(await judgeName('/r/a.sketch', OPAQUE), { guess: null, clash: false }, 'a Sketch file with no zip is not guessed');
  assert.equal(guessVerdict((await judgeName('/r/a.vsd', OLE)).guess!), 'Probably a Visio drawing');
});

test('a .key is a private key unless its bytes are the zip a Keynote deck is', async () => {
  const key = (await judgeName('/r/server.key', DER_KEY)).guess!;
  assert.equal(guessVerdict(key), 'Probably a private key');
  assert.ok(!key.candidates.some((c) => /Keynote/.test(c.kind)));
  const deck = (await judgeName('/r/deck.key', ZIP)).guess!;
  assert.equal(guessVerdict(deck), 'Probably a Keynote presentation', 'zip bytes under .key are Keynote');
  assert.equal((await nameGuessOf('/r/server.key'))!.candidates.length, 2);
});

test('a database name holding SQLite bytes, and an archive name holding 7z bytes, are guessed from the name', async () => {
  const sqlite = new Uint8Array([...new TextEncoder().encode('SQLite format 3\0'), ...Array(40).fill(0)]);
  assert.equal(containerOf(sqlite), 'sqlite');
  assert.equal(guessVerdict((await judgeName('/r/map.gpkg', sqlite)).guess!), 'Probably a GeoPackage');
  assert.deepEqual(await judgeName('/r/map.gpkg', ZIP), { guess: null, clash: true });
});
