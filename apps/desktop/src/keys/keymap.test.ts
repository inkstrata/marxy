// The keymap holds every chord of today to the command it ran before the keymap owned them, and Marxy's chords shared by
// design are listed, each with why, so a new one fails here until it is meant.
//
// `test/fixtures/keys/chords-of-today.json` was written from main at 68892742, before this module existed, by a script run
// over that tree: every keyed command's chords in the registry's order, the pane chords with what each ran, the Line's chords
// with what each opened, and what the registry's dispatcher ran for every one of those chords (each command whose `when`
// held, in the order it tried them) on a Mac and elsewhere, with the page's keys, without them, and in a field. It is not
// written again: a chord that moves is a change a reader sees, made by hand there and here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { commands } from '../commands/index.ts';
import type { Command } from '../commands/registry.ts';
import { railGroups } from '../kits/rail.ts';
import { commandForKey, isPageKey, sequenceFor, type ChordEvent } from '../palette/commands.ts';
import { PALETTE_CHORDS, lineOpens, lineSpec } from '../palette/chords.ts';
import { PANE_CHORDS, chordCommand, paneSpec } from '../pane/keys.ts';
import { chordsOf, keymapOf, sameChord, shownChord } from './keymap.ts';

interface Today {
  readonly rail: readonly string[];
  readonly commands: readonly { readonly id: string; readonly chords: readonly string[]; readonly shown: string | null }[];
  readonly pane: readonly {
    readonly code: string; readonly shift?: true; readonly alt?: true; readonly ctrl?: true; readonly bare?: true;
    readonly notInEditor?: true; readonly button?: number; readonly spec: string; readonly runs: string | null;
  }[];
  readonly line: readonly { readonly spec: string; readonly key: string; readonly shift: boolean; readonly opens: string }[];
  readonly dispatch: Record<string, Record<string, Record<string, readonly string[] | { readonly prefix: string | null; readonly runs: readonly string[] }>>>;
}

const today = JSON.parse(readFileSync(new URL('../../test/fixtures/keys/chords-of-today.json', import.meta.url), 'utf8')) as Today;
const registered = commands();
const keymap = keymapOf(registered, true);
/** The Line's own commands: their chords were the Line's table's, not a command's, before the keymap. */
const LINE_IDS = ['line.go', 'line.commands', 'line.transforms'];
/** The menu key and Shift+F10 were read by four listeners of their own; they are one command's now, and new to the table. */
const MENU_IDS = ['menu.open'];
/** What another program changed: its key, and both sides one step further on. New since, each on a chord nothing had. */
const CHANGED: Readonly<Record<string, string>> = { 'changed.next': 'w', 'compare.since-reload': 'Shift+W' };

/** A press of one step of a spec, as the window gives it. */
function eventOf(step: string, mac: boolean): ChordEvent {
  const parts = step.split('+');
  const key = parts.pop()!;
  const has = (m: string) => parts.includes(m);
  const letter = /^[a-z]$/i.test(key);
  return {
    key: key === 'Plus' ? '+' : letter ? (has('Shift') ? key.toUpperCase() : key.toLowerCase()) : key,
    ...(letter ? { code: `Key${key.toUpperCase()}` } : /^[0-9]$/.test(key) ? { code: `Digit${key}` } : {}),
    metaKey: mac && has('Mod'),
    ctrlKey: mac ? has('Ctrl') : has('Mod') || has('Ctrl'),
    shiftKey: has('Shift'),
    altKey: has('Alt'),
  };
}

/** Every command a press could run, in the order the dispatcher tries them: the first whose `when` holds runs. */
function ladder(find: (list: readonly Command[]) => Command | undefined): string[] {
  const out: string[] = [];
  const wrapped = registered.map((c) => ({ ...c, when: () => !out.includes(c.id) }));
  for (;;) {
    const hit = find(wrapped);
    if (!hit) return out;
    out.push(hit.id);
  }
}

