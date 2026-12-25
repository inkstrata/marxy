import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { dialogOver, keyOwner, layerOver } from './owner.ts';

// The document as the owner reads it: elements in order, each matched against the owner's own selectors.
interface Fake {
  readonly tag: string;
  readonly id?: string;
  readonly role?: string;
  readonly open?: boolean;
  readonly modal?: boolean;
  /** The focus is in it. */
  readonly focused?: boolean;
}
const MATCHES: Readonly<Record<string, (f: Fake) => boolean>> = {
  'dialog[open]': (f) => f.tag === 'dialog' && f.open === true,
  '[role="dialog"][aria-modal="true"]:not(dialog)': (f) => f.role === 'dialog' && f.modal === true && f.tag !== 'dialog',
  '[role="menu"]': (f) => f.role === 'menu',
};
const FOCUS = {};
const page = (...els: Fake[]): Document =>
  ({
    activeElement: FOCUS,
    querySelectorAll: (selector: string) => {
      const asked = selector.split(', ').map((s) => MATCHES[s] ?? assert.fail(`the stub does not know ${s}`));
      return els.filter((f) => asked.some((m) => m(f))).map((f) => ({ tagName: f.tag.toUpperCase(), id: f.id ?? '', contains: (n: unknown) => n === FOCUS && f.focused === true, getAttribute: (n: string) => (n === 'role' ? (f.role ?? null) : null) }));
    },
  }) as unknown as Document;

const LINE: Fake = { tag: 'dialog', id: 'marxy-palette', role: 'dialog', open: true };
const SHEET: Fake = { tag: 'dialog', id: 'marxy-transform', role: 'dialog', modal: true, open: true };
const EXPORT: Fake = { tag: 'div', role: 'dialog', modal: true };
const MENU: Fake = { tag: 'div', role: 'menu' };

test('the page has the keyboard with nothing over it, and with a closed Line, a closed sheet or a page of its own there', () => {
  assert.equal(keyOwner(page()), 'page');
  const shut = page({ ...LINE, open: false }, { ...SHEET, open: false }, { tag: 'div', role: 'dialog' });
  assert.equal(keyOwner(shut), 'page', 'a closed sheet keeps aria-modal; a dialog that is not modal takes no keys from the page');
  assert.equal(dialogOver(shut), null);
});

test('each surface over the page is told apart', () => {
  for (const [over, want] of [[LINE, 'line'], [SHEET, 'sheet'], [EXPORT, 'modal']] as const) {
    assert.equal(keyOwner(page(over)), want);
    assert.equal(dialogOver(page(over)), want);
  }
  assert.equal(keyOwner(page(MENU)), 'menu');
  assert.equal(dialogOver(page(MENU)), null);
});

test('a menu has the keyboard over any dialog, which is still there under it; a modal comes before a sheet, a sheet before the Line', () => {
  for (const [over, want] of [[LINE, 'line'], [SHEET, 'sheet'], [EXPORT, 'modal']] as const) {
    for (const both of [page(over, MENU), page(MENU, over)]) {
      assert.equal(keyOwner(both), 'menu');
      assert.equal(dialogOver(both), want);
    }
  }
  for (const order of [[LINE, SHEET], [SHEET, LINE]]) assert.equal(dialogOver(page(...order)), 'sheet');
  for (const order of [[EXPORT, SHEET, LINE], [LINE, SHEET, EXPORT]]) assert.equal(keyOwner(page(...order)), 'modal');
});

test('of two open dialogs the one with the focus is on top: the Line summoned over a sheet, a sheet over the Line', () => {
  const line = { ...LINE, focused: true };
  const sheet = { ...SHEET, focused: true };
  for (const order of [[line, SHEET], [SHEET, line]]) assert.equal(keyOwner(page(...order)), 'line');
  for (const order of [[sheet, LINE], [LINE, sheet]]) assert.equal(keyOwner(page(...order)), 'sheet');
  assert.equal(dialogOver(page(line, EXPORT)), 'modal', 'under a modal no command runs, whatever keeps the focus');
});

test('what opens over a dialog is drawn inside the one on top, and in the body over the page or a modal that is no dialog element', () => {
  const idOf = (...els: Fake[]): string | null => layerOver(page(...els))?.id ?? null;
  assert.equal(idOf(), null);
  assert.equal(idOf({ ...SHEET, open: false }), null);
  assert.equal(idOf(EXPORT), null);
  assert.equal(idOf(SHEET), 'marxy-transform');
  assert.equal(idOf(SHEET, { ...LINE, focused: true }), 'marxy-palette');
});
