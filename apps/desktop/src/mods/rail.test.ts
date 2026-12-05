// The rail's order: the ids config.toml's `rail` may name are the table's buttons, and a configured order gives the
// buttons, the rules between groups and Alt+n.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RAIL_GAP, RAIL_IDS, parseConfig } from '@marxy/theme';
import { modKey, onRail, railGroups, railKey, railNth, setRail } from './rail.ts';
import { modOf, railMods } from './registry.ts';

const drawn = (): string => railGroups().map((item) => `${item.gap ? '| ' : ''}${item.mod.id}`).join(' ');
const configured = (toml: string): readonly string[] | null => parseConfig(new TextEncoder().encode(toml)).config.rail;

test('the ids rail may name are the table\'s buttons in the rail\'s groups, and the gap is "-"', () => {
  assert.deepEqual([...RAIL_IDS], railMods('group').map((m) => m.id));
  assert.equal(RAIL_GAP, '-');
});

test('with nothing said, the rail is the table\'s own', () => {
  setRail(null);
  assert.equal(drawn(), 'places | metadata outline links | search transforms | export versions');
  assert.equal(railKey('versions'), 'Alt+8');
  assert.equal(railNth(1)?.id, 'places');
});

test('a configured order gives the buttons, the rules and Alt+n; a panel left out has no button and no Alt+n', () => {
  try {
    setRail(configured('rail = ["search", "-", "places", "outline"]\n'));
    assert.equal(drawn(), 'search | places outline');
    assert.equal(railKey('search'), 'Alt+1');
    assert.equal(railKey('outline'), 'Alt+3');
    assert.equal(railKey('versions'), null);
    assert.equal(modKey(modOf('versions')), undefined);
    assert.equal(modKey(modOf('settings')), 'Mod+,', 'the foot keeps its own chords');
    assert.equal(railNth(4), null);
    setRail([]);
    assert.equal(drawn(), '');
  } finally {
    setRail(null);
  }
});

test('a change is heard once; the same order again is not a change', () => {
  let heard = 0;
  const off = onRail(() => heard++);
  try {
    setRail(['links']);
    setRail(['links']);
    setRail(null);
    setRail(null);
    assert.equal(heard, 2);
  } finally {
    off();
    setRail(null);
  }
});
