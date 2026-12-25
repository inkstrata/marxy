// The verb menu's shape: the page's operation limit and its "All actions…" row, the groups in one order, a verb that
// cannot run left out, the twelve-row limit and what may wait, the menu's words and chords, the head. No DOM needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AppContext, Command } from '../commands/registry.ts';
import { keymapOf } from '../keys/keymap.ts';
import {
  ALL_ACTIONS_TITLE,
  MENU_GROUPS,
  MENU_ROW_LIMIT,
  MENU_VERB_LIMIT,
  menuHead,
  shapeMenu,
  verbMenuRows,
  type ShapedMenu,
  type VerbMenuRow,
} from './verb-menu.ts';
import { BAR_VERBS, MENU_ORDER, VERB_ROWS } from './verbs.ts';

const ctx = { selection: { kind: 'text' } } as unknown as AppContext;

function made(id: string, applies = true): Command {
  return { id, title: `Made ${id}`, group: 'selection', when: () => applies, run: async () => {} };
}

/** Runs `fn` with `MENU_ORDER.text` extended by `extra` ids (the real order has no kind with more than seven). */
function withText(extra: readonly string[], fn: () => void): void {
  const order = MENU_ORDER.text as string[];
  const saved = [...order];
  order.splice(0, order.length, ...extra);
  try {
    fn();
  } finally {
    order.splice(0, order.length, ...saved);
  }
}

test('the menu shows at most seven verbs, then "All actions…" last', () => {
  assert.equal(MENU_VERB_LIMIT, 7);
  const ids = Array.from({ length: 8 }, (_, i) => `made.verb-${i + 1}`);
  withText(ids, () => {
    const rows = verbMenuRows(ctx, ids.map((id) => made(id)));
    assert.equal(rows.length, 8, rows.map((r) => r.title).join(' | '));
    assert.deepEqual(rows.slice(0, 7).map((r) => r.command?.id), ids.slice(0, 7));
    assert.equal(rows[7]?.command, null);
    assert.equal(rows[7]?.title, ALL_ACTIONS_TITLE);
  });
});

test('seven verbs and no other operation: no "All actions…" row', () => {
  const ids = Array.from({ length: 7 }, (_, i) => `made.verb-${i + 1}`);
  withText(ids, () => {
    const rows = verbMenuRows(ctx, ids.map((id) => made(id)));
    assert.equal(rows.length, 7);
    assert.ok(rows.every((r) => r.command !== null));
  });
});

test('an applicable operation that no row shows adds "All actions…"', () => {
  const ids = ['made.verb-1', 'made.verb-2'];
  withText(ids, () => {
    const registered = [...ids.map((id) => made(id)), made('op.elsewhere'), made('op.inapplicable', false)];
    const rows = verbMenuRows(ctx, registered);
    assert.deepEqual(rows.map((r) => r.title), ['Made made.verb-1', 'Made made.verb-2', ALL_ACTIONS_TITLE]);
    const without = verbMenuRows(ctx, [...ids.map((id) => made(id)), made('op.inapplicable', false)]);
    assert.equal(without.length, 2);
  });
});

// The menu's one shape: groups in one order, a verb that cannot run left out, at most twelve rows.

const row = (title: string, extra: Partial<VerbMenuRow> = {}): VerbMenuRow => ({ command: null, title, run: () => {}, ...extra });
const titles = (shaped: ShapedMenu): string[][] => shaped.groups.map((g) => g.map((r) => r.title));

test('rows fall into their groups in the one order, each group keeping the order it was written in', () => {
  assert.deepEqual(MENU_GROUPS, ['parts', 'do', 'elsewhere', 'copy', 'find', 'change', 'view']);
  const shaped = shapeMenu(
    [
      row('Close', { group: 'view' }),
      row('Copy path', { group: 'copy' }),
      row('Open'),
      row('Show in Places', { group: 'find' }),
      row('Copy link', { group: 'copy' }),
      row('Open beside', { group: 'elsewhere' }),
      row('Pin', { group: 'change' }),
      row('Edit', { group: 'do' }),
      row('A table of it', { group: 'parts' }),
    ],
    ctx,
  );
  assert.deepEqual(titles(shaped), [['A table of it'], ['Open', 'Edit'], ['Open beside'], ['Copy path', 'Copy link'], ['Show in Places'], ['Pin'], ['Close']]);
  assert.deepEqual(shaped.waiting, []);
});

test('a row whose command cannot run is left out; a note stays; "All actions…" is last, alone', () => {
  const shaped = shapeMenu(
    [
      { command: null, title: ALL_ACTIONS_TITLE },
      { command: made('made.runs'), title: 'Runs', group: 'copy' },
      { command: made('made.cannot', false), title: 'Cannot', group: 'copy' },
      row('Why it is JSON', { note: true, run: undefined, group: 'find' }),
    ],
    ctx,
  );
  assert.deepEqual(titles(shaped), [['Runs'], ['Why it is JSON'], [ALL_ACTIONS_TITLE]]);
  assert.equal(shapeMenu([{ command: made('made.cannot', false), title: 'Cannot' }], ctx).groups.length, 0, 'nothing that can run: no menu');
});

