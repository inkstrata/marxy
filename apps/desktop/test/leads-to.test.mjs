// Where a written name leads, asked the ways a reader asks it: typed in the Line, listed in the Links panel, clicked in a
// Markdown page and chosen from an HTML page's links. One table; every way answers alike. One place opens, several are a
// list to choose from, none says so. The rule itself is src/names/leads-to.test.ts's. WebKit, over the memory shell.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { showCardPanel, showPanel, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const PAGE = '/r/docs/guide/start.md';
const HTML = '/r/docs/guide/start.html';
/** The name as written in a link, as typed, and the files it leads to. */
const CASES = [
  ['setup.md', 'setup.md', ['/r/docs/guide/setup.md']],
  ['./setup.md', './setup.md', ['/r/docs/guide/setup.md']],
  ['../up.md', '../up.md', ['/r/docs/up.md']],
  ['my%20file.md', 'my file.md', ['/r/docs/guide/my file.md']],
  ['src/app.ts', 'src/app.ts', ['/r/src/app.ts']],
  ['deep/only.ts', 'deep/only.ts', ['/r/core/src/deep/only.ts']],
  ['part/index.ts', 'part/index.ts', ['/r/a/part/index.ts', '/r/b/part/index.ts']],
  ['gone.md', 'gone.md', []],
];
const code = Array.from({ length: 60 }, (_, i) => `export const n${i + 1} = ${i + 1};`).join('\n');
const FILES = {
  '/r/.git/HEAD': 'ref: refs/heads/main\n',
  '/r/README.md': '# Root\n',
  [PAGE]: `# Start\n\n${CASES.map(([href], i) => `- [case ${i}](${href})`).join('\n')}\n- [cited](src/app.ts:40)\n`,
  [HTML]: `<!doctype html><title>Start</title>${CASES.map(([href], i) => `<p><a href="${href}">case ${i}</a></p>`).join('')}`,
  '/r/docs/guide/setup.md': '# Setup\n',
  '/r/docs/guide/my file.md': '# Mine\n',
  '/r/docs/up.md': '# Up\n',
  '/r/src/app.ts': code,
  '/r/core/src/deep/only.ts': code,
  '/r/a/part/index.ts': code,
  '/r/b/part/index.ts': code,
};

const focused = (page) => page.evaluate(() => window.__marxyHandle.panes().focused.path());
const opened = (page, want) => page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, want);
const indexed = (page) => page.waitForFunction((n) => window.__marxyHandle.index.entries().length >= n, Object.keys(FILES).length - 1);
const refusals = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent));
const MENU = '.marxy-verb-menu';

/** Follows a link by `press` from the page at `from`, and checks what it came to; a list is chosen from by its last row. */
async function follows(page, from, press, leads, says) {
  await press();
  if (leads.length === 0) {
    await page.waitForFunction(() => [...document.querySelectorAll('.marxy-notice-text')].some((n) => n.textContent.startsWith('Nothing could be found where that link leads')));
    assert.equal(await focused(page), from, says);
    await page.evaluate(() => document.querySelectorAll('.marxy-notice').forEach((n) => n.remove()));
    return;
  }
  if (leads.length > 1) {
    await page.waitForSelector(MENU);
    assert.equal(await focused(page), from, `${says}: nothing opens before the choice`);
    assert.equal(await page.locator(`${MENU} [role="menuitem"]`).count(), leads.length, says);
    await page.locator(`${MENU} [role="menuitem"]`).last().click();
  }
  await opened(page, leads.at(-1));
  await page.evaluate((p) => window.__marxyHandle.open(p), from);
  await opened(page, from);
}

test('a click on a link in a Markdown page opens the one file, offers several, says when there is none', async () => {
  await withFrame({ files: FILES, open: [PAGE] }, async (page) => {
    await indexed(page);
    for (const [i, [href, , leads]] of CASES.entries()) {
      const link = page.locator('article#doc a', { hasText: new RegExp(`^case ${i}$`) });
      await link.waitFor();
      await follows(page, PAGE, () => link.click(), leads, href);
    }
    // The line a link cites is where it lands.
    await page.locator('article#doc a', { hasText: 'cited' }).click();
    await opened(page, '/r/src/app.ts');
  });
});

