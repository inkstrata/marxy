// Nothing dead in the frame: each surface's own menu, by right-click. The window's menu where the frame has nothing of
// its own (the rail's empty stretch, the page with no document); the tab row's end and its `+` (Tabs, with All tabs… a
// second menu in place); the unsaved chip; a heading on the spine or in the address; the verb bar (the part's menu, as
// Enter opens it); a notice; the divider; a sheet or a dialog (its menu drawn over it). Every head names what was clicked,
// every key comes from the keymap, and every surface takes its menu back when it goes. Playwright WebKit, the whole app over the memory shell.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { TRANSFORMS } from '../../../packages/core/src/index.ts';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
after(() => closeHarness());

const NOTES = '/r/notes.md';
const PLAN = '/r/plan.md';
const FILES = {
  [NOTES]: '# Notes\n\nThe first words.\n\n## Scope\n\nWhat is in scope.\n\n## Rollback\n\nPut it back.\n',
  [PLAN]: '# Plan\n\nThe first word of the plan.\n',
};
const MENU = '.marxy-verb-menu';

/** The open menu: its head, its rows' titles in the groups its rules divide, and each row's key as shown; null with none up. */
const menuOf = (page) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const groups = [[]];
    const keys = {};
    for (const child of el.children) {
      if (child.getAttribute('role') === 'separator') groups.push([]);
      else if (child.getAttribute('role') === 'menuitem') {
        const title = child.querySelector('.marxy-verb-menu-title').textContent;
        groups.at(-1).push(title);
        const key = child.querySelector('.marxy-verb-menu-key[aria-hidden="true"]')?.textContent;
        if (key) keys[title] = key;
      }
    }
    return { head: el.querySelector('.marxy-verb-menu-head')?.textContent ?? null, groups, keys };
  }, MENU);

/** Whether the open menu is what the pointer meets at its middle and at each row: nothing lies over it. */
const menuOnTop = (page) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel);
    const boxes = [el, ...el.querySelectorAll('[role="menuitem"]')].map((n) => n.getBoundingClientRect());
    return boxes.every((r) => el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)));
  }, MENU);

async function opened(page) {
  await page.waitForSelector(MENU);
  assert.ok(await menuOnTop(page), 'nothing lies over the menu');
  return menuOf(page);
}

async function closed(page) {
  await page.keyboard.press('Escape');
  await page.waitForFunction((sel) => !document.querySelector(sel), MENU);
}

/** The middle of `selector`'s first element, or the point `at` gives from its box. */
const pointOf = (page, selector, at) =>
  page.evaluate(([s, at]) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return at === 'end' ? { x: r.right - 4, y: r.top + r.height / 2 } : { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, [selector, at]);

async function rightClickAt(page, point) {
  await page.mouse.click(point.x, point.y, { button: 'right' });
  return opened(page);
}

const rightClick = async (page, selector, at) => rightClickAt(page, await pointOf(page, selector, at));

const runRow = (page, title) => page.locator(`${MENU} [role="menuitem"]`, { has: page.locator('.marxy-verb-menu-title', { hasText: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) }).click();

/** The key the keymap gives command `id`, as a menu row shows it on this platform. */
const keyOf = (page, id) =>
  page.evaluate(async (id) => {
    const { keyLabel } = await import('/src/palette/commands.ts');
    const { isMac } = await import('/src/platform.ts');
    const spec = window.__marxyHandle.keymap().shown(id);
    return spec === undefined ? undefined : keyLabel(spec, isMac());
  }, id);

/** What the shell's pasteboard was given, as text. */
const pasted = (page) =>
  page.evaluate(() => {
    const dec = new TextDecoder();
    return window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').map((c) => dec.decode(c.args[0][0].bytes));
  });

/** Counts the menus surfaces have given and not taken back: `window.__given()`; `window.__unwatch()` stops counting. */
const watchGiven = (page) =>
  page.evaluate(() => {
    const menus = window.__marxyHandle.contextMenus();
    const live = new Set();
    const provide = menus.provideMenu;
    window.__unwatch = () => (menus.provideMenu = provide);
    menus.provideMenu = (el, provider) => {
      const off = provide.call(menus, el, provider);
      const mark = {};
      live.add(mark);
      return () => {
        live.delete(mark);
        off();
      };
    };
    window.__given = () => live.size;
  });

/** The window's own rows as the browser build has them (no Open… without a system dialog, no closed tab to reopen). */
const WINDOW = [['New'], ['Open beside…', 'Split this document'], ['Print…'], ['The page alone', 'The left section', 'Look', 'Settings'], ['All actions…']];

test('the window\'s menu: the rail\'s empty stretch has it after Arrange the rail…, each key from the keymap', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    const menu = await rightClick(page, '.marxy-rail .marxy-rail-grow');
    assert.equal(menu.head, 'Rail');
    assert.deepEqual(menu.groups, [['Arrange the rail…', ...WINDOW[0]], ...WINDOW.slice(1)]);
    for (const [title, id] of [['New', 'document.new'], ['Open beside…', 'view.open-beside'], ['The page alone', 'view.toggle-workspace'], ['The left section', 'view.toggle-drawer'], ['Settings', 'view.settings'], ['All actions…', 'line.commands']]) {
      const want = await keyOf(page, id);
      assert.ok(want, `${id} has a key`);
      assert.equal(menu.keys[title], want, `${title} shows its command's key`);
    }
    // A row is its command: The left section cycles the left section as Mod+B does.
    const before = await page.evaluate(() => document.body.getAttribute('data-marxy-left'));
    await runRow(page, 'The left section');
    await page.waitForFunction((b) => document.body.getAttribute('data-marxy-left') !== b, before);
  });
});

