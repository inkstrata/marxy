// The right-click's menus, surface by surface: the page, the rail (the Drawer's are context-menus-drawer.test.mjs), a tab, a table lens cell and a transcript's turn. Each
// opens where it does (at the pointer, or for a tab under the tab) with the rows it has, and the menu key and Shift+F10
// open the same menu from the keyboard where one is focused, under what has the focus. Every menu has one shape: a head
// that names what it acts on, its rows in groups in one order with a rule between, and a second menu (Copy as…, Sort
// by…) that opens in its place, ← and Backspace going back. The page's right-click opens what Enter does, the bar's verbs
// with it, and a link's own verbs lead on a link. Outside a field no right-click shows WebKit's own menu; inside one it
// does. Playwright WebKit, the whole app over the memory shell.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
after(() => closeHarness());

const SESSION = readFileSync(new URL('../../../fixtures/corpus/40-session.jsonl', import.meta.url), 'utf8');
const RESULTS = readFileSync(new URL('../../../fixtures/corpus/37-results.csv', import.meta.url), 'utf8');
const DOC = '/r/doc.md';
const FILES = {
  [DOC]: '# Doc\n\nA first paragraph with [a link](other.md) inside it, long enough to click on.\n\nA second paragraph.\n\nA third with [the site](https://example.org/x) in it.\n',
  '/r/other.md': '# Other\n\nThe other file.\n',
  '/r/plan.md': '# Plan\n\n- [ ] one\n- [ ] two\n',
  '/r/results.csv': RESULTS,
  '/s/session.jsonl': SESSION,
};
const CONFIG = '[[kind]]\nglob = "/s/**"\nis = "transcript"\nread = true\n';
const MENU = '.marxy-verb-menu';
const TURN_GROUPS = [['Copy turn', 'Copy as…', 'Copy source lines', 'Copy prompts'], ['Jump to source'], ['Open in Source']];
const TURN_ROWS = TURN_GROUPS.flat();
const CELL_GROUPS = [['Copy', 'Copy as…', 'Copy source field'], ['Jump to source'], ['Open in Source', 'Column stats', 'Sort by…']];
const CELL_ROWS = CELL_GROUPS.flat();
/** A paragraph's verbs, the bar's among them, in the menu's groups: Do, Copy, Find, Change, This view. */
const PARAGRAPH_GROUPS = [['Edit'], ['Copy rich', 'Copy plain', 'Copy source', 'Copy as…', 'Copy with source', 'Print…'], ['Jump to source'], ['Collect', 'Write a note'], ['X-ray']];

/**
 * The open menu: what it is for, its head, its rows' titles, the same rows in the groups its rules divide, and where its
 * corner is; null with none up.
 */
const menuOf = (page) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const box = el.getBoundingClientRect();
    const groups = [[]];
    for (const child of el.children) {
      if (child.getAttribute('role') === 'separator') groups.push([]);
      else if (child.getAttribute('role') === 'menuitem') groups.at(-1).push(child.querySelector('.marxy-verb-menu-title').textContent);
    }
    return {
      label: el.getAttribute('aria-label'),
      head: el.querySelector('.marxy-verb-menu-head')?.textContent ?? null,
      rows: groups.flat(),
      groups,
      x: Math.round(box.left),
      y: Math.round(box.top),
    };
  }, MENU);

/** Clicks the open menu's row titled `title`. */
const runRow = (page, title) => page.locator(`${MENU} [role="menuitem"]`, { has: page.locator('.marxy-verb-menu-title', { hasText: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) }).click();

/** The shell's pasteboard writes, as text. */
const pasted = (page) =>
  page.evaluate(() => {
    const dec = new TextDecoder();
    return window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').map((c) => dec.decode(c.args[0][0].bytes));
  });

async function opened(page) {
  await page.waitForSelector(MENU);
  return menuOf(page);
}

async function closed(page) {
  await page.keyboard.press('Escape');
  await page.waitForFunction((sel) => !document.querySelector(sel), MENU);
}

/** The corner a menu at `at` has, when nothing flips it: the anchor itself. */
function assertAt(menu, at, what) {
  assert.ok(Math.abs(menu.x - Math.round(at.x)) <= 1 && Math.abs(menu.y - Math.round(at.y)) <= 1, `${what}: the menu at ${Math.round(at.x)},${Math.round(at.y)}, not ${menu.x},${menu.y}`);
}

const rectOf = (page, selector) =>
  page.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  }, selector);

const openHere = (page, path) => page.evaluate((p) => window.__marxyHandle.open(p), path);
const shown = (page, path) => page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, path);

