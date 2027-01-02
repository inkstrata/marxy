// The right-click in the left section: a panel's row (it becomes the cursor row, nothing opens, and its verbs open in
// groups, the same menu Enter and the menu key open), a panel's head and its empty body (the head's own menu, then the
// section's rows), its foot (the cursor row's); a Kits row, a Settings row, a Clip row; each rail button, Look and
// Settings at the rail's foot, and the rail's empty stretch. Every surface takes its menu back when it goes. Playwright
// WebKit, the whole app over the memory shell.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { showPanel, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
after(() => closeHarness());

const doc = (name) => `# ${name}\n\nThe ${name} file.\n\n## Scope\n\nWhat is in scope.\n\n## Rollback\n\nHow to go back.\n`;
const NOTES = '/r/notes.md';
const FILES = {
  [NOTES]: doc('Notes'),
  '/r/plan.md': doc('Plan'),
  '/r/data/latency.csv': 'service,p95_ms\nindexer,120\nwatcher,80\n',
};
const CONFIG = 'proposals = { sets = false }\n';
const MENU = '.marxy-verb-menu';
const SECTION_ROWS = ['The rail alone', 'Hide the left section', 'Arrange the rail…'];

/** The open menu: its head, and its rows' titles in the groups its rules divide; null with none up. */
const menuOf = (page) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const groups = [[]];
    for (const child of el.children) {
      if (child.getAttribute('role') === 'separator') groups.push([]);
      else if (child.getAttribute('role') === 'menuitem') groups.at(-1).push(child.querySelector('.marxy-verb-menu-title').textContent);
    }
    return { head: el.querySelector('.marxy-verb-menu-head')?.textContent ?? null, groups };
  }, MENU);

async function opened(page) {
  await page.waitForSelector(MENU);
  return menuOf(page);
}

async function closed(page) {
  await page.keyboard.press('Escape');
  await page.waitForFunction((sel) => !document.querySelector(sel), MENU);
}

/** Right-clicks the middle of `selector`'s first element (or at `dy` from its top) and reads the menu that opens. */
async function rightClick(page, selector, dy) {
  const box = await page.evaluate(async (s) => {
    const el = document.querySelector(s);
    el.scrollIntoView({ block: 'nearest' });
    // The scroll's event is sent on the next frame, and a scroll closes a menu: let it pass before the press.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top, h: r.height };
  }, selector);
  await page.mouse.click(box.x, box.y + (dy ?? box.h / 2), { button: 'right' });
  return opened(page);
}

/** Clicks the open menu's row titled `title`. */
const runRow = (page, title) => page.locator(`${MENU} [role="menuitem"]`, { has: page.locator('.marxy-verb-menu-title', { hasText: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) }).click();

const cur = (page) => page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-prow.marxy-l-cur')?.dataset.marxyLeftRow ?? null);
const focusedPath = (page) => page.evaluate(() => window.__marxyHandle.panes().focused.path());
const row = (k) => `.marxy-drawer .marxy-l-prow[data-marxy-left-row="${k}"]`;
const CSV = row('f:/r/plan.md');

/** What the shell's pasteboard was given, as text. */
const pasted = (page) =>
  page.evaluate(() => {
    const dec = new TextDecoder();
    return window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').map((c) => dec.decode(c.args[0][0].bytes));
  });

test('a Places row: a right-click makes it the cursor row and opens nothing; its verbs in groups; Enter and the menu key open the same menu', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await page.waitForSelector(CSV);
    const menu = await rightClick(page, CSV);
    assert.equal(await cur(page), 'f:/r/plan.md', 'the row is the cursor row');
    assert.equal(await focusedPath(page), NOTES, 'and nothing opened');
    assert.equal(menu.head, 'plan.md', 'the head names the row');
    // The file menu (files/menu.ts), with Places' Tick.
    assert.deepEqual(menu.groups, [
      ['Open', 'Tick'],
      ['Open beside', 'Show in columns', 'Read as…'],
      ['Copy path', 'Copy link', 'Export…'],
      ['Compare with notes.md', 'Its metadata'],
      ['Pin'],
    ]);
    assert.equal(await page.evaluate(() => !!document.activeElement?.closest('.marxy-verb-menu')), true, 'the menu has the keys');
    await closed(page);
    assert.equal(await page.evaluate(() => !!document.activeElement?.closest('.marxy-drawer')), true, 'Escape gives the keys back to the panel');
    // The menu key on the focused panel: the cursor row's menu, under the row.
    await page.keyboard.press('ContextMenu');
    const keyed = await opened(page);
    assert.deepEqual(keyed, menu, 'the menu key opens the same menu');
    const [rowBox, menuBox] = await page.evaluate((sel) => [document.querySelector(sel), document.querySelector('.marxy-verb-menu')].map((e) => e.getBoundingClientRect().top), CSV);
    assert.ok(menuBox >= rowBox, 'under the cursor row');
    await closed(page);
    // Enter opens the same menu: one function builds it.
    await page.keyboard.press('Enter');
    assert.deepEqual(await opened(page), menu, 'Enter opens the same menu');
    await runRow(page, 'Copy path');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    assert.deepEqual(await pasted(page), ['/r/plan.md'], 'a row runs its verb');
  });
});