test('the tab row\'s end and its +: Tabs, with All tabs… a second menu in place, and back', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await page.evaluate((p) => window.__marxyHandle.open(p), PLAN);
    await page.waitForFunction(() => window.__marxyHandle.frame().tabs.model.tabs.length === 2);
    const end = await rightClick(page, '.marxy-tabbar .marxy-tabbar-grow');
    assert.equal(end.head, 'Tabs');
    assert.deepEqual(end.groups, [['New'], ['Split this document'], ['All tabs…']]);
    assert.equal(end.keys.New, await keyOf(page, 'document.new'));
    await closed(page);
    const plus = await rightClick(page, '.marxy-tabbar .marxy-tab-new');
    assert.deepEqual(plus, end, 'the + opens the same menu');
    await runRow(page, 'All tabs…');
    await page.waitForFunction((sel) => document.querySelector(`${sel} .marxy-verb-menu-back`), MENU);
    const all = await menuOf(page);
    assert.equal(all.head, '‹ 2 tabs');
    assert.deepEqual(all.groups, [['notes.md', 'plan.md']]);
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction((sel) => document.querySelector(`${sel} .marxy-verb-menu-head`)?.textContent === 'Tabs', MENU);
    await runRow(page, 'All tabs…');
    await page.waitForFunction((sel) => document.querySelector(`${sel} .marxy-verb-menu-back`), MENU);
    await runRow(page, 'notes.md');
    await page.waitForFunction((p) => window.__marxyHandle.currentPath() === p, NOTES);
  });
});

test('the unsaved chip: Save, Read changes, Discard changes, as their keys run them', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await page.evaluate(() => {
      const h = window.__marxyHandle;
      return h.dispatch({ type: 'apply', range: { start: 2, end: 7 }, replacement: 'Jottings', label: 'edit', baseVersion: h.document().snapshot().version });
    });
    const unsaved = '[data-marxy-head="0"] .marxy-head-chip[data-marxy-chip="unsaved"]:not([hidden])';
    await page.waitForSelector(unsaved);
    const menu = await rightClick(page, unsaved);
    assert.equal(menu.head, 'notes.md');
    assert.deepEqual(menu.groups, [['Save', 'Read changes', 'Discard changes']]);
    assert.equal(menu.keys.Save, await keyOf(page, 'document.save'));
    assert.equal(menu.keys['Read changes'], await keyOf(page, 'changes.read'));
    await runRow(page, 'Discard changes');
    await page.waitForFunction(() => !window.__marxyHandle.document().snapshot().dirty);
  });
});

/** The middle of each heading's tick on the first pane's spine. */
const tickPoints = (page) =>
  page.evaluate(() => [...document.querySelectorAll('[data-marxy-pane="0"] .marxy-spine-tick')].map((t) => {
    const r = t.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }));