test('past twelve rows, the rows that can wait go behind "All actions…", the last group\'s first; a Do row never does', () => {
  assert.equal(MENU_ROW_LIMIT, 12);
  const rows = [
    row('Open'),
    row('Open too', { wait: true }), // a Do row: never waits
    ...Array.from({ length: 6 }, (_, i) => row(`Copy ${i + 1}`, { group: 'copy' })),
    row('Places', { group: 'find', wait: true }),
    row('Metadata', { group: 'find', wait: true }),
    row('Pin', { group: 'change' }),
    row('Close', { group: 'view' }),
    // Written last, drawn second: the groups' order, not the order written, decides what goes first.
    row('Beside', { group: 'elsewhere', wait: true }),
  ];
  assert.equal(rows.length, 13);
  const shaped = shapeMenu(rows, ctx);
  const flat = shaped.groups.flat();
  assert.equal(flat.length, 12, flat.map((r) => r.title).join(' | '));
  assert.deepEqual(shaped.waiting.map((r) => r.title), ['Places', 'Metadata'], 'the find group, last of the groups with rows that can wait, goes first');
  assert.equal(flat.at(-1)?.title, ALL_ACTIONS_TITLE);
  assert.ok(flat.some((r) => r.title === 'Open too'), 'a Do row stays');
  assert.ok(flat.some((r) => r.title === 'Beside'), 'only as many as it takes');
  // Twelve exactly: nothing waits, and no "All actions…" is added.
  const twelve = shapeMenu(rows.slice(1), ctx); // without 'Open'
  assert.equal(twelve.groups.flat().length, 12);
  assert.deepEqual(twelve.waiting, []);
});

test('a menu whose rows cannot wait stays long: nothing it must show is hidden', () => {
  const rows = Array.from({ length: 20 }, (_, i) => row(`Tab ${i + 1}`));
  const shaped = shapeMenu(rows, ctx);
  assert.equal(shaped.groups.flat().length, 20);
  assert.deepEqual(shaped.waiting, []);
  // A Do row marked as able to wait still stays: what a click does is never behind "All actions…".
  const withDo = shapeMenu([row('Open', { wait: true }), ...Array.from({ length: 13 }, (_, i) => row(`Close ${i + 1}`, { group: 'view' }))], ctx);
  assert.deepEqual(withDo.waiting, []);
  assert.equal(withDo.groups[0]?.[0]?.title, 'Open');
});

test('every verb of the page\'s menu and the bar has its group and its words', () => {
  const ids = new Set([...Object.values(MENU_ORDER).flat(), ...BAR_VERBS.map(([id]) => id), 'copy-as.menu']);
  for (const id of ids) {
    const shape = VERB_ROWS[id];
    assert.ok(shape, `${id} has a row in VERB_ROWS`);
    assert.ok(MENU_GROUPS.includes(shape.group), `${id}: ${shape.group}`);
    // A verb and at most two words more; "Open in the browser" names where.
    if (shape.words !== undefined && id !== 'link.open-external') assert.ok(shape.words.split(' ').length <= 3, `${id}: "${shape.words}" is short`);
    assert.ok(!(shape.wait === true && shape.group === 'do'), `${id}: a Do row never waits`);
  }
});

test('the page\'s rows use the menu\'s words and their group, and show the chord the keymap gives', () => {
  withText(['selection.copy-plain'], () => {
    const command: Command = { id: 'selection.copy-plain', title: 'Copy as plain text (strip markdown)', group: 'selection', key: 'Mod+Alt+C', when: () => true, run: async () => {} };
    const keymap = keymapOf([{ ...command, key: 'Alt+P' }]);
    const [first] = verbMenuRows(ctx, [command], false, keymap);
    assert.equal(first?.title, 'Copy plain');
    assert.equal(first?.group, 'copy');
    assert.equal(first?.chord, 'Alt+P', 'the keymap\'s chord, not the command\'s own');
  });
});

test('a head cuts a long path in its middle, never at its end', () => {
  assert.equal(menuHead('notes.md'), 'notes.md');
  assert.equal(menuHead('Section · A rather long heading that runs on and on'), 'Section · A rather long heading that runs on and on');
  const cut = menuHead('D:\\Dev\\marxy\\fixtures\\demo\\deeply\\nested\\folder\\notes.md');
  assert.ok(cut.endsWith('\\notes.md') && cut.startsWith('D:\\') && cut.includes('…') && cut.length <= 40, cut);
  assert.equal(menuHead('/home/reader/a/very/long/way/down/to/a/file/called/notes.md', 24), '/home/reader/…/notes.md');
  assert.equal(menuHead(`/${'x'.repeat(50)}/notes.md`, 20), '/…/notes.md');
  assert.equal(menuHead(`${'x'.repeat(50)}/notes.md`, 20), '…/notes.md');
});
