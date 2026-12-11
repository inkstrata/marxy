import { after, test } from 'node:test';
import { openBrowser } from './support/kit.mjs';
import { bootTwoPanes, closeHarness } from './support/two-pane.mjs';
after(() => closeHarness());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function boot(browser, files, open) {
  const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
  const errs = []; page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)); });
  await bootTwoPanes(page, { files, open, full: true });
  return { page, errs };
}
const state = (page) => page.evaluate(async () => {
  const h = window.__marxyHandle; const store = h.panes().focused.content.store(); const log = {};
  log.cm = document.querySelector('.cm-content')?.textContent.slice(0, 50);
  log.store = new TextDecoder().decode(store.snapshot().buffer.bytes).slice(0, 50);
  log.unfolded = h.panes().focused.view.sourceHasUnfoldedEdits();
  log.save = String(await h.save());
  log.disk = await window.__marxyHandle.shell.readFile('/r/z.md').then((b) => new TextDecoder().decode(b));
  log.cmAfter = document.querySelector('.cm-content')?.textContent.slice(0, 50);
  log.notices = [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent.slice(0, 110));
  return log;
});
test('ask-05 versions Now discard with typed source', { timeout: 120000 }, async () => {
  const browser = await openBrowser();
  try {
    const { page, errs } = await boot(browser, { '/r/X.md': '# Title\n\nsecond line\n' }, ['/r/X.md']);
    await page.evaluate(async () => { const h = window.__marxyHandle; const st = h.panes().focused.content.store(); const s = st.snapshot(); await st.apply({ range: { file: s.path, start: 0, end: 0 }, replacement: 'EDIT ', label: 't', baseVersion: s.version }); h.panes().focused.view.setMode('source'); });
    await page.waitForSelector('.cm-content'); await page.focus('.cm-content'); await page.keyboard.type('TYPED ');
    await page.evaluate(() => window.__marxyHandle.frame().left.show('versions', undefined, true));
    await sleep(1200);
    const btn = page.locator('.marxy-l-body[data-marxy-left="versions"] button', { hasText: /^Discard$/ }).first();
    console.log('ASK05 discardBtn=' + await btn.count());
    await btn.click(); await sleep(1000);
    console.log('ASK05 ' + JSON.stringify(await state(page)) + ' ERR ' + JSON.stringify(errs));
  } finally { await browser.close(); }
});
test('ask-06 stage all with typing during slow read', { timeout: 120000 }, async () => {
  const browser = await openBrowser();
  try {
    const { page, errs } = await boot(browser, { '/r/a.md': 'cat one\n', '/r/z.md': 'cat two\nsecond cat\n' }, ['/r/z.md']);
    await page.evaluate(() => { const sh = window.__marxyHandle.shell; const r = sh.readFile.bind(sh); sh.readFile = async (p) => { if (p === '/r/a.md') await new Promise((x) => setTimeout(x, 2500)); return r(p); }; window.__marxyHandle.panes().focused.view.setMode('source'); });
    await page.waitForSelector('.cm-content');
    await page.evaluate(() => window.__marxyHandle.frame().left.show('search', undefined, true));
    await sleep(500);
    console.log('ASK06 q=' + await page.locator('[data-marxy-left-field=search-q]').count() + ' scopes=' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-marxy-left-row],.marxy-l-seg button,[role=radio],[role=tab]')].slice(0,20).map((x) => x.textContent.slice(0,25)))));
    console.log('ASK06 dom=' + await page.evaluate(() => [...document.querySelectorAll('[data-marxy-left]')].map((x) => x.tagName + ':' + x.getAttribute('data-marxy-left')).join(',') + ' | ' + [...document.querySelectorAll('input')].map((i) => i.name + '/' + i.className).join(',')));
    await page.locator('.marxy-l-sg button', { hasText: /^r\/$/ }).first().click(); await sleep(300);
    await page.locator('[data-marxy-left-field=search-q]').fill('cat');
    await sleep(1500);
    await page.locator('[data-marxy-left-field=search-r]').fill('dog'); await sleep(800);
    console.log('ASK06 body=' + (await page.evaluate(() => document.querySelector('[data-marxy-left-field=search-q]').closest('.marxy-l-body')?.textContent.slice(0, 300))));
    const stage = page.locator('.marxy-l-body[data-marxy-left="search"] button', { hasText: /^Stage/ }).first();
    console.log('ASK06 stageBtn=' + await stage.count() + ' ' + (await stage.textContent().catch(() => '')));
    await stage.click();
    await sleep(300);
    await page.click('.cm-content'); await page.keyboard.press('Control+Home'); if (process.env.MID) await page.keyboard.press('ArrowRight'); await page.keyboard.type(process.env.TYP ?? 'TYPED ');
    await sleep(3500);
    console.log('ASK06 ' + JSON.stringify(await state(page)) + ' ERR ' + JSON.stringify(errs));
  } finally { await browser.close(); }
});