test('the page: a right-click selects what a click would and opens the verbs at the pointer; the menu key and Shift+F10 open them under the selection', async () => {
  await withFrame({ files: FILES, open: [DOC] }, async (page) => {
    await page.waitForSelector('.marxy-article p a[href]');
    const para = await rectOf(page, '.marxy-article p');
    const at = { x: para.left + 12, y: para.top + para.height / 2 };
    await page.mouse.click(at.x, at.y, { button: 'right' });
    const menu = await opened(page);
    assert.deepEqual(menu.groups, PARAGRAPH_GROUPS, 'the verbs and the bar\'s, in the menu\'s groups, in its words');
    assert.equal(menu.label, 'Paragraph');
    assert.equal(menu.head, 'Paragraph', 'the head names what it acts on');
    assert.equal(await page.evaluate((sel) => document.querySelectorAll(`${sel} [role="separator"]`).length, MENU), PARAGRAPH_GROUPS.length - 1, 'a rule between two groups');
    assert.equal(await page.evaluate(() => document.activeElement?.querySelector('.marxy-verb-menu-title')?.textContent), 'Edit', 'the first row has the focus, never the head');
    await page.keyboard.press('ArrowUp');
    assert.equal(await page.evaluate(() => document.activeElement?.querySelector('.marxy-verb-menu-title')?.textContent), 'X-ray', 'up from the first row wraps to the last: the head is not a row');
    const chord = await page.evaluate((sel) => [...document.querySelectorAll(`${sel} [role="menuitem"]`)].find((r) => r.textContent.startsWith('Copy rich'))?.getAttribute('aria-keyshortcuts'), MENU);
    assert.match(chord ?? '', /^(Control|Meta)\+C$/, 'each row shows its key');
    assertAt(menu, at, 'a right-click on a paragraph');
    assert.equal(await page.evaluate(() => window.__marxyHandle.selection.state().selection.node?.type), 'paragraph', 'the paragraph is selected');
    await closed(page);
    for (const key of ['ContextMenu', 'Shift+F10']) {
      await page.keyboard.press(key);
      const again = await opened(page);
      assert.deepEqual(again.rows, menu.rows, `${key}: the same rows`);
      assert.equal(again.label, menu.label, `${key}: for the same thing`);
      assertAt(again, { x: para.left, y: para.bottom }, `${key}: under the paragraph`);
      await closed(page);
    }
    // Enter opens the same menu: one menu for the part, however it is asked for.
    await page.keyboard.press('Enter');
    const entered = await opened(page);
    assert.deepEqual(entered.groups, menu.groups, 'Enter: the same rows, in the same groups');
    assert.equal(entered.head, menu.head);
    await closed(page);
    // A link is selected, never followed.
    const link = await rectOf(page, '.marxy-article p a[href]');
    const onLink = { x: link.left + 4, y: link.top + link.height / 2 };
    await page.mouse.click(onLink.x, onLink.y, { button: 'right' });
    const linkMenu = await opened(page);
    assert.equal(linkMenu.head, 'other.md', 'the head names where the link leads');
    assert.deepEqual(linkMenu.groups[0], ['Go', 'Edit'], 'Go first: what a click on it does');
    assert.equal(linkMenu.groups[1][0], 'Open beside', 'then the file\'s: opened elsewhere');
    assert.equal(linkMenu.groups[2][0], 'Copy address', 'then what can be copied, its address first');
    assert.ok(!linkMenu.rows.includes('Open in the browser'), 'a file is not opened in the browser');
    assertAt(linkMenu, onLink, 'a right-click on a link');
    assert.equal(await page.evaluate(() => window.__marxyHandle.selection.state().selection.node?.type), 'link', 'the link is selected');
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().focused.path()), DOC, 'and not followed');
    await runRow(page, 'Copy address');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    assert.deepEqual(await pasted(page), ['other.md'], 'Copy address copies what the document writes');
    // The reader's drag is kept when the right-click lands inside it.
    await page.evaluate(() => {
      const text = [...document.querySelectorAll('.marxy-article p')][1].firstChild;
      const range = document.createRange();
      range.setStart(text, 2);
      range.setEnd(text, 8);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    });
    await page.waitForFunction(() => window.__marxyHandle.selection.state().selection.kind === 'text');
    const drag = await page.evaluate(() => {
      const r = getSelection().getRangeAt(0).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await page.mouse.click(drag.x, drag.y, { button: 'right' });
    const dragMenu = await opened(page);
    assertAt(dragMenu, drag, 'a right-click inside a drag');
    assert.deepEqual(dragMenu.groups, [['Copy', 'Copy plain', 'Copy Markdown', 'Copy as…']]);
    assert.equal(dragMenu.head, 'Selected text');
    const kept = await page.evaluate(() => {
      const sel = window.__marxyHandle.selection.state().selection;
      return { kind: sel.kind, text: sel.range?.toString() };
    });
    assert.deepEqual(kept, { kind: 'text', text: 'second' }, 'the drag is kept');
    await closed(page);
  });
});

