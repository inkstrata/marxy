// One file menu wherever a file is shown: a Places row, a tab, a crumb (the file's and a folder's), the page's head, a
// search hit's file, the file card, a link to the file on the page and a row of the columns (a file and a folder). Each
// menu's head names the file; its first group changes with the place and the groups after it are the same everywhere,
// short of a row the place's own rule leaves out. Ticked rows in Places have their own menu; Copy path and Copy link
// write to the pasteboard; Reveal hands the file to the system; every surface takes its menu back when it goes.
// Playwright WebKit, the whole app over the memory shell.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { computers } from './support/computers.mjs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
after(() => closeHarness());

const NOTES = '/r/notes.md';
const PLAN = '/r/plan.md';
const FILES = {
  [NOTES]: '# Notes\n\nSee [the plan](plan.md) for the rest.\n\n## Scope\n\nWhat is in scope.\n',
  [PLAN]: '# Plan\n\nThe first word of the plan.\n',
  '/r/data/latency.csv': 'service,p95_ms\nindexer,120\n',
  '/r/data/blob.bin': new Uint8Array([0x00, 0x9f, 0x92, 0x96, 0x00, 0x01, 0xfe, 0xff, 0x13, 0x37, 0x00, 0x00]),
};
const MENU = '.marxy-verb-menu';
const row = (k) => `.marxy-drawer .marxy-l-prow[data-marxy-left-row="${k}"]`;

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

/** Right-clicks the middle of `selector`'s first element and reads the menu that opens. */
async function rightClick(page, selector) {
  const box = await page.evaluate(async (s) => {
    const el = document.querySelector(s);
    el.scrollIntoView({ block: 'nearest' });
    // A scroll closes a menu, and its event comes a frame later: let it pass before the press.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const r = el.getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 40), y: r.top + r.height / 2 };
  }, selector);
  await page.mouse.click(box.x, box.y, { button: 'right' });
  return opened(page);
}

const runRow = (page, title) => page.locator(`${MENU} [role="menuitem"]`, { has: page.locator('.marxy-verb-menu-title', { hasText: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) }).click();

/** What the shell's pasteboard was given, as text. */
const pasted = (page) =>
  page.evaluate(() => {
    const dec = new TextDecoder();
    return window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').map((c) => dec.decode(c.args[0][0].bytes));
  });

/** A place's own first rows (Do) and its own last (a tab's Close rows, the head's Read or Source). */
const DO = new Set(['Open', 'Tick', 'Untick', 'Show', 'Glance', 'What is beside it…', 'Back', 'Forward', 'Open in columns', 'Search here']);
const VIEW = new Set(['Close', 'Close others', 'Close to the right', 'Reopen the closed tab', 'Read', 'Source', 'Take off the list']);
/** The groups a menu shares with every other file's: the first group if it is the place's Do, and the place's last rows, set aside. */
const shared = (menu) => menu.groups.filter((g) => !g.every((t) => DO.has(t)) && !g.every((t) => VIEW.has(t)));
const doOf = (menu) => (menu.groups[0].every((t) => DO.has(t)) ? menu.groups[0] : []);

/** The groups after Do for the file in front in the browser build (no hand-over to the system): the same everywhere. */
const SAME = [['Open beside', 'Show in columns', 'Read as…'], ['Copy path', 'Export…'], ['Show in Places', 'Its metadata'], ['Pin']];

test('the file in front: a Places row, its tab, its crumb, the page\'s head and its search hit open one menu, only Do differing', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await page.waitForSelector(row(`f:${NOTES}`));
    const places = await rightClick(page, row(`f:${NOTES}`));
    assert.equal(places.head, 'notes.md');
    assert.deepEqual(doOf(places), ['Open', 'Tick']);
    assert.deepEqual(shared(places), [SAME[0], SAME[1], ['Its metadata'], SAME[3]], 'in Places: no Show in Places');
    await closed(page);

    const tab = await rightClick(page, `.marxy-tabbar .marxy-tab[data-marxy-tab-path="${NOTES}"]`);
    assert.equal(tab.head, 'notes.md');
    assert.deepEqual(doOf(tab), [], 'the tab in front: no Show');
    assert.deepEqual(shared(tab), SAME);
    assert.deepEqual(tab.groups.at(-1), ['Close'], 'the tab row\'s own Close, last');
    await closed(page);

    const crumb = await rightClick(page, '[data-marxy-head="0"] .marxy-crumb[data-marxy-crumb="file"]');
    assert.equal(crumb.head, 'notes.md');
    assert.deepEqual(doOf(crumb), ['What is beside it…'], 'a file crumb: what its click shows, first');
    assert.deepEqual(shared(crumb), SAME);
    await closed(page);

    const head = await rightClick(page, '[data-marxy-head="0"] .marxy-ktools');
    assert.equal(head.head, 'notes.md');
    assert.deepEqual(doOf(head), [], 'no Back or Forward with nowhere to go');
    assert.deepEqual(shared(head), [SAME[0], [...SAME[1], 'Print…'], ...SAME.slice(2)], 'the page itself can be printed');
    assert.deepEqual(head.groups.at(-1), ['Source'], 'the other of Read and Source');
    await runRow(page, 'Source');
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.view.mode === 'source');

    await page.evaluate(() => window.__marxyHandle.frame().left.show('search', { q: 'scope', scope: 'grep' }, false));
    await page.waitForSelector(row(`g:${NOTES}`));
    const hit = await rightClick(page, row(`g:${NOTES}`));
    assert.equal(hit.head, 'notes.md');
    assert.deepEqual(doOf(hit), ['Open', 'Untick'], 'a hit\'s file is ticked for Replace');
    assert.deepEqual(shared(hit), SAME);
    await closed(page);
  });
});

