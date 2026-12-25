// Nothing dead in the window: a right-click at any point of the demo window below the title bar opens a menu. A grid of
// points over the whole window (twelve across, eight down) is right-clicked one at a time, and the test fails naming each
// point where no menu opened, or where one lies under something. WebKit's own menu never shows outside a field, so a field's points are left out. The menu
// is drawn inside the right-click's own event (menu/context.ts), so it is there, or not, when the click returns.
// Playwright WebKit, the demo files as `vite` serves them to a plain browser (src/harness/web.ts).
import { strict as assert } from 'node:assert';
import { after, before, test as nodeTest } from 'node:test';
import { closeHarness, harnessBase } from './support/two-pane.mjs';
import { openBrowser } from './support/kit.mjs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
let browser = null;
before(async () => {
  if (!skip) browser = await openBrowser();
});
after(async () => {
  await browser?.close();
  await closeHarness();
});

const MENU = '.marxy-verb-menu';
const ACROSS = 12;
const DOWN = 8;

/** A page on the demo with `open` (under fixtures/demo) in front, its frame drawn. */
async function demo(open, fn) {
  const base = await harnessBase();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const problems = [];
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
  try {
    await page.goto(`${base}?open=${encodeURIComponent(open)}`);
    await page.waitForFunction(() => window.marxy?.handle);
    await page.evaluate(() => { window.__marxyHandle ??= window.marxy.handle; });
    await page.waitForFunction(() => document.querySelector('.marxy-article [data-marxy-s]') && document.querySelector('.marxy-rail .marxy-l-rb'));
    await fn(page);
  } finally {
    await page.close();
  }
  assert.deepEqual(problems, []);
}

/** What is under a point, said shortly: its tag, its first class and its nearest named surface. */
const whatAt = (page, x, y) =>
  page.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    if (!el) return 'nothing';
    const field = el instanceof HTMLElement && (el.isContentEditable || el.closest('input, textarea, select') !== null);
    const name = (n) => `${n.tagName.toLowerCase()}${n.classList[0] ? `.${n.classList[0]}` : ''}`;
    const surface = el.closest('[class^="marxy-"], [class*=" marxy-"]');
    return { field, said: surface && surface !== el ? `${name(el)} in ${name(surface)}` : name(el) };
  }, [x, y]);

/** Right-clicks every point of the grid; the points where nothing opened, each with what is under it. */
async function deadPoints(page) {
  const { width, height } = page.viewportSize();
  const dead = [];
  let tried = 0;
  for (let j = 0; j < DOWN; j++) {
    for (let i = 0; i < ACROSS; i++) {
      const x = Math.round(((i + 0.5) * width) / ACROSS);
      const y = Math.round(((j + 0.5) * height) / DOWN);
      const at = await whatAt(page, x, y);
      if (at === 'nothing' || at.field) continue;
      tried++;
      await page.mouse.click(x, y, { button: 'right' });
      const opened = await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el) return 'nothing opened';
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) ? null : 'the menu is covered';
      }, MENU);
      if (opened !== null) dead.push(`(${x}, ${y}) ${at.said}: ${opened}`);
      if (opened === 'nothing opened') continue;
      await page.keyboard.press('Escape');
      await page.waitForFunction((sel) => !document.querySelector(sel), MENU);
    }
  }
  return { dead, tried };
}

test('every point of the demo window answers a right-click with a menu: a document open', async () => {
  await demo('plans/pg16-upgrade-plan.md', async (page) => {
    const { dead, tried } = await deadPoints(page);
    assert.ok(tried > ACROSS * DOWN * 0.8, `most of the grid was tried (${tried})`);
    assert.deepEqual(dead, [], `no menu opened at ${dead.length} points`);
  });
});