test('a link\'s own verbs: Go follows it as a click would; a web address opens in the browser and is never Go', async () => {
  await withFrame({ files: FILES, open: [DOC] }, async (page) => {
    await page.waitForSelector('.marxy-article p a[href^="https"]');
    const web = await rectOf(page, '.marxy-article p a[href^="https"]');
    await page.mouse.click(web.left + 4, web.top + web.height / 2, { button: 'right' });
    const webMenu = await opened(page);
    assert.equal(webMenu.head, 'example.org');
    assert.deepEqual(webMenu.groups[0], ['Open in the browser', 'Edit']);
    assert.ok(!webMenu.rows.includes('Go'), 'no Go for a web address');
    await runRow(page, 'Open in the browser');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'openExternal'));
    assert.deepEqual(await page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'openExternal').map((c) => c.args[0])), ['https://example.org/x']);
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().focused.path()), DOC, 'the page stays');
    const link = await rectOf(page, '.marxy-article p a[href="other.md"]');
    await page.mouse.click(link.left + 4, link.top + link.height / 2, { button: 'right' });
    await opened(page);
    await runRow(page, 'Go');
    await shown(page, '/r/other.md');
  });
});

test('a second menu opens in the first one\'s place; ← and Backspace go back to it, Esc closes both', async () => {
  await withFrame({ files: FILES, open: [DOC] }, async (page) => {
    await page.waitForSelector('.marxy-article p');
    const para = await rectOf(page, '.marxy-article p');
    await page.mouse.click(para.left + 12, para.top + para.height / 2, { button: 'right' });
    const first = await opened(page);
    await runRow(page, 'Copy as…');
    await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('aria-label') === 'Copy as', MENU);
    const second = await menuOf(page);
    assert.equal(second.head, '‹ Copy as', 'its head leads with the way back');
    assert.ok(second.rows.length > 1, second.rows.join(' | '));
    assert.deepEqual([second.x, second.y], [first.x, first.y], 'in the first one\'s place');
    for (const key of ['Backspace', 'ArrowLeft']) {
      await page.keyboard.press(key);
      await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('aria-label') === 'Paragraph', MENU);
      const back = await menuOf(page);
      assert.deepEqual(back, first, `${key}: the first menu again, as it was`);
      await runRow(page, 'Copy as…');
      await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('aria-label') === 'Copy as', MENU);
    }
    // A click on the head goes back too.
    await page.click(`${MENU} .marxy-verb-menu-head`);
    await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('aria-label') === 'Paragraph', MENU);
    await runRow(page, 'Copy as…');
    await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('aria-label') === 'Copy as', MENU);
    await closed(page);
    assert.equal(await menuOf(page), null, 'Esc closes both');
    // A menu opened by the reader, not by a row, has no way back.
    await page.mouse.click(para.left + 12, para.top + para.height / 2, { button: 'right' });
    assert.equal((await opened(page)).head, 'Paragraph');
    await closed(page);
    await page.keyboard.press('Control+Shift+C');
    const alone = await opened(page);
    assert.equal(alone.head, 'Copy as', 'Copy as from its chord is a first menu: no back mark');
    await closed(page);
  });
});

test('no right-click outside a field shows WebKit\'s menu; one in a field does', async () => {
  await withFrame({ files: FILES, open: [DOC] }, async (page) => {
    const prevented = await page.evaluate(() => {
      const field = document.createElement('input');
      document.body.append(field);
      const fire = (el) => {
        const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 1, clientY: 1 });
        el.dispatchEvent(ev);
        return ev.defaultPrevented;
      };
      const out = {
        article: fire(document.querySelector('.marxy-article')),
        rail: fire(document.querySelector('.marxy-rail')),
        drawer: fire(document.querySelector('.marxy-drawer')),
        body: fire(document.body),
        field: fire(field),
      };
      field.remove();
      return out;
    });
    assert.deepEqual(prevented, { article: true, rail: true, drawer: true, body: true, field: false });
    await page.evaluate((sel) => document.querySelector(sel)?.remove(), MENU);
  });
});

