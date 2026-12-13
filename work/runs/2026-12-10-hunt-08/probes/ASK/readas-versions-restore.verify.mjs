import { after, test } from 'node:test';
import { openBrowser } from './support/kit.mjs';
import { bootTwoPanes, closeHarness } from './support/two-pane.mjs';
after(() => closeHarness());
const files = { '/r/X.md': '# Title\n\nsecond line\n' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function boot(browser) {
  const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
  const errs = []; page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)); });
  await bootTwoPanes(page, { files, open: ['/r/X.md'], full: true });
  return { page, errs };
}
test('ask-02 read as with dirty vs clean', { timeout: 120000 }, async () => {
  const browser = await openBrowser();
  try {
    for (const dirty of [false, true]) {
      const { page } = await boot(browser);
      const out = await page.evaluate(async (dirty) => {
        const h = window.__marxyHandle; const log = { dirty };
        const store = h.panes().focused.content.store();
        const kindOf = () => document.querySelector('[data-marxy-kind]')?.getAttribute('data-marxy-kind');
        log.kind0 = kindOf();
        if (dirty) { const s = store.snapshot(); await store.apply({ range: { file: s.path, start: 0, end: 0 }, replacement: 'Z', label: 't', baseVersion: s.version }); }
        const reg = h.commands(); const cmd = reg.get ? reg.get('kind.show-as.log') : reg.find((c) => c.id === 'kind.show-as.log');
        await Promise.race([cmd.run({ closePalette() {} }), new Promise((r) => setTimeout(r, 5000))]);
        await new Promise((r) => setTimeout(r, 1000));
        log.kind1 = kindOf(); log.storeDirty = store.snapshot().dirty;
        log.notices = [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent);
        log.kindsFile = new TextDecoder().decode(await h.shell.readFile('/data/kinds.json').catch(() => new Uint8Array()));
        return log;
      }, dirty);
      console.log('ASK02 ' + JSON.stringify(out));
      await page.close();
    }
  } finally { await browser.close(); }
});
test('ask-03 versions panel click', { timeout: 120000 }, async () => {
  const browser = await openBrowser();
  try {
    const { page, errs } = await boot(browser);
    const pre = await page.evaluate(async () => {
      const h = window.__marxyHandle; const store = h.panes().focused.content.store();
      const s = store.snapshot(); await store.apply({ range: { file: s.path, start: 0, end: 0 }, replacement: 'EDIT ', label: 't', baseVersion: s.version });
      return String(await h.save());
    });
    await sleep(800);
    await page.evaluate(() => window.__marxyHandle.panes().focused.view.setMode('source'));
    await page.waitForSelector('.cm-content'); await page.focus('.cm-content');
    await page.keyboard.type('TYPED ');
    await page.evaluate(() => window.__marxyHandle.frame().left.show('versions', undefined, true));
    await sleep(1500);
    const rows = await page.evaluate(() => [...document.querySelectorAll('.marxy-l-body[data-marxy-left="versions"] .marxy-l-prow')].map((r) => (r.className + '|' + r.textContent).slice(0, 90)));
    console.log('ASK03 save=' + pre + ' rows=' + JSON.stringify(rows));
    const unf = await page.evaluate(() => window.__marxyHandle.panes().focused.view.sourceHasUnfoldedEdits());
    console.log('ASK03 unfolded before click=' + unf);
    // click first row under "Earlier copies"
    const idx = await page.evaluate(() => { const r = [...document.querySelectorAll('.marxy-l-body[data-marxy-left="versions"] .marxy-l-prow')]; return r.findIndex((x) => /\d\d\.\d\d|copy|Saved|save/i.test(x.textContent) && !/Nothing unsaved|unsaved/i.test(x.textContent)); });
    console.log('ASK03 idx=' + idx);
    await page.keyboard.press('k'); await sleep(200);
    console.log('ASK03 cur=' + await page.evaluate(() => document.querySelector('[aria-current=true],.marxy-l-cur')?.textContent.slice(0,50)));
    await page.keyboard.press('Enter'); await page.waitForSelector('[role="menu"]');
    console.log('ASK03 menu=' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].map((x) => x.textContent.slice(0,30)))));
    await page.locator('[role="menu"] [role="menuitem"]', { hasText: /restore/i }).first().click(); await sleep(1200);
    const out = await page.evaluate(async () => {
      const h = window.__marxyHandle; const store = h.panes().focused.content.store();
      const log = {};
      log.cm = document.querySelector('.cm-content')?.textContent.slice(0, 40);
      log.store = new TextDecoder().decode(store.snapshot().buffer.bytes).slice(0, 40);
      log.unfolded = h.panes().focused.view.sourceHasUnfoldedEdits();
      log.save = String(await h.save());
      log.notices = [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent.slice(0, 100));
      return log;
    });
    console.log('ASK03 ' + JSON.stringify(out) + ' ERR ' + JSON.stringify(errs));
  } finally { await browser.close(); }
});