test('a link in an HTML page opens as a Markdown page’s does: encoded, climbing, from the top, several', async () => {
  await withFrame({ files: FILES, open: [HTML] }, async (page) => {
    await indexed(page);
    for (const [i, [href, , leads]] of CASES.entries()) {
      await showCardPanel(page, 'links');
      const link = page.locator('.marxy-drawer [data-marxy-card="links"] .marxy-link-row', { hasText: `case ${i}` });
      await link.waitFor();
      await follows(page, HTML, () => link.click(), leads, href);
    }
    assert.ok(!(await refusals(page)).some((t) => /It is not\.$/.test(t)));
  });
});

test('the Links panel files each link under what a click opens, and lists the ones that could be several', async () => {
  await withFrame({ files: FILES, open: [PAGE] }, async (page) => {
    await indexed(page);
    await showPanel(page, 'links');
    await page.waitForFunction(() => [...document.querySelectorAll('.marxy-drawer .marxy-l-sec')].some((s) => s.textContent.startsWith('Could be several files · 1')));
    const secs = await page.$$eval('.marxy-drawer .marxy-l-sec', (els) => els.map((s) => s.querySelector('span')?.textContent ?? s.textContent));
    assert.ok(secs.includes('To files here · 7'), String(secs));
    assert.ok(secs.includes('Lead nowhere · 1'), String(secs));
    const files = await page.$$eval('.marxy-drawer [data-marxy-left-row^="t:"]', (els) => els.map((e) => e.dataset.marxyLeftRow.slice(2)));
    assert.deepEqual(files.sort(), CASES.filter(([, , l]) => l.length === 1).map(([, , l]) => l[0]).filter((p, i, all) => all.indexOf(p) === i).sort());
    await page.click('.marxy-drawer [data-marxy-left-row^="s:"]');
    await page.waitForSelector(MENU);
    await page.locator(`${MENU} [role="menuitem"]`).first().click();
    await opened(page, '/r/a/part/index.ts');
  });
});

test('the Line gives the same files for the same names, a row for each to choose from, and says when there is none', async () => {
  await withFrame({ files: FILES, open: [PAGE] }, async (page, { mod }) => {
    await indexed(page);
    const references = () => page.evaluate(() =>
      [...document.querySelectorAll('#marxy-palette .marxy-palette-group')]
        .filter((g) => g.querySelector('.marxy-palette-section')?.textContent === 'Reference')
        .flatMap((g) => [...g.querySelectorAll('.marxy-palette-row')].map((r) => [r.querySelector('.marxy-palette-title').textContent.trim(), r.querySelector('.marxy-palette-sub')?.textContent ?? ''])));
    for (const [, name, leads] of CASES) {
      await page.keyboard.press(`${mod}+KeyK`);
      await page.waitForSelector('#marxy-palette[open]');
      await page.fill('#marxy-palette .marxy-palette-query', `${name}:3`);
      if (leads.length === 0) {
        await page.waitForFunction((n) => document.querySelector('#marxy-palette .marxy-palette-notice')?.textContent === `Nothing here is called ${n}`, name);
        await page.keyboard.press('Escape');
        await page.waitForSelector('#marxy-palette[open]', { state: 'detached' });
        continue;
      }
      await page.waitForFunction((n) => [...document.querySelectorAll('#marxy-palette .marxy-palette-section')].some((s) => s.textContent === 'Reference') && document.querySelectorAll('#marxy-palette .marxy-palette-row').length >= n, leads.length);
      assert.deepEqual(await references(), leads.length === 1 ? [[`${name}:3`, 'line 3']] : [['index.ts', 'a/part · line 3'], ['index.ts', 'b/part · line 3']], name);
      await page.keyboard.press('Enter');
      await opened(page, leads[0]);
      await page.evaluate((p) => window.__marxyHandle.open(p), PAGE);
      await opened(page, PAGE);
    }
  });
});