test('the rail: a right-click on its empty stretch offers to arrange it, at the pointer; a button\'s menu is its own, by right-click or the menu key', async () => {
  await withFrame({ files: FILES, open: [DOC] }, async (page) => {
    const grow = await rectOf(page, '.marxy-rail .marxy-rail-grow');
    const at = { x: grow.left + grow.width / 2, y: grow.top + grow.height / 2 };
    await page.mouse.click(at.x, at.y, { button: 'right' });
    const menu = await opened(page);
    // Arrange the rail…, then the window's menu (context-menus-frame.test.mjs has its rows).
    assert.deepEqual({ label: menu.label, head: menu.head, first: menu.groups[0].slice(0, 2) }, { label: 'Rail', head: 'Rail', first: ['Arrange the rail…', 'New'] });
    // Tall with the window's rows, low in the window: it opens at the pointer's x and rises to fit above it.
    const box = await rectOf(page, MENU);
    assert.ok(Math.abs(menu.x - Math.round(at.x)) <= 1 && box.top <= at.y && box.bottom <= (await page.evaluate(() => innerHeight)), `the rail's menu at ${menu.x},${menu.y}, by ${at.x},${at.y}`);
    await closed(page);
    const button = await rectOf(page, '.marxy-rail .marxy-l-rb');
    const onButton = { x: button.left + button.width / 2, y: button.top + button.height / 2 };
    await page.mouse.click(onButton.x, onButton.y, { button: 'right' });
    const own = await opened(page);
    assert.equal(own.head, 'Places', 'the button\'s own menu');
    assertAt(own, onButton, 'a right-click on a rail button');
    await closed(page);
    // The menu key on a focused button opens the button's menu, under it, even with the page's selection.
    await page.evaluate(() => window.__marxyHandle.selection.selectAt(document.querySelector('.marxy-article p'), { link: 'select' }));
    await page.waitForFunction(() => window.__marxyHandle.selection.state().selection.kind !== 'none');
    await page.focus('.marxy-rail .marxy-l-rb');
    await page.keyboard.press('ContextMenu');
    const keyed = await opened(page);
    assert.deepEqual(keyed.groups, own.groups, 'the button\'s menu, not the page\'s');
    assertAt(keyed, { x: button.left, y: button.bottom }, 'under the button');
    await closed(page);
  });
});

test('a tab: a right-click or the menu key opens its menu under it', async () => {
  await withFrame({ files: FILES, open: ['/r/plan.md'] }, async (page) => {
    await openHere(page, DOC);
    await shown(page, DOC);
    const tab = '.marxy-tabbar .marxy-tab[data-marxy-tab-path="/r/plan.md"]';
    const box = await rectOf(page, tab);
    await page.mouse.click(box.left + box.width / 2, box.top + box.height / 2, { button: 'right' });
    const menu = await opened(page);
    // The file menu (files/menu.ts) with Show for a tab behind and the tab row's Close rows; past twelve rows, the ones
    // that can wait (Copy link, Compare) are behind All actions….
    assert.deepEqual(menu.groups, [['Show'], ['Open beside', 'Show in columns', 'Read as…'], ['Copy path', 'Export…'], ['Show in Places'], ['Pin'], ['Close', 'Close others', 'Close to the right'], ['All actions…']]);
    assert.equal(menu.label, 'plan.md');
    assert.equal(menu.head, 'plan.md');
    assertAt(menu, { x: box.left, y: box.bottom + 4 }, 'a right-click on a tab');
    await closed(page);
    for (const key of ['ContextMenu', 'Shift+F10']) {
      await page.focus(tab);
      await page.keyboard.press(key);
      const again = await opened(page);
      assert.deepEqual(again, menu, `${key}: the same menu, in the same place`);
      await closed(page);
    }
    // The tab in front has no Show: a verb that would do nothing is left out.
    const front = await rectOf(page, `.marxy-tabbar .marxy-tab[data-marxy-tab-path="${DOC}"]`);
    await page.mouse.click(front.left + front.width / 2, front.top + front.height / 2, { button: 'right' });
    const frontMenu = await opened(page);
    assert.equal(frontMenu.head, 'doc.md');
    assert.ok(!frontMenu.rows.includes('Show') && !frontMenu.rows.includes('Close to the right'), frontMenu.rows.join(' | '));
    await closed(page);
  });
});

