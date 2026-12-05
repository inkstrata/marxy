// The rail written out a second time, on purpose: the order, the rules between groups, the names, the tips, the chords
// and the command ids the mod table gives. A change to any of them is a change the reader sees, and is made here too.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEFT_PANELS } from '@marxy/core/src/layout/frame-storage.ts';
import { modKey, railKey } from './rail.ts';
import { MODS, modName, railMods } from './registry.ts';
import type { ModDef } from './types.ts';

const rows: readonly ModDef[] = MODS;

test('the rail: eight panels in four groups, then Look and Settings at its foot; Clip has no button', () => {
  const groups: string[][] = [];
  for (const m of railMods('group')) {
    if (m.rail?.gap || groups.length === 0) groups.push([]);
    groups.at(-1)!.push(m.id);
  }
  assert.deepEqual(groups, [['places'], ['metadata', 'outline', 'links'], ['search', 'transforms'], ['export', 'versions']]);
  assert.deepEqual(railMods('foot').map((m) => m.id), ['look', 'settings']);
  assert.equal(rows.find((m) => m.id === 'clip')?.rail, undefined);
  for (const m of rows) if (m.rail) assert.equal(m.rail.glyph, m.id, `${m.id} draws its own glyph`);
});

test('the panels are core\'s, in core\'s order, and each loads its own module', () => {
  assert.deepEqual(rows.filter((m) => m.panel).map((m) => m.id), [...LEFT_PANELS]);
  assert.deepEqual(rows.filter((m) => m.branch).map((m) => m.id), ['clip', 'settings']);
  assert.deepEqual(rows.filter((m) => m.open).map((m) => m.id), ['look']);
  for (const m of rows) assert.equal([m.panel, m.branch, m.open].filter(Boolean).length, 1, `${m.id} brings one thing`);
});

test('names, and the tip\'s second line', () => {
  assert.deepEqual(
    rows.map((m) => [m.id, modName(m.id as never), m.line ?? null]),
    [
      ['places', 'Places', 'The folders you read from'],
      ['metadata', 'Metadata', 'What this file is, and how it is read'],
      ['outline', 'Outline', 'Its headings and parts'],
      ['links', 'Links', 'Where its links lead, and what points here'],
      ['search', 'Search', 'Find and replace, in a file or a place'],
      ['transforms', 'Transforms', 'Change the text, staged as a patch'],
      ['export', 'Export', 'Save it as a page, a PDF or text'],
      ['versions', 'Versions', 'Copies kept before each save'],
      ['look', 'Look', 'Themes, type and measure, in the Studio'],
      ['clip', 'Clip', null],
      ['settings', 'Settings', 'Every line of config.toml'],
    ],
  );
});

test('commands and chords: Alt+1 to Alt+8 by the rail, the kept chords, and Look, Clip and Settings\' own', () => {
  assert.deepEqual(
    rows.map((m) => [m.command, modKey(m) ?? null, m.keys ?? []]),
    [
      ['left.places', 'Alt+1', ['Mod+Shift+E']],
      ['left.metadata', 'Alt+2', []],
      ['left.outline', 'Alt+3', []],
      ['left.links', 'Alt+4', []],
      ['left.search', 'Alt+5', ['Mod+Shift+F']],
      ['left.transforms', 'Alt+6', ['Mod+Alt+R']],
      ['left.export', 'Alt+7', []],
      ['left.versions', 'Alt+8', ['Mod+Alt+V']],
      ['branch.look', 'Mod+Alt+T', []],
      ['branch.clip', 'Mod+Alt+C', []],
      ['view.settings', 'Mod+,', []],
    ],
  );
  assert.equal(railKey('look'), null, 'the foot takes no Alt+N');
  assert.deepEqual(rows.filter((m) => m.fieldFirst).map((m) => m.id), ['search']);
});
