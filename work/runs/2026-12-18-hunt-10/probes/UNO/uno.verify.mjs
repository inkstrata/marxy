const R = 'file:///D:/Dev/marxy-wt/hunt-10/apps/desktop/test/support/';
const { bootTwoPanes } = await import(R + 'two-pane.mjs');
const { openBrowser, closeKit } = await import(R + 'kit.mjs');
const files = { '/r/A.txt': 'aaa\n', '/r/B.txt': 'bbb\n' };
const browser = await openBrowser();
const T = (label, p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('STALLED ' + label)), ms))]);
const typeIn = (page, slot, text) => page.evaluate(async ([slot, text]) => {
  const h = window.__marxyHandle; const pane = h.panes().panes[slot];
  await pane.view.setMode('source');
  const { activeSourceEditor } = await import('/src/source/editor.ts');
  const v = activeSourceEditor(pane.parts.source).view;
  v.dispatch({ changes: { from: v.state.doc.length, insert: text } });
}, [slot, text]);
const snap = (page) => page.evaluate(() => {
  const h = window.__marxyHandle;
  return { panes: h.panes().panes.map((p) => p.path()), tabs: [...document.querySelectorAll('[data-marxy-tab]')].map((t) => t.dataset.marxyTabPath), notices: [...document.querySelectorAll('.marxy-notice')].map((n) => n.textContent.trim().slice(0, 120)) };
});
async function uno01(dismiss) {
  const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
  await T('boot', bootTwoPanes(page, { files, open: ['/r/A.txt', '/r/B.txt'] }));
  // columns in the left pane
  await T('col1', page.evaluate(async () => { const h = window.__marxyHandle; h.panes().focus(h.panes().panes[0]); const m = await import('/src/commands/columns.ts'); await m.showInColumns(h); }));
  await page.waitForTimeout(600);
  await T('focus1', page.evaluate(() => { const h = window.__marxyHandle; h.panes().focus(h.panes().panes[1]); }));
  console.log('before', JSON.stringify(await snap(page)));
  await typeIn(page, 1, 'TYPED1');
  await page.evaluate(() => { const h = window.__marxyHandle; void import('/src/commands/columns.ts').then((m) => m.showInColumns(h)); });
  await page.waitForTimeout(1500);
  console.log('after columns, dismiss=' + dismiss, JSON.stringify(await snap(page)));
  const btn = page.getByText('Dismiss', { exact: true });
  if (dismiss && await btn.count()) { await btn.first().click(); await page.waitForTimeout(500); console.log('after dismiss', JSON.stringify(await snap(page))); }
  else console.log('no Dismiss button present:', !(await btn.count()));
  await page.close();
}
async function uno03() {
  const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
  await T('boot', bootTwoPanes(page, { files, open: ['/r/A.txt', '/r/B.txt'] }));
  await typeIn(page, 0, 'TYPED0');
  const run = (fold) => page.evaluate(async (fold) => {
    const h = window.__marxyHandle; const m = await import('/src/commands/compare.ts');
    const store = h.panes().panes[0].content.store();
    if (fold) { const { foldWholeStore } = await import('/src/commands/compare.ts').catch(() => ({})); }
    const say = (text) => { window.__said = (window.__said || []).concat(String(text?.text ?? text)); };
    await m.showVersionChanges(store.snapshot(), new TextEncoder().encode('aaa\n'), Date.now() - 3600000);
    return null;
  }, fold);
  await run(false); await page.waitForTimeout(800);
  console.log('compare typed (as Versions calls it)', JSON.stringify(await snap(page)));
  // control: the same after the typing is folded (what "Show unsaved changes" does first)
  await page.evaluate(async () => { const h = window.__marxyHandle; const p = h.panes().panes[0]; await p.view.setMode('rendered'); });
  await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelectorAll('.marxy-notice').forEach((n) => n.remove()));
  await run(false); await page.waitForTimeout(800);
  console.log('control, folded by leaving Source', JSON.stringify(await snap(page)), JSON.stringify(await page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => { try { return new TextDecoder().decode(p.content.store()?.snapshot().buffer.bytes).slice(0, 80); } catch { return null; } }))));
  await page.close();
}
for (const [n, f] of [['UNO-01 a', () => uno01(false)], ['UNO-01 b', () => uno01(true)], ['UNO-03', uno03]]) {
  try { console.log('==', n); await T(n, f(), 60000); } catch (e) { console.log(n, 'ERR', e.message); }
}
await browser.close(); await closeKit(); process.exit(0);
