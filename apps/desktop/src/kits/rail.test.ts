// The rail's order: the ids config.toml's `rail` may name are the table's buttons, and a configured order gives the
// buttons, the rules between groups and Alt+n.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RAIL_GAP, RAIL_IDS, parseConfig } from '@marxy/theme';
import { PROPOSAL_DEFAULTS } from '@marxy/theme';
import { setProposals } from '../proposals/state.ts';
import { kitOn, onRail, railGroups, railKey, railNth, setRail } from './rail.ts';
import { frameCommands } from '../commands/frame.ts';
import { keymapOf } from '../keys/keymap.ts';
import { kitOf, railKits } from './registry.ts';

const drawn = (): string => railGroups().map((item) => `${item.gap ? '| ' : ''}${item.kit.id}`).join(' ');
const configured = (toml: string): readonly string[] | null => parseConfig(new TextEncoder().encode(toml)).config.rail;

test('the ids rail may name are the table\'s buttons in the rail\'s groups, and the gap is "-"', () => {
  assert.deepEqual([...RAIL_IDS], railKits('group').map((m) => m.id));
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
    const keymap = keymapOf(frameCommands());
    assert.equal(keymap.shown(kitOf('versions').command), undefined);
    assert.deepEqual(keymap.chords(kitOf('versions').command), ['Mod+Alt+V'], 'its kept chord still runs it');
    assert.equal(keymap.shown(kitOf('settings').command), 'Mod+,', 'the foot keeps its own chords');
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

test('a kit switched by a proposal has no button and no Alt+9 while it is off; on, it is the ninth, and the rail hears the switch', () => {
  const root = { toggleAttribute() {} } as unknown as HTMLElement;
  let heard = 0;
  const off = onRail(() => heard++);
  try {
    setRail(null);
    assert.equal(kitOn(kitOf('notes')), false, 'off by default');
    assert.equal(railKey('notes'), null);
    assert.equal(railNth(9), null);
    setProposals({ ...PROPOSAL_DEFAULTS, notes: true }, root);
    assert.equal(heard, 1, 'switching it on redraws the rail');
    assert.equal(drawn(), 'places | metadata outline links | search transforms | export versions | notes');
    assert.equal(railKey('notes'), 'Alt+9');
    assert.equal(railNth(9)?.id, 'notes');
    // A configured rail that names it gives it its place only while it is on, and keeps the rule before it for the next.
    setRail(['notes', '-', 'places']);
    assert.equal(drawn(), 'notes | places');
    setProposals(PROPOSAL_DEFAULTS, root);
    assert.equal(drawn(), 'places');
    setRail(['search', '-', 'notes', 'places']);
    assert.equal(drawn(), 'search | places');
    setProposals({ ...PROPOSAL_DEFAULTS, minimap: !PROPOSAL_DEFAULTS.minimap }, root);
    const before = heard;
    setProposals(PROPOSAL_DEFAULTS, root);
    assert.equal(heard, before, 'another proposal is not a change of the rail');
  } finally {
    off();
    setRail(null);
    setProposals(PROPOSAL_DEFAULTS, root);
  }
});