test('a folder\'s crumb, a file behind on its tab, and the menu key on a tab open the menus they should', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await page.waitForSelector(row(`f:${PLAN}`));
    const folder = await rightClick(page, '[data-marxy-head="0"] .marxy-crumb[data-marxy-crumb="root"]');
    assert.equal(folder.head, 'r/');
    assert.deepEqual(folder.groups, [['Open in columns', 'Search here'], ['Copy path', 'Copy link']]);
    await runRow(page, 'Open in columns');
    await page.waitForSelector('[data-marxy-app-page="files"]');
    // Back on the notes, the plan's tab is behind: its menu shows it, and Copy link links the notes to it.
    await page.evaluate((p) => window.__marxyHandle.open(p), NOTES);
    await page.evaluate((p) => window.__marxyHandle.open(p), PLAN);
    await page.evaluate((p) => window.__marxyHandle.open(p), NOTES);
    await page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, NOTES);
    const tab = `.marxy-tabbar .marxy-tab[data-marxy-tab-path="${PLAN}"]`;
    await page.waitForSelector(tab);
    const menu = await rightClick(page, tab);
    assert.equal(menu.head, 'plan.md');
    assert.deepEqual(doOf(menu), ['Show']);
    assert.ok(menu.groups.flat().includes('Copy link') || menu.groups.flat().includes('All actions…'), menu.groups.join(' | '));
    await closed(page);
    await page.focus(tab);
    await page.keyboard.press('ContextMenu');
    assert.deepEqual(await opened(page), menu, 'the menu key: the same menu');
    await closed(page);
  });
});