const STATES = {
  page: { inEditable: false, pageKeys: true },
  offPage: { inEditable: false, pageKeys: false },
  editable: { inEditable: true, pageKeys: false },
} as const;

test('the rail is the table\'s own, as it was when the chords of today were written', () => {
  assert.deepEqual(railGroups().map((item) => item.kit.id), today.rail);
});


test('the golden table: every chord of today runs the command it ran, by the keymap and by the dispatchers', () => {
  // Each command has the chords it had, in the same order, shown the same; only the Line's own commands, the menu's and those
  // of what changed are new.
  const keyed = registered.filter((c) => chordsOf(c).length > 0);
  assert.deepEqual(keyed.map((c) => c.id).filter((id) => !LINE_IDS.includes(id) && !MENU_IDS.includes(id) && !(id in CHANGED)), today.commands.map((c) => c.id));
  for (const [id, chord] of Object.entries(CHANGED)) {
    assert.deepEqual(keymap.chords(id), [chord], `${id}'s chord`);
    assert.deepEqual(keymap.commandsOn(chord), [id], `nothing else is on ${chord}`);
  }
  for (const c of today.commands) {
    assert.deepEqual(keymap.chords(c.id), c.chords, `${c.id}'s chords`);
    assert.equal(keymap.shown(c.id), c.shown ?? undefined, `${c.id}'s shown chord`);
  }
  // Which commands carry a chord, in the order they are tried.
  for (const spec of new Set(today.commands.flatMap((c) => c.chords))) {
    const carried = today.commands.filter((c) => c.chords.some((s) => sameChord(s) === sameChord(spec))).map((c) => c.id);
    assert.deepEqual(keymap.commandsOn(spec), carried, `the commands on ${spec}`);
  }

  // The registry's dispatcher runs the same commands for every chord, on both platforms, in every focus.
  for (const mac of [true, false]) {
    const platform = mac ? 'mac' : 'other';
    for (const [state, opts] of Object.entries(STATES)) {
      const rows = today.dispatch[platform]![state]!;
      for (const [spec, was] of Object.entries(rows)) {
        const steps = spec.split(' ');
        if (steps.length === 1) {
          const now = ladder((list) => commandForKey(eventOf(spec, mac), list, {} as never, { ...opts, mac }));
          assert.deepEqual(now, was, `${platform} ${state}: ${spec}`);
          // The keymap says the same: the commands that carry the chord and may run in this focus are tried, in its order.
          const mayRun = keymap.commandsOn(spec).filter((id) => {
            const cmd = registered.find((c) => c.id === id)!;
            // A chord spelled with Ctrl is a Mac's Control key: elsewhere it is never pressed.
            const pressable = mac || !spec.split('+').includes('Ctrl');
            return pressable && cmd.heardBy === undefined && (!opts.inEditable || cmd.global === true) && (opts.pageKeys || !isPageKey(spec));
          });
          // (The dispatcher may try more: a press can match another spelling, Ctrl+[ off a Mac is Mod+[.)
          assert.deepEqual(now.filter((id) => mayRun.includes(id)), mayRun, `${platform} ${state}: the keymap on ${spec}`);
        } else {
          const all = registered.map((c) => ({ ...c, when: () => true }));
          const prefix = sequenceFor(eventOf(steps[0]!, mac), all, {} as never, null, mac);
          const runs = ladder((list) => {
            const r = sequenceFor(eventOf(steps[1]!, mac), list, {} as never, steps[0]!, mac);
            return r && 'command' in r ? r.command : undefined;
          });
          assert.deepEqual({ prefix: prefix && 'prefix' in prefix ? prefix.prefix : null, runs }, was, `${platform} ${state}: ${spec}`);
        }
      }
    }
  }

  // The pane chords: the same rows, heard the same way, and each runs what it ran.
  assert.equal(PANE_CHORDS.length, today.pane.length);
  PANE_CHORDS.forEach((chord, i) => {
    const was = today.pane[i]!;
    const how = (c: { code: string; shift?: boolean; alt?: boolean; ctrl?: boolean; bare?: boolean; notInEditor?: boolean; button?: number }) =>
      [c.code, c.shift === true, c.alt === true, c.ctrl === true, c.bare === true, c.notInEditor === true, c.button ?? null];
    assert.deepEqual(how(chord), how(was), `${was.spec} is heard as it was`);
    assert.equal(paneSpec(chord), was.spec);
    assert.equal(chordCommand(chord, keymap), was.runs, `${was.spec} runs ${was.runs}`);
    // Open beside is the one heard over a dialog: what the listener told apart by its id, the row now says.
    assert.equal(chord.overDialog === true, was.runs === 'view.open-beside', `${was.spec} over a dialog`);
  });

  // The Line's chords: the same keys, and each opens the Line where it did, through the command the keymap says it runs.
  assert.deepEqual(PALETTE_CHORDS.map((c) => [c.key, c.shift]), today.line.map((c) => [c.key, c.shift]));
  PALETTE_CHORDS.forEach((chord, i) => {
    assert.equal(lineSpec(chord), today.line[i]!.spec);
    assert.equal(lineOpens(chord, keymap), today.line[i]!.opens, `${today.line[i]!.spec} opens what it opened`);
  });
  // And the Line's commands carry those chords and no others.
  assert.deepEqual(LINE_IDS.flatMap((id) => keymap.chords(id)).map(sameChord).sort(), today.line.map((c) => sameChord(c.spec)).sort());

  // The menu key and Shift+F10 ran no command before, and run the menu's now, wherever the focus is but a field; no chord of
  // today is the menu's.
  assert.deepEqual(keymap.chords('menu.open'), ['ContextMenu', 'Shift+F10']);
  const ofToday = new Set(today.commands.flatMap((c) => c.chords).map(sameChord));
  for (const spec of keymap.chords('menu.open')) {
    assert.equal(ofToday.has(sameChord(spec)), false, `${spec} was no command's`);
    assert.deepEqual(keymap.commandsOn(spec), ['menu.open'], `${spec} is the menu's alone`);
    for (const mac of [true, false]) {
      for (const [state, opts] of Object.entries(STATES)) {
        const now = ladder((list) => commandForKey(eventOf(spec, mac), list, {} as never, { ...opts, mac }));
        assert.deepEqual(now, opts.inEditable ? [] : ['menu.open'], `${mac ? 'mac' : 'other'} ${state}: ${spec}`);
      }
    }
  }
});

