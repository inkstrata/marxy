// A panel row's menu: each verb's group in the menu's one order and whether it may wait, the verb a click does first,
// the words and keys the menu shows. No DOM needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AppContext } from '../commands/registry.ts';
import { MENU_ROW_LIMIT, shapeMenu } from '../selection/verb-menu.ts';
import type { Verb } from './types.ts';
import { verbChord, verbPlace, verbRows } from './verb-place.ts';

const ctx = {} as AppContext;
const verb = (bind: string, label: string): Verb => [bind, label, () => {}];

/** A file's row in Places, as `places.ts` writes its verbs (the click's verb is first there too). */
const FILE_ROW: readonly Verb[] = [
  verb('o', 'open'),
  verb('O', 'open beside'),
  verb('~', 'compare with notes.md'),
  verb('m', 'pin'),
  verb('r', 'read as…'),
  verb('i', 'its metadata'),
  verb('e', 'export'),
  verb('c', 'copy its path'),
  verb('Space', 'tick'),
  verb('d', 'take it off the list'),
];

const titles = (verbs: readonly Verb[]): string[][] => shapeMenu(verbRows(verbs, () => {}), ctx).groups.map((g) => g.map((r) => r.title));

test('a file row in Places: what a click does first, then each verb in its group, in the one order', () => {
  assert.deepEqual(titles(FILE_ROW), [
    ['Open', 'Tick'],
    ['Open beside', 'Read as…'],
    ['Export', 'Copy its path'],
    ['Compare with notes.md', 'Its metadata'],
    ['Pin', 'Take it off the list'],
  ]);
});

test('the verb a click or Enter does leads, wherever the panel wrote it', () => {
  // Versions writes its open fourth; Search's hit writes go second.
  const version = [verb('~', 'compare'), verb('Enter', 'restore'), verb('m', 'keep'), verb('o', 'open'), verb('d', 'delete')];
  assert.deepEqual(titles(version), [['Open'], ['Compare'], ['Restore', 'Keep', 'Delete']]);
  const hit = [verb('r', 'replace on this line'), verb('o', 'go'), verb('Space', 'tick its file'), verb('y', 'collect')];
  assert.equal(verbRows(hit, () => {})[0]!.title, 'Go');
  // `o` is Do whatever its word: a Versions row's "read the patch" is what its click does.
  assert.equal(verbPlace('o', 'read the patch').group, 'do');
  assert.equal(verbPlace('R', 'read the patch').group, 'elsewhere');
});

test('each panel\'s verbs fall in the group their word says', () => {
  const cases: readonly (readonly [string, string, string])[] = [
    ['O', 'open it', 'elsewhere'],
    ['p', 'peek', 'elsewhere'],
    ['p', 'hide the patch', 'elsewhere'],
    ['c', 'copy the section', 'copy'],
    ['e', 'export all as a zip', 'copy'],
    ['w', 'where it is written', 'find'],
    ['f', 'find in this place', 'find'],
    ['x', 'show them in Source', 'find'],
    ['Alt+ArrowUp', 'move up', 'change'],
    ['<', 'promote', 'change'],
    ['z', 'fold on the page', 'change'],
    ['u', 'undo its last change', 'change'],
    ['d', 'remove from places', 'change'],
    ['m', 'stop keeping', 'change'],
    ['e', 'edit', 'change'],
    ['y', 'collect', 'change'],
    ['S', 'sort', 'change'],
    ['v', 'only these', 'view'],
    ['v', 'show everything', 'view'],
    ['Space', 'untick: leave it alone', 'do'],
    ['1', 'read as JSON (now)', 'elsewhere'],
    ['o', 'choose', 'do'],
    ['?', 'a verb no line names', 'do'],
  ];
  for (const [bind, label, group] of cases) assert.equal(verbPlace(bind, label).group, group, `${bind} ${label}`);
});

test('which verbs may wait behind All actions…: the ones a reader seldom needs, never what a click does', () => {
  for (const [bind, label] of [['i', 'its metadata'], ['~', 'compare them'], ['c', 'copy where it is'], ['c', 'copy the commit id']] as const) {
    assert.equal(verbPlace(bind, label).wait, true, label);
  }
  for (const [bind, label] of [['o', 'open it in columns'], ['c', 'copy its path'], ['O', 'open beside'], ['d', 'delete']] as const) {
    assert.equal(verbPlace(bind, label).wait, undefined, label);
  }
  // Past twelve rows, the waiting ones go first, the last group's first; the click's verb never goes.
  const many = [...FILE_ROW, verb('a', 'one'), verb('b', 'two'), verb('g', 'three')];
  const shaped = shapeMenu(verbRows(many, () => {}), ctx);
  assert.deepEqual(shaped.waiting.map((r) => r.title), ['Compare with notes.md', 'Its metadata']);
  assert.equal(shaped.groups.flat().length, MENU_ROW_LIMIT);
  assert.equal(shaped.groups[0]![0]!.title, 'Open');
});

test('a row runs its own verb, and shows its key as the foot writes it', () => {
  const ran: string[] = [];
  const rows = verbRows([verb('c', 'copy it'), verb('O', 'open beside'), verb('Alt+ArrowUp', 'move up')], (v) => ran.push(v[1]));
  assert.deepEqual(rows.map((r) => r.chord), ['c', 'Shift+O', 'Alt+ArrowUp']);
  void rows[1]!.run?.();
  assert.deepEqual(ran, ['open beside']);
  assert.equal(verbChord('~'), '~');
  assert.equal(verbChord('Space'), 'Space');
});