test('a heading in the address opens its section\'s menu, as its tick on the spine does', async () => {
  const long = `# Notes\n\n## Scope\n\n${'What is in scope.\n\n'.repeat(120)}`;
  await withFrame({ files: { [NOTES]: long }, open: [NOTES] }, async (page) => {
    await page.evaluate(() => window.scrollTo(0, 900));
    const crumb = '[data-marxy-head="0"] [data-marxy-crumb="section"]:last-child:not([hidden])';
    await page.waitForFunction((s) => document.querySelector(s)?.textContent === 'Scope', crumb);
    const menu = await rightClick(page, crumb);
    assert.deepEqual([menu.head, menu.groups], ['Section · Scope', [['Go to it'], ['Copy section'], ['Fold it']]]);
    await runRow(page, 'Copy section');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    assert.deepEqual(await pasted(page), [long.slice(long.indexOf('## Scope'))]);
  });
});

/** Source open in the focused pane and its caret in it; what is typed from here is not folded into the store. */
async function inSource(page, mod) {
  await page.keyboard.press(`${mod}+e`);
  await page.waitForFunction(() => document.querySelector('.cm-editor .cm-content'));
  await page.click('.cm-editor .cm-line >> nth=0');
}
const crumbOf = (page, words) => page.locator('[data-marxy-head="0"] [data-marxy-crumb="section"]', { hasText: new RegExp(`^${words}$`) });
async function rightClickCrumb(page, words) {
  await crumbOf(page, words).waitFor();
  assert.equal(await page.evaluate(() => window.__marxyHandle.hasUnfoldedSource()), true, 'what was typed is not in the store yet');
  await crumbOf(page, words).click({ button: 'right' });
  return opened(page);
}

test('a heading\'s menu in Source copies the section with what was just typed, and goes to where the typing moved it', async () => {
  const long = `# Notes\n\n## Scope\n\n${'What is in scope.\n\n'.repeat(120)}## Rollback\n\n${'Put it back.\n\n'.repeat(120)}`;
  await withFrame({ files: { [NOTES]: long }, open: [NOTES] }, async (page, { mod }) => {
    await inSource(page, mod);
    await page.keyboard.press(`${mod}+Home`);
    await page.keyboard.type('Typed above everything. ');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.press(`${mod}+End`);
    await page.keyboard.type('TYPED-NOW');
    const menu = await rightClickCrumb(page, 'Rollback');
    assert.deepEqual([menu.head, menu.groups], ['Section · Rollback', [['Go to it'], ['Copy section']]]);
    await runRow(page, 'Copy section');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    assert.deepEqual((await pasted(page)).map((s) => s.trimEnd()), [`${long.slice(long.indexOf('## Rollback'))}TYPED-NOW`]);

    // Again with typing above, not folded: Go to it lands on the heading, not on the bytes it had.
    await page.click('.cm-editor .cm-line >> nth=-1');
    await page.keyboard.press(`${mod}+Home`);
    await page.keyboard.type('More words, typed above all of it, so the heading is further down than it was. ');
    await page.keyboard.press(`${mod}+End`);
    await rightClickCrumb(page, 'Rollback');
    await runRow(page, 'Go to it');
    await page.waitForFunction(() => !window.__marxyHandle.hasUnfoldedSource());
    await page.waitForFunction(() => {
      const { text } = window.__marxyHandle.document().snapshot().buffer;
      return text.startsWith('More words') && window.__marxyHandle.sourceHarness().byteOffset === text.indexOf('## Rollback');
    }, null, { timeout: 15_000 });
  });
});

test('of headings that repeat, Copy section takes the one its menu names, with releases typed in above and below it', async () => {
  const log = '# Log\n\n## 1.0\n\n### Fixed\n\n- the first\n\n## 0.9\n\n### Fixed\n\n- the older\n';
  await withFrame({ files: { [NOTES]: log }, open: [NOTES] }, async (page) => {
    await page.waitForSelector('[data-marxy-pane="0"] .marxy-spine:not([hidden]) .marxy-spine-tick');
    // The spine's ticks: the title, 1.0, its Fixed, 0.9, its Fixed.
    const menu = await rightClickAt(page, (await tickPoints(page))[2]);
    assert.equal(menu.head, 'Section · Fixed');
    // Changed while the menu is up: what 1.0 said is under 0.9.9 now, a new item under 1.0, and one more release at the end.
    await page.evaluate(async (text) => {
      const store = window.__marxyHandle.document();
      const { bytes } = store.snapshot().buffer;
      await store.apply({ range: { start: 0, end: bytes.length }, replacement: text, label: 'typed', baseVersion: store.snapshot().version });
    }, log.replace('- the first', '- the next\n\n## 0.9.9\n\n### Fixed\n\n- the first').concat('\n## 0.8\n\n### Fixed\n\n- the oldest\n'));
    await runRow(page, 'Copy section');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    assert.deepEqual((await pasted(page)).map((s) => s.trimEnd()), ['### Fixed\n\n- the first']);
  });
});