test('ticked rows have one menu; Copy path, Copy paths and Copy link write the pasteboard; Reveal hands the file to the system', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await page.waitForSelector(row(`f:${PLAN}`));
    // Copy link, from the notes in front to the plan.
    await rightClick(page, row(`f:${PLAN}`));
    await runRow(page, 'Copy path');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    await rightClick(page, row(`f:${PLAN}`));
    // The plan's menu is past twelve rows: Copy link waits behind All actions….
    const plan = await menuOf(page);
    if (!plan.groups.flat().includes('Copy link')) await runRow(page, 'All actions…');
    await runRow(page, 'Copy link');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length === 2);
    assert.deepEqual(await pasted(page), [PLAN, '[plan.md](plan.md)']);
    // Two ticked: their menu, headed by how many.
    await page.evaluate(() => document.querySelector('.marxy-drawer').focus());
    for (const k of [`f:${NOTES}`, `f:${PLAN}`]) {
      await rightClick(page, row(k));
      await runRow(page, 'Tick');
    }
    await page.waitForFunction(() => document.querySelectorAll('.marxy-drawer .marxy-l-row.marxy-l-sel').length === 2);
    const ticked = await rightClick(page, row(`f:${PLAN}`));
    assert.deepEqual(ticked, { head: '2 files', groups: [['Open all'], ['Copy paths'], ['Compare them']] });
    await runRow(page, 'Copy paths');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length === 3);
    assert.equal((await pasted(page)).at(-1).split('\n').sort().join('\n'), [NOTES, PLAN].join('\n'));
    // With the system reachable, Open with the system and Reveal join the menu; Reveal says the system's file manager.
    await page.evaluate(() => {
      window.__handed = [];
      window.__marxyHandle.shell.allow({ openFiles: true, reveal: true });
      window.__marxyHandle.shell.openInSystem = async (path, how) => void window.__handed.push([path, how]);
    });
    await page.keyboard.press('Space');
    await page.evaluate(() => {
      for (const r of document.querySelectorAll('.marxy-drawer .marxy-l-row.marxy-l-sel')) r.classList.remove('marxy-l-sel');
    });
    const tab = await rightClick(page, `.marxy-tabbar .marxy-tab[data-marxy-tab-path="${NOTES}"]`);
    const reveal = tab.groups.flat().find((t) => /^Reveal in /.test(t));
    assert.match(reveal ?? '', /^Reveal in (Explorer|Finder|Files)$/);
    assert.ok(tab.groups.flat().includes('Open with the system'));
    await runRow(page, reveal);
    await page.waitForFunction(() => window.__handed.length === 1);
    assert.deepEqual(await page.evaluate(() => window.__handed), [[NOTES, 'reveal']]);
  });
});

test('the file card and a link to a file: the file menu; the card\'s Copy path is the menu\'s', async () => {
  await withFrame({ files: FILES, open: ['/r/data/blob.bin'] }, async (page) => {
    await page.waitForSelector('.marxy-fcard');
    const card = await rightClick(page, '.marxy-fcard .marxy-fcard-name');
    assert.equal(card.head, 'blob.bin');
    assert.deepEqual(doOf(card), [], 'the card is the page: no Open');
    assert.deepEqual(shared(card), [['Open beside', 'Show in columns', 'Read as…'], ['Copy path', 'Export…'], ['Show in Places', 'Its metadata'], ['Pin']]);
    await closed(page);
    await page.click('.marxy-fcard-acts button:has-text("Copy path")');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    assert.deepEqual(await pasted(page), ['/r/data/blob.bin']);
    // A link to a file: the link's own rows, then the file's that do not repeat them.
    await page.evaluate((p) => window.__marxyHandle.open(p), NOTES);
    const link = '[data-marxy-pane="0"] .marxy-article a[href="plan.md"]';
    await page.waitForSelector(link);
    const menu = await rightClick(page, link);
    assert.equal(menu.head, 'plan.md');
    assert.equal(menu.groups[0][0], 'Go', 'Go first: the link\'s own');
    const rows = menu.groups.flat();
    for (const t of ['Copy address', 'Open beside', 'Copy path', 'Show in Places']) assert.ok(rows.includes(t), `${t} in ${rows.join(' | ')}`);
    for (const t of ['Copy link', 'Read as…', 'Export…', 'Open']) assert.ok(!rows.includes(t), `no ${t}`);
    assert.equal(await page.evaluate((p) => window.__marxyHandle.panes().focused.path(), NOTES), NOTES, 'the link was not followed');
  });
});

const ADA = '/Users/ada/Documents';
const COLUMN_FILES = { [`${ADA}/notes.md`]: '# Notes\n\nSome words.\n', [`${ADA}/a.txt`]: 'plain\n', '/Users/ada/Elsewhere/b.md': '# B\n' };
const col = (dir) => `[data-marxy-ex-col="${dir}"]`;

