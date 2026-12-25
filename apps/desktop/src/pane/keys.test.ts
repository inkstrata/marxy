import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { railNth } from '../kits/rail.ts';
import { commands } from '../commands/index.ts';
import { keymapOf } from '../keys/keymap.ts';
import { chordCommand as commandOf, isAltGraphText, isMacOptionText, paneChordFor, type PaneChord } from './keys.ts';

/** The command a pane chord runs, as the registry's keymap says. */
const chordCommand = (chord: PaneChord | null): string | null => (chord === null ? null : commandOf(chord, keymapOf(commands())));

const press = (init: { key: string; code: string; altGraph?: boolean; shiftKey?: boolean }) => ({
  key: init.key,
  code: init.code,
  metaKey: false,
  ctrlKey: true,
  altKey: true,
  shiftKey: init.shiftKey ?? false,
  getModifierState: (k: string) => k === 'AltGraph' && init.altGraph === true,
});

test('AltGr on Windows types its character: no pane chord takes Polish c-acute, a Hungarian @ or {', () => {
  for (const [code, key] of [['KeyC', 'ć'], ['KeyV', '@'], ['KeyB', '{'], ['KeyN', 'ń'], ['KeyC', 'Ć']] as const) {
    assert.equal(isAltGraphText(press({ key, code }), false), true, `${code} ${key}`);
    assert.equal(paneChordFor(press({ key, code }), false), null, `${code} ${key}`);
  }
});

test('AltGraph set says text whatever the key: German AltGr+ß is a backslash, and Mod+Alt+\\ does not take it', () => {
  assert.equal(isAltGraphText(press({ key: '\\', code: 'Minus', altGraph: true }), false), true);
  assert.equal(isAltGraphText(press({ key: '\\', code: 'Backslash', altGraph: true }), false), true);
  assert.equal(paneChordFor(press({ key: '\\', code: 'Backslash', altGraph: true }), false), null);
});

test('Ctrl+Alt on a layout without AltGr is still the chord', () => {
  assert.equal(chordCommand(paneChordFor(press({ key: 'c', code: 'KeyC' }), false)), 'branch.clip');
  assert.equal(paneChordFor(press({ key: 'V', code: 'KeyV', shiftKey: true }), false), null);
  assert.equal(chordCommand(paneChordFor(press({ key: '\\', code: 'Backslash' }), false)), 'view.open-beside');
  assert.equal(chordCommand(paneChordFor(press({ key: 'ArrowLeft', code: 'ArrowLeft' }), false)), 'view.focus-left');
});

test('a Mac has no AltGr: Option types characters, and Control+Option is never text to this rule', () => {
  assert.equal(isAltGraphText(press({ key: 'ç', code: 'KeyC', altGraph: true }), true), false);
});

const option = (key: string, code: string) => ({ key, code, metaKey: false, ctrlKey: false, altKey: true, shiftKey: false });

test('Option on a Mac types ASCII punctuation: German Option+5 is [ and UK Option+3 is #, not a panel', () => {
  for (const [code, key] of [['Digit5', '['], ['Digit6', ']'], ['Digit7', '|'], ['Digit8', '{'], ['Digit3', '#']] as const) {
    assert.equal(isMacOptionText(option(key, code), true), true, `${code} ${key}`);
    assert.equal(paneChordFor(option(key, code), true), null, `${code} ${key}`);
  }
});

test('Option+digit that types no ASCII (US Option+1 is the inverted bang) is still the panel chord; Windows unchanged', () => {
  assert.equal(chordCommand(paneChordFor(option('¡', 'Digit1'), true)), 'left.places');
  assert.equal(chordCommand(paneChordFor(option('∑', 'KeyW'), true)), 'tab.close');
  assert.equal(chordCommand(paneChordFor(option('5', 'Digit5'), false)), 'left.search');
  assert.equal(isMacOptionText(option('[', 'Digit5'), false), false);
});

/** A held pane chord: the listener `installPaneKeys` puts on a stubbed window, fed key events by hand. */
function heldChord(repeats: boolean, id?: string, code = 'Digit2', ctrl = false) {
  const g = globalThis as unknown as Record<string, unknown>;
  const saved = { window: g.window, document: g.document };
  let onKey: ((e: unknown) => void) | undefined;
  g.window = {
    addEventListener: (_t: string, fn: (e: unknown) => void) => (onKey = fn),
    removeEventListener: () => {},
  };
  g.document = { querySelectorAll: () => [], activeElement: null };
  return import('./keys.ts').then(({ installPaneKeys }) => {
    let runs = 0;
    const command = {
      id: id ?? railNth(2)!.command,
      when: () => true,
      ...(repeats ? { repeats: true as const } : {}),
    } as never;
    const off = installPaneKeys({ commands: () => [command], context: () => ({}) as never, mac: () => false, run: () => void runs++ });
    const fire = (repeat: boolean) => {
      let stopped = false;
      onKey!({
        key: '2', code, ctrlKey: ctrl, altKey: true, metaKey: false, shiftKey: false, repeat, target: null,
        getModifierState: () => false,
        preventDefault: () => {},
        stopPropagation: () => void (stopped = true),
      });
      return stopped;
    };
    return { fire, runs: () => runs, done: () => { off(); g.window = saved.window; g.document = saved.document; } };
  });
}

test('a held rail chord (Alt+2) runs once: the key repeats are swallowed', async () => {
  const held = await heldChord(false);
  held.fire(false);
  assert.equal(held.fire(true), true);
  held.fire(true);
  assert.equal(held.runs(), 1);
  held.done();
});

test('a pane chord whose command asks for repeats runs on every repeat', async () => {
  const held = await heldChord(true);
  held.fire(false);
  held.fire(true);
  held.fire(true);
  assert.equal(held.runs(), 3);
  held.done();
});

test('holding Mod+Alt+] or [ steps through the folder on every repeat: both beside commands ask for repeats', async () => {
  (globalThis as unknown as Record<string, unknown>).HTMLElement ??= class {};
  const { besideCommands } = await import('../commands/beside.ts');
  const beside = besideCommands();
  assert.deepEqual(beside.map((c) => c.id), ['nav.beside-next', 'nav.beside-previous']);
  for (const [i, code] of ['BracketRight', 'BracketLeft'].entries()) {
    const command = beside[i]!;
    assert.equal(command.repeats, true, command.id);
    const g = globalThis as unknown as Record<string, unknown>;
    const saved = { window: g.window, document: g.document };
    let onKey: ((e: unknown) => void) | undefined;
    g.window = { addEventListener: (_t: string, fn: (e: unknown) => void) => (onKey = fn), removeEventListener: () => {} };
    g.document = { querySelectorAll: () => [], activeElement: null };
    const { installPaneKeys } = await import('./keys.ts');
    let runs = 0;
    const off = installPaneKeys({ commands: () => [{ ...command, when: () => true }], context: () => ({}) as never, mac: () => false, run: () => void runs++ });
    for (const repeat of [false, true, true]) {
      onKey!({ key: '', code, ctrlKey: true, altKey: true, metaKey: false, shiftKey: false, repeat, target: null, getModifierState: () => false, preventDefault() {}, stopPropagation() {} });
    }
    off();
    g.window = saved.window;
    g.document = saved.document;
    assert.equal(runs, 3, command.id);
  }
});