test('a heading typed away in Source under its open menu: the menu says so, and copies nothing; then the address has it no more', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page, { mod }) => {
    await inSource(page, mod);
    await page.keyboard.press(`${mod}+End`);
    await page.keyboard.type('More.');
    await rightClickCrumb(page, 'Notes');
    await page.evaluate(async () => {
      const { view } = (await import('/src/source/editor.ts')).activeSourceEditor();
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: 'No headings now.' }, userEvent: 'input.type' });
    });
    await crumbOf(page, 'Notes').waitFor({ state: 'detached' });
    await runRow(page, 'Copy section');
    const said = page.locator('[data-marxy-pane="0"] .marxy-notice', { hasText: 'gone or can’t be told apart' });
    await said.waitFor();
    assert.match(await said.textContent(), /§ Notes is gone or can’t be told apart · nothing was copied/);
    assert.deepEqual(await pasted(page), []);
  });
});

test('the spine: a heading\'s section to go to, copy or fold; above the first heading, the document\'s menu', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await page.waitForSelector('[data-marxy-pane="0"] .marxy-spine:not([hidden]) .marxy-spine-tick');
    const ticks = await tickPoints(page);
    assert.equal(ticks.length, 3);
    const scope = await rightClickAt(page, ticks[1]);
    assert.deepEqual(scope, { head: 'Section · Scope', groups: [['Go to it'], ['Copy section'], ['Fold it']], keys: {} });
    await runRow(page, 'Copy section');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    assert.deepEqual(await pasted(page), ['## Scope\n\nWhat is in scope.\n\n']);
    await rightClickAt(page, ticks[1]);
    await runRow(page, 'Fold it');
    await page.waitForFunction(() => document.querySelector('[data-marxy-pane="0"] .marxy-article [data-marxy-folded]'));
    // Folded, the row says what it does now.
    const again = await rightClickAt(page, (await tickPoints(page))[1]);
    assert.deepEqual(again.groups.at(-1), ['Unfold it']);
    await runRow(page, 'Unfold it');
    await page.waitForFunction(() => !document.querySelector('[data-marxy-pane="0"] .marxy-article [data-marxy-folded]'));
    // Above the first tick: the document's menu, the head's.
    const top = await page.evaluate(() => document.querySelector('[data-marxy-pane="0"] .marxy-spine').getBoundingClientRect().top);
    const doc = await rightClickAt(page, { x: ticks[0].x, y: Math.min(top + 1, ticks[0].y - 6) });
    assert.equal(doc.head, 'notes.md');
  });
});

test('the verb bar: a right-click opens the part\'s menu, the one Enter opens', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.selection.selectAt(document.querySelector('[data-marxy-pane="0"] .marxy-article p'), { link: 'select' }));
    await page.waitForSelector('.marxy-verb-bar:not([hidden]) .marxy-verb-bar-verb');
    await page.keyboard.press('Enter');
    const enter = await opened(page);
    await closed(page);
    const bar = await rightClick(page, '.marxy-verb-bar .marxy-verb-bar-where');
    assert.deepEqual(bar, enter);
  });
});

test('a notice: its buttons, Copy its text, Dismiss', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await page.evaluate(async () => {
      const { notify } = await import('/src/notices/index.ts');
      window.__pressed = 0;
      notify({ kind: 'info', text: 'The plan moved on disk', actions: [{ label: 'Show it', onClick: () => window.__pressed++ }] });
    });
    const pill = '[data-marxy-pane="0"] .marxy-notice';
    await page.waitForSelector(pill);
    const menu = await rightClick(page, `${pill} .marxy-notice-text`);
    assert.equal(menu.head, 'The plan moved on disk');
    assert.deepEqual(menu.groups, [['Show it'], ['Copy its text'], ['Dismiss']]);
    await runRow(page, 'Show it');
    await page.waitForFunction(() => window.__pressed === 1);
    await rightClick(page, `${pill} .marxy-notice-text`);
    await runRow(page, 'Copy its text');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    assert.deepEqual(await pasted(page), ['The plan moved on disk']);
    await rightClick(page, `${pill} .marxy-notice-kind`);
    await runRow(page, 'Dismiss');
    await page.waitForFunction((p) => !document.querySelector(p), pill);
  });
});