test('a row of the columns: a right-click makes it the cursor row and opens its file menu, a file\'s or a folder\'s; the page takes its menu back when it goes', async () => {
  await withFrame({ files: COLUMN_FILES, open: [`${ADA}/a.txt`] }, async (page) => {
    const given = await page.evaluate(() => {
      const menus = window.__marxyHandle.contextMenus();
      const live = new Set();
      const provide = menus.provideMenu;
      window.__unwatch = () => (menus.provideMenu = provide);
      menus.provideMenu = (el, provider) => {
        const off = provide.call(menus, el, provider);
        const mark = { page: !!el.closest?.('[data-marxy-app-page]') || el.classList?.contains('marxy-ex') };
        live.add(mark);
        return () => {
          live.delete(mark);
          off();
        };
      };
      window.__givenOnPage = () => [...live].filter((m) => m.page).length;
      return true;
    });
    assert.ok(given);
    await page.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await page.evaluate((a) => window.__marxyHandle.open(a), `marxy:files:${ADA}`);
    await page.waitForSelector(`${col(ADA)}[data-marxy-ex-state="ready"] [role="option"]`);
    assert.equal(await page.evaluate(() => window.__givenOnPage()), 1, 'the page gives its menu');
    const file = `${col(ADA)} [data-marxy-ex-row="${ADA}/notes.md"]`;
    const menu = await rightClick(page, file);
    assert.equal(await page.evaluate((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent, ADA), 'notes.md', 'the row is the cursor row');
    assert.equal(menu.head, 'notes.md');
    assert.deepEqual(doOf(menu), ['Open', 'Glance']);
    assert.deepEqual(shared(menu), [['Open beside', 'Read as…'], ['Copy path', 'Export…'], ['Show in Places', 'Its metadata'], ['Pin']], 'no Show in columns on a column row');
    await runRow(page, 'Copy path');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'clipboardWriteItem'));
    assert.deepEqual(await pasted(page), [`${ADA}/notes.md`]);
    // The menu key on the column: its cursor row's menu.
    await page.focus(`${col(ADA)} .marxy-ex-body`);
    await page.keyboard.press('ContextMenu');
    assert.deepEqual((await opened(page)).head, 'notes.md');
    await closed(page);
    // A folder's row: the folder menu.
    const folder = await rightClick(page, `${col('/Users/ada')} [data-marxy-ex-row="/Users/ada/Elsewhere"]`);
    assert.equal(folder.head, 'Elsewhere/');
    assert.deepEqual(folder.groups[0], ['Open in columns', 'Search here']);
    assert.ok(!folder.groups.flat().includes('Read as…'));
    await closed(page);
    // The page goes with its tab, and its menu with it.
    await page.evaluate((p) => window.__marxyHandle.open(p), `${ADA}/a.txt`);
    const tab = await page.evaluate(() => window.__marxyHandle.frame().tabs.model.tabs.find((t) => t.path.startsWith('marxy:files'))?.id);
    await page.evaluate((id) => window.__marxyHandle.frame().tabs.close(id), tab);
    await page.waitForFunction(() => !document.querySelector('[data-marxy-app-page="files"]'));
    assert.equal(await page.evaluate(() => window.__givenOnPage()), 0, 'taken back');
    await page.evaluate(() => window.__unwatch());
  });
});

test('a second pane\'s head and crumbs take their menus back when the pane closes', async () => {
  await withFrame({ files: FILES, open: [NOTES] }, async (page) => {
    await page.evaluate(() => {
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
    const panes = () => page.evaluate(() => window.__marxyHandle.panes().panes.length);
    await page.evaluate((p) => window.__marxyHandle.panes().openIn('other', p), PLAN);
    await page.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2);
    const slot = await page.evaluate(() => window.__marxyHandle.panes().panes[1].slot);
    // The second pane's head gives the file menu.
    await page.waitForSelector(`[data-marxy-head="${slot}"]`);
    const head = await rightClick(page, `[data-marxy-head="${slot}"]`);
    assert.equal(head.head, 'plan.md');
    await closed(page);
    const given = await page.evaluate(() => window.__given());
    assert.ok(given >= 2, `the pane's head and crumbs gave their menus (${given})`);
    await page.evaluate(() => {
      const ps = window.__marxyHandle.panes();
      return ps.close(ps.panes[1]);
    });
    await page.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1);
    assert.equal(await panes(), 1);
    assert.equal(await page.evaluate(() => window.__given()), 0, 'every menu the pane gave is taken back');
    await page.evaluate(() => window.__unwatch());
  });
});