test('a table lens cell: a right-click selects it and opens its menu at the pointer; the keys open it under the cell', async () => {
  await withFrame({ files: FILES, open: ['/r/results.csv'] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.panes().focused.view.setMode('source'));
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.view.mode === 'source');
    await page.evaluate(async () => {
      const { buildAppContext } = await import('/src/selection/bind.ts');
      const h = window.__marxyHandle;
      await h.commands().find((c) => c.id === 'data.table-lens').run(buildAppContext(h));
    });
    await page.waitForSelector('.marxy-table-lens tbody td[data-col="1"]');
    const cell = '.marxy-table-lens tbody tr[data-record] td[data-col="1"]';
    const box = await rectOf(page, cell);
    const at = { x: box.left + 6, y: box.top + box.height / 2 };
    await page.mouse.click(at.x, at.y, { button: 'right' });
    const menu = await opened(page);
    assert.deepEqual(menu.groups, CELL_GROUPS);
    assert.equal(menu.label, 'Cell');
    assert.equal(menu.head, 'Cell');
    assertAt(menu, at, 'a right-click on a cell');
    const selected = await page.evaluate(() => document.querySelector('.marxy-table-lens table').getAttribute('aria-activedescendant'));
    assert.ok(selected, 'the cell is selected');
    await closed(page);
    for (const key of ['ContextMenu', 'Shift+F10']) {
      await page.focus('.marxy-table-lens table');
      await page.keyboard.press(key);
      const again = await opened(page);
      assert.deepEqual(again.rows, CELL_ROWS, `${key}: the same rows`);
      const td = await rectOf(page, `#${selected}`);
      assertAt(again, { x: td.left, y: td.bottom }, `${key}: under the cell`);
      await closed(page);
    }
    // Sort by… opens in the menu's place: the column's orders, the one shown now left out.
    await page.mouse.click(at.x, at.y, { button: 'right' });
    const first = await opened(page);
    await runRow(page, 'Sort by…');
    await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('aria-label') === 'Sort by', MENU);
    const sortBy = await menuOf(page);
    assert.deepEqual({ head: sortBy.head, rows: sortBy.rows, at: [sortBy.x, sortBy.y] }, { head: '‹ Sort by', rows: ['Ascending', 'Descending'], at: [first.x, first.y] });
    await page.keyboard.press('Backspace');
    await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('aria-label') === 'Cell', MENU);
    assert.deepEqual((await menuOf(page)).groups, CELL_GROUPS, 'back to the cell\'s menu');
    await runRow(page, 'Sort by…');
    await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('aria-label') === 'Sort by', MENU);
    await runRow(page, 'Descending');
    await page.waitForFunction(() => document.querySelector('.marxy-table-lens th[aria-sort="descending"]') !== null);
    await page.mouse.click(at.x, at.y, { button: 'right' });
    await opened(page);
    await runRow(page, 'Sort by…');
    await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('aria-label') === 'Sort by', MENU);
    assert.deepEqual((await menuOf(page)).rows, ['Ascending', 'As in the file'], 'the order shown now is left out');
    await closed(page);
  });
});

test('a transcript\'s turn: a right-click opens its menu at the pointer; the keys open it on the selected turn', async () => {
  await withFrame({ files: FILES, open: ['/s/session.jsonl'], config: CONFIG }, async (page) => {
    await page.waitForSelector('.marxy-turn [data-marxy-speaker]');
    const speaker = '.marxy-turn:nth-of-type(3) [data-marxy-speaker]';
    await page.waitForSelector(speaker);
    const box = await rectOf(page, speaker);
    const at = { x: box.left + 4, y: box.top + box.height / 2 };
    await page.mouse.click(at.x, at.y, { button: 'right' });
    const menu = await opened(page);
    assert.deepEqual(menu.groups, TURN_GROUPS);
    assert.equal(menu.label, 'Turn');
    assert.equal(menu.head, 'Turn');
    assertAt(menu, at, 'a right-click on a turn');
    await closed(page);
    for (const key of ['ContextMenu', 'Shift+F10']) {
      await page.evaluate(async () => {
        const { transcriptIn } = await import('/src/kinds/transcript-view.ts');
        transcriptIn(window.__marxyHandle.panes().focused.parts.article).selectTurn(2);
      });
      await page.waitForFunction(() => document.activeElement?.classList.contains('marxy-turn-selected'));
      const turn = await page.evaluate(() => {
        const r = document.activeElement.getBoundingClientRect();
        return { x: r.left, y: Math.min(r.bottom, r.top + 40) };
      });
      await page.keyboard.press(key);
      const again = await opened(page);
      assert.equal(again.label, 'Turn');
      assert.deepEqual(again.rows, TURN_ROWS);
      assertAt(again, turn, `${key}: on the turn`);
      await closed(page);
    }
  });
});