/**
 * Chords two commands carry on purpose, each told apart by its `when` or by where the focus is. A chord that comes to be
 * shared and is not here fails the test below: shared by mistake, the first command in the registry would win unseen.
 */
const SHARED_BY_DESIGN: ReadonlyMap<string, { readonly ids: readonly string[]; readonly why: string }> = new Map([
  ['Alt+ArrowDown', { ids: ['selection.next-block', 'change.move-down'], why: 'moves the part while the verbs are on, selects the next block while they are off; each `when` says which' }],
  ['Alt+ArrowUp', { ids: ['selection.prev-block', 'change.move-up'], why: 'moves the part while the verbs are on, selects the parent block while they are off; each `when` says which' }],
  ['Mod+S', { ids: ['changes.save', 'document.save'], why: 'reads the patch first on a changes page or with review_changes on, and saves at once otherwise; opposite `when`s' }],
  ['Mod+B', { ids: ['source.format-bold', 'view.toggle-drawer'], why: 'Bold in Source or a field, the drawer everywhere else: its pane chord is left to an editor' }],
]);

test('the chords Marxy shares by design are exactly these, and no other chord is shared', () => {
  const shared = [...keymap.shared()].map(([chord, ids]) => [chord, [...ids]]);
  const meant = [...SHARED_BY_DESIGN].map(([chord, { ids }]) => [sameChord(chord), [...ids]]);
  assert.deepEqual(shared.sort(), meant.sort(), 'a chord carried by two commands is listed here, with why');
  for (const [, { why }] of SHARED_BY_DESIGN) assert.ok(why.length > 0);
  // Mod+B's pane chord runs the drawer outside an editor, and the keymap says Bold carries it too.
  assert.equal(keymap.runs('Mod+B', true), 'view.toggle-drawer');
  assert.equal(keymap.runs('Mod+B'), 'source.format-bold');
});