test('an Outline row, a panel\'s head, its empty body and its foot', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await showPanel(page, 'outline');
    const heading = '.marxy-drawer .marxy-l-body[data-marxy-left="outline"] .marxy-l-prow:nth-of-type(2)';
    await page.waitForSelector(heading);
    const key = await page.evaluate((s) => document.querySelector(s).dataset.marxyLeftRow, heading);
    const menu = await rightClick(page, heading);
    assert.equal(await cur(page), key, 'the heading\'s row is the cursor row');
    assert.equal(menu.head, 'Scope');
    assert.deepEqual(menu.groups, [['Go'], ['Copy the section'], ['Move up', 'Move down', 'Promote', 'Demote', 'Fold on the page', 'Undo']]);
    await closed(page);
    // The foot: the cursor row's menu.
    assert.deepEqual(await rightClick(page, '.marxy-drawer .marxy-l-foot'), menu, 'the foot opens the cursor row\'s menu');
    await closed(page);
    // The head: its own menu (the ⋯ button's), then the section's rows.
    const head = await rightClick(page, '.marxy-drawer .marxy-l-head b');
    assert.deepEqual(head, { head: 'Outline', groups: [['Open every row', 'Fold every row to its top level', 'Fold the page to its second-level headings'], SECTION_ROWS] });
    await closed(page);
    // The empty body below the rows: the head's menu.
    const bottom = await page.evaluate(() => {
      const body = document.querySelector('.marxy-drawer .marxy-l-body').getBoundingClientRect();
      const rows = [...document.querySelectorAll('.marxy-drawer .marxy-l-body .marxy-l-prow')].at(-1).getBoundingClientRect();
      return { room: body.bottom - rows.bottom, dy: body.height - 8 };
    });
    assert.ok(bottom.room > 20, 'there is empty body below the rows');
    assert.deepEqual(await rightClick(page, '.marxy-drawer .marxy-l-body', bottom.dy), head, 'the empty body opens the head\'s menu');
    // The rail alone, from the head's menu.
    await runRow(page, 'The rail alone');
    await page.waitForFunction(() => window.__marxyHandle.frame().store.state.leftMode === 'rail');
  });
});

test('Places\' head: what its + adds, its order and grouping in place, then the section\'s rows', async () => {
  await withFrame({ files: FILES, open: [NOTES], can: { pick: true } }, async (page) => {
    await page.waitForSelector(CSV);
    const head = await rightClick(page, '.marxy-drawer .marxy-l-head b');
    assert.equal(head.head, 'Places');
    assert.ok(head.groups[0].includes('Open a file…'), 'the + menu\'s rows first');
    assert.deepEqual(head.groups.at(-1), ['Order, grouping and what is shown…', ...SECTION_ROWS]);
    await runRow(page, 'Order, grouping and what is shown…');
    await page.waitForFunction((sel) => document.querySelector(`${sel} .marxy-verb-menu-back`), MENU);
    assert.equal((await menuOf(page)).head, '‹ Order, grouping and what is shown', 'a second menu, in place');
    await page.keyboard.press('Backspace');
    await page.waitForFunction((sel) => document.querySelector(`${sel} .marxy-verb-menu-head`)?.textContent === 'Places', MENU);
    await closed(page);
  });
});

