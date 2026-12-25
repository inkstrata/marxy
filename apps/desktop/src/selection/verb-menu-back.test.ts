// A second menu opens in the first one's place and goes back to it: a row that opens a menu while it runs (at once, or
// after it has awaited something, as Copy as… reads a setting first) opens that menu at the first one's corner with a
// back mark in its head; ← and Backspace open the first again, Esc closes both; a menu the reader opens is a first menu.
// A small stand-in for the DOM: just what the verb menu builds and listens with.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppContext } from '../commands/registry.ts';

type Listener = (ev: FakeEvent) => void;
interface FakeEvent {
  readonly type: string;
  readonly key?: string;
  readonly target?: unknown;
  preventDefault(): void;
  stopPropagation(): void;
}

class Target {
  private readonly on = new Map<string, Listener[]>();
  addEventListener(type: string, fn: Listener): void {
    this.on.set(type, [...(this.on.get(type) ?? []), fn]);
  }
  removeEventListener(type: string, fn: Listener): void {
    this.on.set(type, (this.on.get(type) ?? []).filter((f) => f !== fn));
  }
  fire(type: string, extra: Partial<FakeEvent> = {}): void {
    const ev: FakeEvent = { type, target: this, preventDefault() {}, stopPropagation() {}, ...extra };
    for (const fn of [...(this.on.get(type) ?? [])]) fn(ev);
  }
}

class FakeElement extends Target {
  className = '';
  textContent = '';
  parent: FakeElement | null = null;
  readonly children: FakeElement[] = [];
  readonly dataset: Record<string, string> = {};
  readonly style: Record<string, string> = {};
  readonly attrs = new Map<string, string>();
  readonly offsetWidth = 200;
  readonly offsetHeight = 120;
  readonly isConnected = true;
  readonly classList = { add: (c: string) => void (this.className += ` ${c}`) };
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  appendChild(child: FakeElement): FakeElement {
    child.parent = this;
    this.children.push(child);
    return child;
  }
  remove(): void {
    const at = this.parent?.children.indexOf(this) ?? -1;
    if (at >= 0) this.parent!.children.splice(at, 1);
    this.parent = null;
  }
  contains(other: unknown): boolean {
    for (let el = other as FakeElement | null; el; el = el.parent) if (el === this) return true;
    return false;
  }
  closest(): null {
    return null;
  }
  focus(): void {
    fakeDocument.activeElement = this;
  }
  blur(): void {}
  getBoundingClientRect() {
    const left = Number.parseFloat(this.style.left ?? '0');
    const top = Number.parseFloat(this.style.top ?? '0');
    return { left, top, right: left + this.offsetWidth, bottom: top + this.offsetHeight, width: this.offsetWidth, height: this.offsetHeight };
  }
}

const body = new FakeElement();
const fakeDocument = Object.assign(new Target(), {
  body,
  activeElement: body as FakeElement,
  documentElement: { clientWidth: 1200, clientHeight: 800 },
  createElement: () => new FakeElement(),
  // No dialog is open: the menu goes in the body.
  querySelectorAll: () => [],
});
const fakeWindow = Object.assign(new Target(), { innerWidth: 1200, innerHeight: 800 });
const g = globalThis as Record<string, unknown>;
g.document = fakeDocument;
g.window = fakeWindow;
g.HTMLElement = FakeElement;
g.Node = FakeElement;

const { closeVerbMenu, openVerbMenu, verbMenuHasBack, verbMenuIsOpen } = await import('./verb-menu.ts');

const ctx = { selection: { kind: 'none' } } as unknown as AppContext;
const menuEl = (): FakeElement | undefined => body.children.find((c) => c.className.includes('marxy-verb-menu'));
const head = (): string | undefined => menuEl()?.children.find((c) => c.className.includes('marxy-verb-menu-head'))?.textContent;
const rows = (): FakeElement[] => menuEl()?.children.filter((c) => c.getAttribute('role') === 'menuitem') ?? [];
const titles = (): string[] => rows().map((r) => r.children[0]!.textContent);
const corner = (): [string | undefined, string | undefined] => [menuEl()?.style.left, menuEl()?.style.top];
const press = (key: string): void => fakeWindow.fire('keydown', { key });
const click = (title: string): void => rows().find((r) => r.children[0]!.textContent === title)!.fire('click');