test('the divider: Panes, each a step its keys take; taken back with the pane, as the pane\'s spine and notices are', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await watchGiven(page);
    const given = await page.evaluate(() => window.__given());
    await page.evaluate((p) => window.__marxyHandle.panes().openIn('other', p), PLAN);
    await page.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2 && document.querySelector('.marxy-divider') && document.querySelector('[data-marxy-head="1"]'));
    // The second pane's head, crumbs, spine and notices, and the divider: five more menus given.
    assert.equal(await page.evaluate(() => window.__given()), given + 5, 'the pane and the divider gave their menus');
    // With the left pane focused: it can be widened and narrowed, and is even already.
    await page.evaluate(() => window.__marxyHandle.panes().focus(window.__marxyHandle.panes().panes[0]));
    const panes = await rightClick(page, '.marxy-divider');
    assert.deepEqual(panes, { head: 'Panes', groups: [['Widen this', 'Narrow this'], ['Close the other pane']], keys: {} });
    const ratio = () => page.evaluate(() => window.__marxyHandle.panes().ratio);
    const was = await ratio();
    await runRow(page, 'Widen this');
    await page.waitForFunction((r) => window.__marxyHandle.panes().ratio > r, was);
    const evened = await rightClick(page, '.marxy-divider');
    assert.deepEqual(evened.groups[0], ['Even them', 'Widen this', 'Narrow this']);
    await runRow(page, 'Even them');
    await page.waitForFunction((r) => Math.abs(window.__marxyHandle.panes().ratio - r) < 0.001, was);
    // The menu key on the divider, which takes the focus, opens the same menu.
    await page.focus('.marxy-divider');
    await page.keyboard.press('ContextMenu');
    assert.equal((await opened(page)).head, 'Panes');
    await runRow(page, 'Close the other pane');
    await page.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1 && !document.querySelector('.marxy-divider'));
    assert.equal(await page.evaluate(() => window.__given()), given, 'every menu the pane and the divider gave is taken back');
    await page.evaluate(() => window.__unwatch());
  });
});

test('a sheet shown modal: the menu is drawn inside it, over it, with its buttons and Close', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page, { mod }) => {
    await page.keyboard.press(`${mod}+Slash`);
    await page.waitForSelector('#marxy-palette[open] .marxy-palette-row');
    // The Line is modal too: a command row's menu is Run; its foot, the Line's own menu, is Close.
    const title = await page.evaluate(() => document.querySelector('#marxy-palette .marxy-palette-row .marxy-palette-title').textContent);
    const line = await rightClick(page, '#marxy-palette .marxy-palette-row');
    assert.deepEqual({ head: line.head, groups: line.groups }, { head: title, groups: [['Run']] });
    await closed(page);
    assert.deepEqual((await rightClick(page, '#marxy-palette .marxy-palette-foot')).groups, [['Close']]);
    await closed(page);
    // A file is the file menu; Open beside opens it in the other pane, and the Line closes.
    await page.locator('#marxy-palette .marxy-palette-query').fill('plan');
    const file = page.locator('#marxy-palette .marxy-palette-row', { has: page.locator('.marxy-palette-title', { hasText: /^Plan$/ }) }).first();
    await file.waitFor();
    const box = await file.boundingBox();
    const fileMenu = await rightClickAt(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    assert.equal(fileMenu.head, 'plan.md');
    assert.deepEqual(fileMenu.groups.slice(0, 2), [['Open'], ['Open beside', 'Show in columns', 'Read as…']], 'the file menu, as Places gives it');
    await runRow(page, 'Open beside');
    await page.waitForFunction((p) => window.__marxyHandle.panes().panes[1]?.path() === p && !document.getElementById('marxy-palette').open, PLAN);
    await page.keyboard.press(`${mod}+Slash`);
    await page.waitForSelector('#marxy-palette[open] .marxy-palette-row');
    const name = TRANSFORMS[0].name;
    await page.locator('#marxy-palette .marxy-palette-query').fill(`>Transform: ${name}`);
    const row = page.locator('#marxy-palette .marxy-palette-title').filter({ hasText: new RegExp(`^Transform: ${name}$`) });
    await row.waitFor();
    await row.click();
    await page.waitForSelector('#marxy-transform[open]');
    const at = await pointOf(page, '#marxy-transform .marxy-transform-title');
    // A menu put in the window, as every menu was, lies under the sheet: the top layer is above any z-index.
    const under = await page.evaluate(({ x, y }) => {
      const probe = document.createElement('div');
      probe.className = 'marxy-verb-menu marxy-surface';
      probe.style.left = `${x - 20}px`;
      probe.style.top = `${y - 10}px`;
      probe.style.width = '80px';
      probe.style.height = '40px';
      document.body.append(probe);
      const hit = document.elementFromPoint(x, y);
      probe.remove();
      return hit !== probe && !probe.contains(hit);
    }, at);
    assert.ok(under, 'a menu outside the dialog is drawn under it');
    const menu = await rightClickAt(page, at);
    assert.equal(menu.head, await page.evaluate(() => document.getElementById('marxy-transform-title').textContent.replace(/\s+/g, ' ').trim()));
    assert.ok(menu.groups[0].length > 0, `the sheet's buttons: ${menu.groups[0]}`);
    assert.deepEqual(menu.groups.at(-1), ['Close']);
    const top = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { inside: el.closest('dialog')?.id ?? null, over: el.contains(hit) };
    }, MENU);
    assert.deepEqual(top, { inside: 'marxy-transform', over: true }, 'drawn inside the sheet, over it');
    await runRow(page, 'Close');
    await page.waitForFunction(() => !document.getElementById('marxy-transform')?.open);
    assert.equal(await page.evaluate((sel) => document.querySelector(sel), MENU), null);
  });
});