test('Settings\' rows, Clip\'s and Kits\': the verbs their keys and dots do, in one menu', async () => {
  await withFrame({ files: FILES, open: [NOTES], config: CONFIG }, async (page) => {
    await page.waitForSelector(CSV);
    // Settings: a changed row has its way back to Marxy's value.
    await page.evaluate(() => window.__marxyHandle.frame().left.toggleExtra('settings'));
    const size = '.marxy-setting[data-marxy-setting="proposals.sets"]';
    await page.waitForSelector(`${size} .marxy-setting-dot`);
    const setting = await rightClick(page, `${size} .marxy-setting-desc`);
    assert.equal(setting.head, await page.evaluate((s) => document.querySelector(`${s} .marxy-setting-label`).textContent, size));
    assert.deepEqual(setting.groups, [['Back to Marxy’s value'], ['Copy its name in config.toml'], ['Edit config.toml']]);
    await runRow(page, 'Copy its name in config.toml');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    assert.deepEqual(await pasted(page), ['proposals.sets']);
    await rightClick(page, `${size} .marxy-setting-desc`);
    await runRow(page, 'Back to Marxy’s value');
    await page.waitForFunction((s) => !document.querySelector(`${s} .marxy-setting-dot`), size);
    // Clip: a form's row copies, as a press on it does.
    await page.evaluate(() => window.__marxyHandle.frame().left.toggleExtra('clip'));
    await page.waitForSelector('.marxy-drawer[data-marxy-branch="clip"] .marxy-ditem');
    assert.deepEqual(await rightClick(page, '.marxy-drawer[data-marxy-branch="clip"] .marxy-ditem'), { head: 'Copy as Markdown', groups: [['Copy']] });
    await closed(page);
    // Kits, from the rail's empty stretch.
    const grow = await page.evaluate(() => {
      const r = document.querySelector('.marxy-rail .marxy-rail-grow').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await page.mouse.click(grow.x, grow.y, { button: 'right' });
    const rail = await opened(page);
    assert.deepEqual({ head: rail.head, first: rail.groups[0][0] }, { head: 'Rail', first: 'Arrange the rail…' }, 'the rail\'s empty stretch keeps its menu, the window\'s after it');
    await runRow(page, 'Arrange the rail…');
    const search = '.marxy-kits-row[data-marxy-kit="search"]';
    await page.waitForSelector(search);
    const kit = await rightClick(page, search);
    assert.equal(await page.evaluate((s) => document.querySelector(s).getAttribute('aria-selected'), search), 'true', 'the row is the cursor row');
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-kits-open')), null, 'and nothing opened');
    assert.deepEqual(kit, { head: 'Search', groups: [['Open'], ['Up', 'Down', 'No rule above', 'Off the rail'], ['Marxy’s order']] });
    await closed(page);
    await page.keyboard.press('ContextMenu');
    assert.deepEqual(await opened(page), kit, 'the menu key opens the cursor row\'s menu');
    await runRow(page, 'Down');
    await page.waitForFunction(() => {
      const ids = [...document.querySelectorAll('.marxy-rail .marxy-l-rb')].map((b) => b.dataset.marxyLeft);
      return ids.indexOf('search') > ids.indexOf('transforms');
    });
  });
});

test('the rail: each button\'s menu, Look\'s and Settings\', by right-click and by the menu key', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await page.waitForSelector(CSV);
    const button = (id) => `.marxy-rail .marxy-l-rb[data-marxy-left="${id}"]`;
    const search = await rightClick(page, button('search'));
    assert.deepEqual(search, { head: 'Search', groups: [['Open'], ['Take off the rail'], ['Arrange the rail…']] });
    assert.match(await page.evaluate((s) => document.querySelector(`${s} [role="menuitem"]`).getAttribute('aria-keyshortcuts'), MENU), /^Alt\+\d$/, 'Open shows the button\'s key');
    await runRow(page, 'Open');
    await page.waitForFunction(() => document.querySelector('.marxy-drawer .marxy-l-body')?.dataset.marxyLeft === 'search');
    const look = await rightClick(page, button('look'));
    assert.deepEqual(look, { head: 'Look', groups: [['Open Look', 'Day or night', 'Bigger', 'Smaller', 'Reset'], ['Arrange the rail…']] });
    await closed(page);
    const settings = await rightClick(page, button('settings'));
    assert.deepEqual(settings, { head: 'Settings', groups: [['Open'], ['Edit config.toml'], ['Arrange the rail…']] });
    await closed(page);
    // The menu key on a focused button opens the button's menu, under it.
    await page.focus(button('places'));
    await page.keyboard.press('ContextMenu');
    assert.deepEqual(await opened(page), { head: 'Places', groups: [['Open'], ['Take off the rail'], ['Arrange the rail…']] });
    await runRow(page, 'Take off the rail');
    await page.waitForFunction(() => !document.querySelector('.marxy-rail .marxy-l-rb[data-marxy-left="places"]'));
  });
});

test('every surface takes its menu back when it goes: Kits, Clip and Settings closed leave no menu given', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await page.waitForSelector(CSV);
    const live = await page.evaluate(async () => {
      const menus = window.__marxyHandle.contextMenus();
      const given = new Set();
      const provide = menus.provideMenu;
      menus.provideMenu = (el, provider) => {
        const off = provide.call(menus, el, provider);
        const mark = {};
        given.add(mark);
        return () => {
          given.delete(mark);
          off();
        };
      };
      const left = window.__marxyHandle.frame().left;
      const settle = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const out = {};
      for (const [id, sel] of [['kits', '.marxy-kits-row'], ['clip', '.marxy-ditem'], ['settings', '.marxy-setting']]) {
        left.toggleExtra(id);
        for (let i = 0; i < 200 && !document.querySelector(`.marxy-drawer ${sel}`); i++) await settle();
        out[`${id} open`] = given.size;
        left.toggleExtra(id);
        out[`${id} closed`] = given.size;
      }
      menus.provideMenu = provide;
      return out;
    });
    assert.deepEqual(live, { 'kits open': 1, 'kits closed': 0, 'clip open': 1, 'clip closed': 0, 'settings open': 1, 'settings closed': 0 });
  });
});
