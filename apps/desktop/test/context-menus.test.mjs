// The right-click's menus, surface by surface: the page, the rail, a tab, a table lens cell and a transcript's turn. Each
// opens where it does (at the pointer, or for a tab under the tab) with the rows it has, and the menu key and Shift+F10
// open the same menu from the keyboard where one is focused, under what has the focus. Outside a field no right-click
// shows WebKit's own menu; inside one it does. Playwright WebKit, the whole app over the memory shell.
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
  [DOC]: '# Doc\n\nA first paragraph with [a link](other.md) inside it, long enough to click on.\n\nA second paragraph.\n',
  '/r/other.md': '# Other\n\nThe other file.\n',
  '/r/plan.md': '# Plan\n\n- [ ] one\n- [ ] two\n',
  '/r/results.csv': RESULTS,
  '/s/session.jsonl': SESSION,
};
const CONFIG = '[[kind]]\nglob = "/s/**"\nis = "transcript"\nread = true\n';
const MENU = '.marxy-verb-menu';
const TURN_ROWS = ['Copy turn', 'Copy as…', 'Source lines (JSONL)', 'Copy your prompts', 'Jump to source', 'Open in Source'];

/** The open menu: what it is for, its rows' titles and where its corner is; null with none up. */
const menuOf = (page) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const box = el.getBoundingClientRect();
    return {
      label: el.getAttribute('aria-label'),
      rows: [...el.querySelectorAll('[role="menuitem"] .marxy-verb-menu-title')].map((t) => t.textContent),
      x: Math.round(box.left),
      y: Math.round(box.top),
    };
  }, MENU);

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
    assert.deepEqual(menu.rows, ['Copy as rich text', 'Copy as plain text (strip markdown)', 'Copy as markdown', 'Jump to source']);
    assert.equal(menu.label, 'Paragraph');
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
    // A link is selected, never followed.
    const link = await rectOf(page, '.marxy-article p a[href]');
    const onLink = { x: link.left + 4, y: link.top + link.height / 2 };
    await page.mouse.click(onLink.x, onLink.y, { button: 'right' });
    const linkMenu = await opened(page);
    assert.deepEqual(linkMenu, { label: 'Link', rows: ['Jump to source'], x: linkMenu.x, y: linkMenu.y });
    assertAt(linkMenu, onLink, 'a right-click on a link');
    assert.equal(await page.evaluate(() => window.__marxyHandle.selection.state().selection.node?.type), 'link', 'the link is selected');
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().focused.path()), DOC, 'and not followed');
    await closed(page);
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
    assert.deepEqual(dragMenu.rows, ['Copy', 'Copy as plain text (strip markdown)', 'Copy as markdown']);
    const kept = await page.evaluate(() => {
      const sel = window.__marxyHandle.selection.state().selection;
      return { kind: sel.kind, text: sel.range?.toString() };
    });
    assert.deepEqual(kept, { kind: 'text', text: 'second' }, 'the drag is kept');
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

test('the rail: a right-click offers to arrange it, at the pointer; its buttons leave the menu key to the page', async () => {
  await withFrame({ files: FILES, open: [DOC] }, async (page) => {
    const button = await rectOf(page, '.marxy-rail .marxy-l-rb');
    const at = { x: button.left + button.width / 2, y: button.top + button.height / 2 };
    await page.mouse.click(at.x, at.y, { button: 'right' });
    const menu = await opened(page);
    assert.deepEqual(menu, { label: 'Rail', rows: ['Arrange the rail…'], x: menu.x, y: menu.y });
    assertAt(menu, at, 'a right-click on the rail');
    await closed(page);
    // From a rail button with nothing selected on the page: no menu.
    await page.focus('.marxy-rail .marxy-l-rb');
    await page.keyboard.press('ContextMenu');
    await page.keyboard.press('Shift+F10');
    assert.equal(await menuOf(page), null, 'nothing to open');
    // With the page's selection, the page's menu, under it.
    await page.evaluate(() => window.__marxyHandle.selection.selectAt(document.querySelector('.marxy-article p'), { link: 'select' }));
    await page.waitForFunction(() => window.__marxyHandle.selection.state().selection.kind !== 'none');
    await page.focus('.marxy-rail .marxy-l-rb');
    await page.keyboard.press('ContextMenu');
    const pageMenu = await opened(page);
    assert.equal(pageMenu.label, 'Paragraph', 'the page\'s menu, not the rail\'s');
    const p = await rectOf(page, '.marxy-article p');
    assertAt(pageMenu, { x: p.left, y: p.bottom }, 'under the paragraph');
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
    assert.deepEqual(menu.rows, ['Close', 'Close the others', 'Close the tabs to the right', 'Open beside', 'Copy its path', 'Show in Places', 'Compare with doc.md']);
    assert.equal(menu.label, 'plan.md');
    assertAt(menu, { x: box.left, y: box.bottom + 4 }, 'a right-click on a tab');
    await closed(page);
    for (const key of ['ContextMenu', 'Shift+F10']) {
      await page.focus(tab);
      await page.keyboard.press(key);
      const again = await opened(page);
      assert.deepEqual(again, menu, `${key}: the same menu, in the same place`);
      await closed(page);
    }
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
    assert.deepEqual(menu.rows, ['Copy', 'Copy as…', 'Source field (CSV)', 'Column stats', 'Sort by this column', 'Jump to source', 'Open in Source']);
    assert.equal(menu.label, 'Cell');
    assertAt(menu, at, 'a right-click on a cell');
    const selected = await page.evaluate(() => document.querySelector('.marxy-table-lens table').getAttribute('aria-activedescendant'));
    assert.ok(selected, 'the cell is selected');
    await closed(page);
    for (const key of ['ContextMenu', 'Shift+F10']) {
      await page.focus('.marxy-table-lens table');
      await page.keyboard.press(key);
      const again = await opened(page);
      assert.deepEqual(again.rows, menu.rows, `${key}: the same rows`);
      const td = await rectOf(page, `#${selected}`);
      assertAt(again, { x: td.left, y: td.bottom }, `${key}: under the cell`);
      await closed(page);
    }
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
    assert.deepEqual(menu.rows, TURN_ROWS);
    assert.equal(menu.label, 'Turn');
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