test('Open all on five ticked rows opens five tabs, the first in front', async () => {
  const files = { '/r/z.md': '# Z\n\nzzz\n' };
  for (const n of ['a', 'b', 'c', 'd', 'e']) files[`/r/${n}.md`] = `# ${n}\n\nbody ${n}\n`;
  await withFrame({ files, open: ['/r/z.md'] }, async (page) => {
    await page.waitForSelector(row('f:/r/a.md'));
    await page.evaluate(() => document.querySelector('.marxy-drawer').focus());
    for (const n of ['a', 'b', 'c', 'd', 'e']) {
      await rightClick(page, row(`f:/r/${n}.md`));
      await runRow(page, 'Tick');
    }
    await page.waitForFunction(() => document.querySelectorAll('.marxy-drawer .marxy-l-row.marxy-l-sel').length === 5);
    assert.equal((await rightClick(page, row('f:/r/c.md'))).head, '5 files');
    await runRow(page, 'Open all');
    await page.waitForFunction(() => document.querySelectorAll('.marxy-tabbar .marxy-tab').length === 6 && window.__marxyHandle.currentPath() === '/r/a.md');
    const paths = await page.evaluate(() => [...document.querySelectorAll('.marxy-tabbar .marxy-tab')].map((t) => t.getAttribute('data-marxy-tab-path')).sort());
    assert.deepEqual(paths, ['/r/a.md', '/r/b.md', '/r/c.md', '/r/d.md', '/r/e.md', '/r/z.md']);
  });
});

for (const [answer, written, tabs, front] of [
  ['Save and open', true, ['a', 'b', 'c', 'd', 'e', 'z'], 'a'],
  ['Dismiss', false, ['z'], 'z'],
]) {
  test(`Open all on five ticked rows over unsaved changes, then ${answer}: asked once, ${tabs.length === 6 ? 'six tabs, the first ticked in front' : 'nothing opens'}`, async () => {
    const files = { '/r/z.md': '# Z\n\nzzz\n' };
    for (const n of ['a', 'b', 'c', 'd', 'e']) files[`/r/${n}.md`] = `# ${n}\n\nbody ${n}\n`;
    await withFrame({ files, open: ['/r/z.md'] }, async (page, { mod }) => {
      await page.waitForSelector(row('f:/r/a.md'));
      await page.keyboard.press(`${mod}+e`);
      await page.waitForSelector('.cm-editor .cm-content');
      await page.click('.cm-editor .cm-line >> nth=0');
      await page.keyboard.press('End');
      await page.keyboard.type(' typed');
      await page.waitForFunction(() => window.__marxyHandle.panes().focused.content.hasUnsavedChanges());
      for (const n of ['a', 'b', 'c', 'd', 'e']) {
        await rightClick(page, row(`f:/r/${n}.md`));
        await runRow(page, 'Tick');
      }
      await page.waitForFunction(() => document.querySelectorAll('.marxy-drawer .marxy-l-row.marxy-l-sel').length === 5);
      // Every question put up from here on, by its words.
      await page.evaluate(() => {
        window.__questions = [];
        new MutationObserver((changes) => {
          for (const el of changes.flatMap((c) => [...c.addedNodes])) if (el.dataset?.noticeKind === 'decision') window.__questions.push(el.querySelector('.marxy-notice-text').textContent);
        }).observe(document.documentElement, { childList: true, subtree: true });
      });
      await rightClick(page, row('f:/r/c.md'));
      await runRow(page, 'Open all');
      await page.locator('[data-notice-kind="decision"] button', { hasText: answer }).click();
      await page.waitForFunction(
        ([path, count]) => window.__marxyHandle.currentPath() === path && document.querySelectorAll('.marxy-tabbar .marxy-tab').length === count && !document.querySelector('[data-notice-kind="decision"]'),
        [`/r/${front}.md`, tabs.length],
      );
      await page.evaluate(() => window.__marxyHandle.panes().focused.view.settled());
      const now = await page.evaluate(async () => ({
        questions: window.__questions,
        tabs: [...document.querySelectorAll('.marxy-tabbar .marxy-tab')].map((t) => t.getAttribute('data-marxy-tab-path')).sort(),
        text: new TextDecoder().decode(await window.__marxyHandle.shell.readFile('/r/z.md')),
        unsaved: window.__marxyHandle.panes().focused.content.hasUnsavedChanges(),
      }));
      assert.deepEqual(now.questions, ['z.md has changes that are not saved.'], 'asked once');
      assert.deepEqual(now.tabs, tabs.map((n) => `/r/${n}.md`));
      assert.equal(now.text, written ? '# Z typed\n\nzzz\n' : '# Z\n\nzzz\n');
      assert.equal(now.unsaved, !written);
    });
  });
}

