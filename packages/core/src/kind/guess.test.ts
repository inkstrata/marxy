import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAME_GUESSES } from './guess-table.ts';
import { guessLines, guessTable, guessVerdict, nameGuessOf } from './guess.ts';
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
  const shared = ['dat', 'dmp', 'pak', 'asset', 'prt', 'pkg', 'sav', '3ds', 'mdf'];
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
  assert.equal(await nameGuessOf('/r/notes.md'), null);
  assert.equal(await nameGuessOf('/r/a.png'), null);
  assert.equal(await nameGuessOf('/r/a.zzzzq'), null);
  assert.equal(await nameGuessOf('/r/Makefile'), null);
});