test('a chord is compared whatever its letter\'s case and the order its modifiers are written in', () => {
  assert.equal(sameChord('Alt+Mod+r'), 'Mod+Alt+R');
  assert.equal(sameChord('g Shift+t'), 'G Shift+T');
  assert.notEqual(sameChord('Shift+T'), sameChord('t'));
  assert.equal(sameChord('Mod+Alt+Shift+V'), sameChord('Mod+Shift+Alt+V'));
  const map = keymapOf([{ id: 'a', key: 'Mod+X', keys: ['g x'] }, { id: 'b', keys: ['Mod+x'], global: true }]);
  assert.deepEqual(map.chords('a'), ['Mod+X', 'g x']);
  assert.equal(map.shown('b'), undefined, 'further chords run a command and are not shown');
  assert.deepEqual(map.commandsOn('Mod+x'), ['a', 'b']);
  assert.equal(map.runs('Mod+X', true), 'a');
  assert.deepEqual([...map.shared()], [['Mod+X', ['a', 'b']]]);
  assert.deepEqual(map.chords('none'), []);
});

test('a chord that is a Mac\'s alone is shown on a Mac and nowhere else', () => {
  const ctrl = { key: 'Ctrl+Tab' };
  assert.equal(shownChord(ctrl, true), 'Ctrl+Tab');
  assert.equal(shownChord(ctrl, false), undefined);
  assert.equal(shownChord({ key: 'Ctrl+Shift+C' }, false), undefined);
  assert.equal(shownChord({ key: 'Mod+Shift+C' }, false), 'Mod+Shift+C');
  assert.equal(shownChord({ key: 'Alt+ArrowLeft' }, false), 'Alt+ArrowLeft');
  assert.equal(shownChord({}, false), undefined);
  assert.equal(keymapOf([{ id: 'a', key: 'Ctrl+Tab' }], false).shown('a'), undefined);
  assert.equal(keymapOf([{ id: 'a', key: 'Ctrl+Tab' }], true).shown('a'), 'Ctrl+Tab');
});

test('on each platform no chord is shown for a command when another command carries it, bar those shared by design', () => {
  for (const mac of [true, false]) {
    const map = keymapOf(registered, mac);
    for (const cmd of registered) {
      const spec = map.shown(cmd.id);
      if (spec === undefined) continue;
      const carriers = map.commandsOn(spec).filter((id) => id !== cmd.id);
      const meant = [...SHARED_BY_DESIGN.keys()].some((k) => sameChord(k) === sameChord(spec));
      if (!meant) assert.deepEqual(carriers, [], `${cmd.id} shows ${spec} on ${mac ? 'a Mac' : 'Windows and Linux'}, which ${carriers.join(', ')} also carry`);
    }
  }
  // What the Line listed wrongly off a Mac: a Control chord. The tabs' have page keys beside them, shown there instead.
  const off = keymapOf(registered, false);
  for (const id of ['source.toggle-comment', 'source.toggle-task']) assert.equal(off.shown(id), undefined, id);
  assert.deepEqual([off.shown('tab.next'), off.shown('tab.previous')], ['g t', 'g Shift+T']);
  assert.deepEqual([keymapOf(registered, true).shown('tab.next'), keymapOf(registered, true).shown('tab.previous')], ['Ctrl+Tab', 'Ctrl+Shift+Tab']);
});