// The reader clicks y.md in Places from inside a shell call the run's own open makes: while c.md is read, and once b.md is
// drawn and its open is only finishing (its folder's watch). Both files' opens are the run's; the click is the reader's.
for (const [when, methods, reached, notOpened] of [
  ['while a file of the run is read', ['readFile', 'peekFile'], (path) => path === '/r/c.md', ['a', 'd', 'e']],
  ['once a file of the run is on screen and its open is finishing', ['watch'], () => window.__marxyHandle.currentPath() === '/r/b.md', ['a', 'c', 'd', 'e']],
]) {
  test(`a file the reader clicks ${when} opens and stays in front, and Open all stops`, async () => {
    const files = { '/r/z.md': '# Z\n\nzzz\n', '/r/y.md': '# Y\n\nyyy\n' };
    for (const n of ['a', 'b', 'c', 'd', 'e']) files[`/r/${n}.md`] = `# ${n}\n\nbody ${n}\n`;
    await withFrame({ files, open: ['/r/z.md'] }, async (page) => {
      await page.waitForSelector(row('f:/r/a.md'));
      await page.evaluate(() => document.querySelector('.marxy-drawer').focus());
      for (const n of ['a', 'b', 'c', 'd', 'e']) {
        await rightClick(page, row(`f:/r/${n}.md`));
        await runRow(page, 'Tick');
      }
      await page.waitForFunction(() => document.querySelectorAll('.marxy-drawer .marxy-l-row.marxy-l-sel').length === 5);
      await rightClick(page, row('f:/r/c.md'));
      await page.evaluate(
        ({ methods: names, reached: source, y }) => {
          const { shell } = window.__marxyHandle;
          const now = new Function(`return ${source}`)();
          for (const method of names) {
            const call = shell[method];
            if (typeof call !== 'function') continue;
            shell[method] = (...args) => {
              if (!window.__askedY && now(args[0])) {
                window.__askedY = true;
                document.querySelector(y).click();
              }
              return call.apply(shell, args);
            };
          }
        },
        { methods, reached: reached.toString(), y: row('f:/r/y.md') },
      );
      await runRow(page, 'Open all');
      await page.waitForFunction(() => window.__askedY === true);
      await page.waitForFunction(() => window.__marxyHandle.currentPath() === '/r/y.md');
      const paths = await page.evaluate(() => [...document.querySelectorAll('.marxy-tabbar .marxy-tab')].map((t) => t.getAttribute('data-marxy-tab-path')));
      assert.ok(paths.includes('/r/y.md') && paths.includes('/r/b.md'), paths.join(' '));
      for (const n of notOpened) assert.ok(!paths.includes(`/r/${n}.md`), paths.join(' '));
    });
  });
}
