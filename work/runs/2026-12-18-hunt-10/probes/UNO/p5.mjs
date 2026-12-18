const R = 'file:///D:/Dev/marxy-wt/hunt-10/apps/desktop/test/support/';
const { bootTwoPanes } = await import(R + 'two-pane.mjs');
const { openBrowser, closeKit } = await import(R + 'kit.mjs');
const files = { '/r/A.txt': 'aaa\n', '/r/B.txt': 'bbb\n', '/r/C.txt': 'ccc\n' };
const browser = await openBrowser();
const T = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
async function setup(typedSlots, extra = []) {
  const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
  await bootTwoPanes(page, { files, open: ['/r/A.txt', '/r/B.txt'] });
  for (const e of extra) await page.evaluate((p) => window.__marxyHandle.open(p), e).catch(() => {});
  if (extra.length) await page.evaluate(() => window.__marxyHandle.open('/r/A.txt'));
  await page.evaluate(() => { const h = window.__marxyHandle; h.panes().focus(h.panes().panes[0]); });
  for (const slot of typedSlots) {
    await page.evaluate(async (slot) => {
      const h = window.__marxyHandle; const pane = h.panes().panes[slot];
      await pane.view.setMode('source');
      const { activeSourceEditor } = await import('/src/source/editor.ts');
      const v = activeSourceEditor(pane.parts.source).view;
      v.dispatch({ changes: { from: v.state.doc.length, insert: 'TYPED' + slot } });
    }, slot);
  }
  return page;
}
const state = (page) => page.evaluate(async () => {
  const h = window.__marxyHandle;
  const { hasUnsavedAt } = await import('/src/unsaved.ts');
  const { activeSourceEditor } = await import('/src/source/editor.ts');
  return {
    panes: h.panes().panes.map((p) => ({ path: p.path(), mode: p.view.mode, unf: p.view.sourceHasUnfoldedEdits(), dirty: p.content.store()?.snapshot().dirty, text: (() => { try { return activeSourceEditor(p.parts.source).view.state.doc.toString().slice(0, 40); } catch { return null; } })() })),
    notices: [...document.querySelectorAll('.marxy-notice')].map((n) => n.textContent.trim().slice(0, 100)),
    tabs: [...document.querySelectorAll('[data-marxy-tab]')].map((t) => t.dataset.marxyTabPath),
    heldUnsaved: ['/r/A.txt','/r/B.txt','/r/C.txt'].filter((p) => hasUnsavedAt(h, p)),
  };
});
const menu = async (page, path, item) => {
  await page.click(`[data-marxy-tab-path="${path}"]`, { button: 'right' });
  await page.getByText(item, { exact: true }).first().click();
};

const fire = (page, src) => page.evaluate((src) => { void (new Function('h', 'return (async()=>{' + src + '})()'))(window.__marxyHandle); }, src);
const mk = async () => {
  const p = await setup([]);
  await p.evaluate(async () => { const h = window.__marxyHandle; await h.openScratch('', { source: true }); });
  await new Promise(r => setTimeout(r, 800));
  await p.evaluate(async () => { const h = window.__marxyHandle; const pane = h.panes().panes[1]; h.panes().focus(pane); await pane.view.setMode('source'); const { activeSourceEditor } = await import('/src/source/editor.ts'); const v = activeSourceEditor(pane.parts.source).view; v.dispatch({ changes: { from: 0, insert: 'SCRATCHTYPED' } }); h.panes().focus(h.panes().panes[0]); });
  console.log('before', JSON.stringify(await state(p)));
  return p;
};
const scen = {
  async scratchThenScratch() { const p = await mk(); await fire(p, "await h.openScratch('other', {});"); return p; },
  async scratchThenOpenBeside() { const p = await mk(); await fire(p, "await h.open('/r/C.txt', { target: 'other' });"); return p; },
  async scratchTabClose() { const p = await mk(); await p.evaluate(() => { const r = window.__marxyHandle.frame().tabs; const t = r.model.tabs.find((t) => t.path.startsWith('untitled') ); void r.close(t.id); }); return p; },
  async scratchClosePane() { const p = await mk(); await fire(p, "await h.panes().close(h.panes().panes[1]);"); return p; },
  async scratchCloseOthers() { const p = await mk(); await menu(p, '/r/A.txt', 'Close the others'); return p; },
  async scratchCloseRight() { const p = await mk(); await menu(p, '/r/A.txt', 'Close the tabs to the right'); return p; },
  async scratchNarrow() { const p = await mk(); await p.setViewportSize({ width: 560, height: 900 }); return p; },
};
for (const [name, fn] of Object.entries(scen)) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  try {
    const p = await T(fn(), 30000);
    await new Promise((r) => setTimeout(r, 1200));
    console.log(name, JSON.stringify(await T(state(p))));
  } catch (e) { console.log(name, 'ERR', e.message.slice(0, 200)); }
}
await browser.close(); await closeKit(); process.exit(0);