test('and with a database beside it: two heads, the divider, the foot of tables, whose menu is its tables, then the window\'s', async () => {
  await demo('plans/pg16-upgrade-plan.md', async (page) => {
    await page.evaluate(() => {
      // Counts the menus surfaces give and take back.
      const menus = window.__marxyHandle.contextMenus();
      const live = new Set();
      const provide = menus.provideMenu;
      menus.provideMenu = (el, provider) => {
        const off = provide.call(menus, el, provider);
        const mark = { foot: el.classList.contains('marxy-foot') };
        live.add(mark);
        return () => {
          live.delete(mark);
          off();
        };
      };
      window.__feet = () => [...live].filter((m) => m.foot).length;
    });
    await page.evaluate(() => window.__marxyHandle.panes().openIn('other', '/demo/data/gauges.sqlite'));
    await page.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2 && document.querySelector('.marxy-divider') && document.querySelector('.marxy-foot [data-marxy-foot-item]'));
    const { dead, tried } = await deadPoints(page);
    assert.ok(tried > ACROSS * DOWN * 0.8, `most of the grid was tried (${tried})`);
    assert.deepEqual(dead, [], `no menu opened at ${dead.length} points`);
    // The foot: its tables from the one under the pointer, the window's rows after them.
    const item = '.marxy-foot [data-marxy-foot-item]:nth-child(2)';
    const want = await page.evaluate((s) => ({ name: document.querySelector(`${s} .marxy-foot-name`).textContent, label: document.querySelector('.marxy-foot').getAttribute('aria-label') }), item);
    const box = await page.evaluate((s) => {
      const r = document.querySelector(s).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, item);
    await page.mouse.click(box.x, box.y, { button: 'right' });
    const menu = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      const groups = [[]];
      for (const child of el.children) {
        if (child.getAttribute('role') === 'separator') groups.push([]);
        else if (child.getAttribute('role') === 'menuitem') groups.at(-1).push(child.querySelector('.marxy-verb-menu-title').textContent);
      }
      const tables = [...document.querySelectorAll('.marxy-foot [data-marxy-foot-item] .marxy-foot-name')].map((n) => n.textContent);
      return { head: el.querySelector('.marxy-verb-menu-head').textContent, groups, tables, focused: document.activeElement?.querySelector('.marxy-verb-menu-title')?.textContent };
    }, MENU);
    assert.equal(menu.head, want.label);
    // The foot's own items lead, so Enter shows the table under the pointer; the window's rows follow in their own order.
    assert.equal(menu.groups[0][0], want.name, `the table under the pointer leads the menu: ${JSON.stringify(menu.groups)}`);
    const from = menu.tables.indexOf(want.name);
    assert.deepEqual(menu.groups[0], menu.tables.slice(from, from + 4), 'the first group is the foot\'s items, four at most, from that one on');
    assert.equal(menu.focused, want.name, 'and has the focus');
    assert.deepEqual(menu.groups[1], ['New'], 'the window\'s rows come after');
    assert.deepEqual(menu.groups.at(-1), ['All actions…']);
    // The row shows that table, as a press on it does.
    await page.locator(`${MENU} [role="menuitem"]`, { hasText: want.name }).first().click();
    await page.waitForFunction((n) => document.querySelector('.marxy-foot [aria-selected="true"] .marxy-foot-name')?.textContent === n, want.name);
    // The pane closed, its foot takes its menu back.
    assert.equal(await page.evaluate(() => window.__feet()), 1);
    await page.evaluate(() => {
      const ps = window.__marxyHandle.panes();
      return ps.close(ps.panes[1]);
    });
    await page.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1);
    assert.equal(await page.evaluate(() => window.__feet()), 0, 'the foot\'s menu went with its pane');
  });
});

test('and before a document is open: the frontispiece', async () => {
  await withFrame({ files: { '/r/notes.md': '# Notes\n' }, open: [] }, async (page) => {
    await page.waitForFunction(() => window.__marxyHandle.currentPath() === null && document.querySelector('.marxy-article')?.childElementCount > 0);
    const { dead, tried } = await deadPoints(page);
    assert.ok(tried > ACROSS * DOWN * 0.8, `most of the grid was tried (${tried})`);
    assert.deepEqual(dead, [], `no menu opened at ${dead.length} points`);
    // The window's menu, headed by the app's name, on the page with no document.
    const { width, height } = page.viewportSize();
    await page.mouse.click(Math.round(width * 0.6), Math.round(height * 0.5), { button: 'right' });
    assert.equal(await page.evaluate((sel) => document.querySelector(`${sel} .marxy-verb-menu-head`)?.textContent, MENU), 'Marxy');
  });
});