/** The first menu: a row that opens Copy as at once, and one that opens it after awaiting, as Copy as… does. */
function openFirst(): void {
  const copyAs = (): void => void openVerbMenu({ x: 900, y: 700 }, ctx, { registered: [], rows: [{ command: null, title: 'Plain', run: () => {} }], label: 'Copy as' });
  openVerbMenu({ x: 40, y: 50 }, ctx, {
    registered: [],
    label: 'Paragraph',
    rows: [
      { command: null, title: 'Copy', group: 'copy', run: () => {} },
      { command: null, title: 'Copy as…', group: 'copy', run: copyAs },
      {
        command: null,
        title: 'Copy as, later…',
        group: 'copy',
        run: async () => {
          await new Promise((resolve) => setTimeout(resolve, 5));
          copyAs();
        },
      },
      { command: null, title: 'Edit', run: () => {} },
    ],
  });
}

test('a row that opens a menu opens it in the menu\'s place, its head led by the back mark; ← and Backspace go back', () => {
  openFirst();
  assert.equal(head(), 'Paragraph');
  assert.deepEqual(titles(), ['Edit', 'Copy', 'Copy as…', 'Copy as, later…'], 'Do first, then Copy');
  assert.equal(menuEl()?.children.filter((c) => c.getAttribute('role') === 'separator').length, 1, 'a rule between the two groups');
  const first = corner();
  for (const key of ['Backspace', 'ArrowLeft']) {
    click('Copy as…');
    assert.equal(head(), '‹ Copy as');
    assert.deepEqual(titles(), ['Plain']);
    assert.deepEqual(corner(), first, 'at the first menu\'s corner, not where it asked to open');
    assert.equal(verbMenuHasBack(), true);
    press(key);
    assert.equal(head(), 'Paragraph', `${key}: the first menu again`);
    assert.deepEqual(titles(), ['Edit', 'Copy', 'Copy as…', 'Copy as, later…']);
    assert.deepEqual(corner(), first);
    assert.equal(verbMenuHasBack(), false);
  }
  click('Copy as…');
  press('Escape');
  assert.equal(verbMenuIsOpen(), false, 'Esc closes both');
});

test('a menu a row opens after it awaits is still that row\'s second menu; one the reader opens meanwhile is not', async () => {
  openFirst();
  click('Copy as, later…');
  assert.equal(verbMenuIsOpen(), false);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(head(), '‹ Copy as');
  press('Backspace');
  assert.equal(head(), 'Paragraph');
  closeVerbMenu();
  // The reader presses a key before the row's menu comes: the menu that comes is a first menu of its own.
  openFirst();
  click('Copy as, later…');
  press('x');
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(head(), 'Copy as', 'no back mark');
  assert.equal(verbMenuHasBack(), false);
  assert.deepEqual(corner(), ['900px', '580px'], 'where it asked to open, flipped up to stay in the window');
  closeVerbMenu();
});

test('a menu with nothing in it does not open; ← in a first menu closes it and leaves the key to its work', () => {
  assert.equal(openVerbMenu({ x: 1, y: 1 }, ctx, { registered: [], rows: [], label: 'Empty' }), false);
  openFirst();
  press('ArrowLeft');
  assert.equal(verbMenuIsOpen(), false);
});

test('what follows a row that ran: once, after a row of the menu or of its second menu, never when a row opened that menu', () => {
  let ran = 0;
  const first = (): void => {
    openVerbMenu({ x: 40, y: 50 }, ctx, {
      registered: [],
      label: 'A file',
      ran: () => void ran++,
      rows: [
        { command: null, title: 'Open', run: () => {} },
        { command: null, title: 'Copy as…', group: 'copy', run: () => void openVerbMenu({ x: 1, y: 1 }, ctx, { registered: [], rows: [{ command: null, title: 'Plain', run: () => {} }], label: 'Copy as' }) },
      ],
    });
  };
  first();
  click('Open');
  assert.equal(ran, 1);
  first();
  click('Copy as…');
  assert.equal(ran, 1, 'the second menu is up');
  press('Backspace');
  click('Copy as…');
  click('Plain');
  assert.equal(ran, 2, 'a row of the second menu ran');
  first();
  press('Escape');
  assert.equal(ran, 2, 'nothing ran');
});