const LINE_ROW = '#marxy-palette .marxy-palette-row';
/** The Line on Go with `words` typed, and its row whose title is `title`. */
async function lineOn(page, mod, words, title) {
  await page.keyboard.press(`${mod}+KeyK`);
  await page.waitForSelector('#marxy-palette[open]');
  await page.locator('#marxy-palette .marxy-palette-query').fill(words);
  const row = page.locator(LINE_ROW, { has: page.locator('.marxy-palette-title', { hasText: new RegExp(`^${title}$`) }) }).first();
  await row.waitFor();
  return row;
}

test('a row of the Line: the list drawn again under its menu, the menu still runs the row it names', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page, { mod }) => {
    const row = await lineOn(page, mod, 'new', 'New file');
    await row.click({ button: 'right' });
    assert.equal((await opened(page)).head, 'New file');
    const place = await row.evaluate((el, s) => [...document.querySelectorAll(s)].indexOf(el), LINE_ROW);
    // Two files that match appear in the folder, above the command.
    await page.evaluate(async () => {
      const { shell } = window.__marxyHandle;
      for (const path of ['/r/new-a.md', '/r/new-b.md']) await shell.writeFileAtomic(path, new TextEncoder().encode('Words.\n'));
      shell.emit(['/r/new-a.md', '/r/new-b.md'].map((path) => ({ kind: 'created', path })));
    });
    await page.waitForFunction(([s, i]) => /^new-[ab]/i.test(document.querySelectorAll(s)[i]?.querySelector('.marxy-palette-title')?.textContent ?? ''), [LINE_ROW, place]);
    assert.equal((await menuOf(page)).head, 'New file', 'the menu is still up');
    await page.locator(`${MENU} [role="menuitem"]`).first().click();
    await page.waitForFunction((p) => !document.getElementById('marxy-palette').open && window.__marxyHandle.currentPath() !== p, NOTES);
    assert.doesNotMatch(await page.evaluate(() => window.__marxyHandle.currentPath()), /new-[ab]\.md$/, 'New file ran, not the file that took its place');
  });
});

