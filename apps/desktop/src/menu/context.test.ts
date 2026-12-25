// The right-click's owner: one listener, which asks the nearest surface that gave a menu and passes outward only when that
// surface says the right-click is not its own; a field's right-click stays WebKit's; a surface takes its menu back; the
// keyboard asks from the focus, or from the row the focus names. And no other `contextmenu` listener is anywhere in the app.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { AppContext } from '../commands/registry.ts';
import { createContextMenus, type MenuAsk, type MenuProvider } from './context.ts';

/** Just enough of an element for the owner: its parent, a tag, an attribute or two. */
class FakeElement {
  readonly parentElement: FakeElement | null;
  readonly tag: string;
  readonly isContentEditable = false;
  readonly attrs = new Map<string, string>();
  constructor(tag: string, parent: FakeElement | null = null) {
    this.tag = tag;
    this.parentElement = parent;
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  closest(selector: string): FakeElement | null {
    const tags = selector.split(',').map((s) => s.trim());
    for (let el: FakeElement | null = this; el; el = el.parentElement) if (tags.includes(el.tag)) return el;
    return null;
  }
  contains(other: FakeElement): boolean {
    for (let el: FakeElement | null = other; el; el = el.parentElement) if (el === this) return true;
    return false;
  }
}

/** A document that keeps its listeners, so a test can fire a right-click and see whether it was prevented. */
function fakeDocument() {
  const listeners: { type: string; fn: (e: unknown) => void; signal?: AbortSignal }[] = [];
  const root = new FakeElement('html');
  const byId = new Map<string, FakeElement>();
  const doc = {
    documentElement: root,
    activeElement: null as FakeElement | null,
    addEventListener(type: string, fn: (e: unknown) => void, opts?: { signal?: AbortSignal }) {
      listeners.push({ type, fn, signal: opts?.signal });
    },
    getElementById: (id: string) => byId.get(id) ?? null,
  };
  const rightClick = (target: FakeElement, x = 5, y = 7): boolean => {
    let prevented = false;
    const event = { target, clientX: x, clientY: y, preventDefault: () => void (prevented = true) };
    for (const l of listeners) if (l.type === 'contextmenu' && !l.signal?.aborted) l.fn(event);
    return prevented;
  };
  return { doc, root, byId, rightClick, listeners };
}

function setUp(windowMenu?: () => null) {
  const fake = fakeDocument();
  const g = globalThis as Record<string, unknown>;
  // The owner tells an element and a field by their classes: the fake's stand in for them here.
  g.Element = FakeElement;
  g.HTMLElement = FakeElement;
  const life = new AbortController();
  const menus = createContextMenus({ document: fake.doc as unknown as Document, context: () => ({}) as AppContext, signal: life.signal, ...(windowMenu ? { windowMenu } : {}) });
  return { ...fake, menus, life };
}

/** A provider that writes down what it was asked and answers `answer`. */
function asked(log: string[], name: string, answer: null | undefined): MenuProvider {
  return (ask: MenuAsk) => {
    log.push(`${name} ${(ask.target as unknown as FakeElement).tag} ${ask.point === null ? 'keys' : `${ask.point.x},${ask.point.y}`}`);
    return answer;
  };
}

test('a right-click asks the nearest surface first, and the next one out only when it is not that surface\'s', () => {
  const { root, rightClick, menus } = setUp();
  const panel = new FakeElement('div', root);
  const row = new FakeElement('span', panel);
  const log: string[] = [];
  menus.provideMenu(root as unknown as Element, asked(log, 'root', undefined));
  const offPanel = menus.provideMenu(panel as unknown as Element, asked(log, 'panel', undefined));
  assert.equal(rightClick(row), true, 'WebKit\'s menu never shows outside a field');
  assert.deepEqual(log, ['panel span 5,7', 'root span 5,7'], 'not the panel\'s: asked further out');
  log.length = 0;
  offPanel();
  menus.provideMenu(panel as unknown as Element, asked(log, 'taken', null));
  rightClick(row);
  assert.deepEqual(log, ['taken span 5,7'], 'the surface took it: nothing further out is asked');
});

test('a field\'s right-click is WebKit\'s, and no surface is asked', () => {
  const { root, rightClick, menus } = setUp();
  const field = new FakeElement('input', new FakeElement('div', root));
  const log: string[] = [];
  menus.provideMenu(root as unknown as Element, asked(log, 'root', undefined));
  assert.equal(rightClick(field), false);
  assert.deepEqual(log, []);
});

test('a surface takes its menu back, and only its own', () => {
  const { root, rightClick, menus } = setUp();
  const tab = new FakeElement('div', root);
  const log: string[] = [];
  const offFirst = menus.provideMenu(tab as unknown as Element, asked(log, 'first', null));
  menus.provideMenu(tab as unknown as Element, asked(log, 'second', null));
  offFirst();
  rightClick(tab);
  assert.deepEqual(log, ['second div 5,7'], 'taking back a menu another gave since leaves that one');
  log.length = 0;
  const offThird = menus.provideMenu(tab as unknown as Element, asked(log, 'third', null));
  offThird();
  rightClick(tab);
  assert.deepEqual(log, [], 'taken back: no longer asked');
});

test('where no surface answers, the window\'s menu is asked; a surface that took the right-click keeps it', () => {
  let asks = 0;
  const { root, rightClick, menus } = setUp(() => {
    asks++;
    return null;
  });
  const pane = new FakeElement('div', root);
  const spot = new FakeElement('span', pane);
  const log: string[] = [];
  menus.provideMenu(pane as unknown as Element, asked(log, 'pane', undefined));
  assert.equal(rightClick(spot), true, 'WebKit\'s menu never shows');
  assert.equal(asks, 1, 'nothing answered: the window\'s menu');
  menus.provideMenu(pane as unknown as Element, asked(log, 'taken', null));
  rightClick(spot);
  assert.equal(asks, 1, 'taken: the window\'s is not asked');
  assert.equal(menus.windowMenu(), null);
  assert.equal(asks, 2, 'a surface asks for it to put after its own rows');
});

test('the keys ask from the focus, or from the row the focus names, with no point', () => {
  const { doc, root, byId, menus } = setUp();
  const grid = new FakeElement('table', root);
  const cell = new FakeElement('td', new FakeElement('tbody', grid));
  byId.set('c1', cell);
  const log: string[] = [];
  menus.provideMenu(root as unknown as Element, asked(log, 'root', undefined));
  doc.activeElement = grid;
  assert.equal(menus.openAtFocus(), false);
  assert.deepEqual(log, ['root table keys']);
  log.length = 0;
  grid.attrs.set('aria-activedescendant', 'c1');
  menus.openAtFocus();
  assert.deepEqual(log, ['root td keys'], 'the named row is what has the focus');
  log.length = 0;
  doc.activeElement = null;
  menus.openAtFocus();
  assert.deepEqual(log, ['root html keys'], 'nothing focused: the window');
});

test('the listener goes with the app', () => {
  const { root, rightClick, menus, life } = setUp();
  const log: string[] = [];
  menus.provideMenu(root as unknown as Element, asked(log, 'root', undefined));
  life.abort();
  assert.equal(rightClick(root), false);
  assert.deepEqual(log, []);
});

test('nothing but the owner listens for a right-click', () => {
  const src = fileURLToPath(new URL('..', import.meta.url));
  const owner = join('menu', 'context.ts');
  const found: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.(ts|mts|js|mjs)$/.test(entry.name) && !/\.test\.(ts|mjs)$/.test(entry.name)) {
        const name = relative(src, path);
        // `contextmenu` as an event name (a listener, `oncontextmenu`, a dispatched event), outside comments; the key is `ContextMenu`.
        const code = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
        if (/['"`]contextmenu['"`]|oncontextmenu/.test(code) && name !== owner) found.push(name.split(sep).join('/'));
      }
    }
  };
  walk(src);
  assert.deepEqual(found, [], 'a surface gives its menu with provideMenu (menu/context.ts) instead of listening itself');
});