test('a heading\'s row in the Line: its menu opens the heading, here or beside, as Enter does', async () => {
  const LONG = '/r/long.md';
  const long = `# Long\n\n${'Words before it.\n\n'.repeat(200)}## Zebra crossing\n\n${'Words after it.\n\n'.repeat(200)}`;
  /** The heading's top in pane `slot` is inside the window: the page landed on it. */
  const landed = (page, slot) =>
    page.waitForFunction((n) => {
      const h = [...document.querySelectorAll(`[data-marxy-pane="${n}"] .marxy-article h2`)].find((e) => e.textContent.trim() === 'Zebra crossing');
      const top = h?.getBoundingClientRect().top;
      return top !== undefined && top > 0 && top < window.innerHeight;
    }, slot, { timeout: 30_000 });
  await withFrame({ files: { ...FILES, [LONG]: long }, open: [NOTES] }, async (page, { mod }) => {
    await (await lineOn(page, mod, 'zebra', 'Zebra crossing')).click({ button: 'right' });
    const menu = await opened(page);
    assert.deepEqual([menu.head, menu.groups], ['Zebra crossing', [['Open'], ['Open beside']]]);
    await runRow(page, 'Open');
    await page.waitForFunction((p) => window.__marxyHandle.currentPath() === p && !document.getElementById('marxy-palette').open, LONG);
    await landed(page, 0);
    await page.evaluate((p) => window.__marxyHandle.open(p), NOTES);
    await page.waitForFunction((p) => window.__marxyHandle.currentPath() === p, NOTES);
    await (await lineOn(page, mod, 'zebra', 'Zebra crossing')).click({ button: 'right' });
    await opened(page);
    await runRow(page, 'Open beside');
    await page.waitForFunction((p) => window.__marxyHandle.panes().panes[1]?.path() === p, LONG);
    await landed(page, 1);
  });
});

test('the look at hand and Export, a sheet that is no dialog element: their buttons and Close, over them', async () => {
  const BIN = '/r/index.tmk';
  await withFrame({ files: { ...FILES, [BIN]: 'TMK1\u0000\u0001\u0002\u0000' }, open: [NOTES] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.commands().find((c) => c.id === 'look.pop').run());
    await page.waitForSelector('.marxy-look-pop');
    const look = await rightClick(page, '.marxy-look-pop .marxy-look-pop-why');
    assert.deepEqual([look.head, look.groups], ['Look', [['Open Look'], ['Close']]]);
    await runRow(page, 'Close');
    await page.waitForSelector('.marxy-look-pop', { state: 'detached' });

    await page.evaluate((p) => window.__marxyHandle.open(p), BIN);
    await page.waitForSelector('.marxy-fcard');
    await page.evaluate(() => window.__marxyHandle.commands().find((c) => c.id === 'document.export').run({}));
    await page.waitForSelector('.marxy-export-go');
    const sheet = await rightClick(page, '.marxy-export-head h2');
    assert.deepEqual([sheet.head, sheet.groups], ['Export index.tmk', [['Save…'], ['Close']]]);
    await closed(page);
    assert.ok(await page.$('.marxy-export-scrim'), 'Esc closed the menu and left the sheet');
    await rightClick(page, '.marxy-export-head h2');
    await runRow(page, 'Close');
    await page.waitForSelector('.marxy-export-scrim', { state: 'detached' });
  });
});

test('from the drawer lying over the page of a narrow window, the menu is over the drawer', async () => {
  await withFrame({ files: FILES, open: [NOTES], viewport: { width: 760, height: 800 } }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.frame().left.show('outline'));
    await page.waitForFunction(() => document.body.getAttribute('data-marxy-drawer') === 'over' && document.querySelector('.marxy-drawer .marxy-l-prow')?.getBoundingClientRect().width > 0);
    await rightClick(page, '.marxy-drawer .marxy-l-prow');
    assert.equal(await page.evaluate(() => document.body.getAttribute('data-marxy-drawer')), 'over', 'the drawer is still there under it');
  });
});

test('the divider beside a kit\'s panel gives the Side back, and the document stays', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.commands().find((c) => c.id === 'look.open').run());
    await page.waitForSelector('[data-marxy-side-panel="look"]');
    // The panel covers the half of the divider's grip that is on its side.
    const menu = await rightClickAt(page, await page.evaluate(() => {
      const r = document.querySelector('.marxy-divider').getBoundingClientRect();
      return { x: r.left + 1, y: r.top + r.height / 2 };
    }));
    assert.equal(menu.head, 'Panes');
    assert.deepEqual(menu.groups.at(-1), ['Give back the Side']);
    await runRow(page, 'Give back the Side');
    await page.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1);
    assert.equal(await page.evaluate(() => window.__marxyHandle.currentPath()), NOTES);
  });
});
