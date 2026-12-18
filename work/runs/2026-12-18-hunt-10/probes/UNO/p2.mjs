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
const scen = {
  async columnsTyped0() { const p = await setup([0]); await fire(p, "const m = await import('/src/commands/columns.ts'); await m.showInColumns(h);"); return p; },
  async columnsTyped1_focus1() { const p = await setup([1]); await p.evaluate(() => { const h = window.__marxyHandle; h.panes().focus(h.panes().panes[1]); }); await fire(p, "const m = await import('/src/commands/columns.ts'); await m.showInColumns(h);"); return p; },
  async columnsTwice() { const p = await setup([]); await p.evaluate(async () => { const m = await import('/src/commands/columns.ts'); await m.showInColumns(window.__marxyHandle); }); await new Promise(r=>setTimeout(r,800));
     // now columns in pane0; type in pane1 (B), then show in columns again from pane1
     await p.evaluate(async () => { const h = window.__marxyHandle; h.panes().focus(h.panes().panes[1]); });
     await p.evaluate(async () => { const h = window.__marxyHandle; const pane = h.panes().panes[1]; await pane.view.setMode('source'); const { activeSourceEditor } = await import('/src/source/editor.ts'); const v = activeSourceEditor(pane.parts.source).view; v.dispatch({ changes: { from: v.state.doc.length, insert: 'TYPED1' } }); });
     await fire(p, "const m = await import('/src/commands/columns.ts'); await m.showInColumns(h);"); return p; },
  async kitOpenHere0() { const p = await setup([0]); await fire(p, "const k = (await import('/src/kits/context.ts')).kitContextOf(h); await k.open('/r/C.txt', { here: true });"); return p; },
  async kitOpenBeside_typed1() { const p = await setup([1]); await fire(p, "const k = (await import('/src/kits/context.ts')).kitContextOf(h); await k.open('/r/C.txt', { beside: true });"); return p; },
  async scratchTyped1() { const p = await setup([1]); await fire(p, "await h.openScratch('x', {beside:true});"); return p; },
  async scratchTyped0() { const p = await setup([0]); await fire(p, "await h.openScratch('x', {});"); return p; },
  async closePaneTyped0() { const p = await setup([0]); await fire(p, "await h.panes().close(h.panes().panes[0]);"); return p; },
  async closePaneTyped1() { const p = await setup([1]); await fire(p, "await h.panes().close(h.panes().panes[1]);"); return p; },
  async closeLeftRightTyped() { const p = await setup([1]); await fire(p, "await h.panes().close(h.panes().panes[0]);"); return p; },
  async narrowTyped1() { const p = await setup([1]); await p.setViewportSize({ width: 560, height: 900 }); return p; },
  async narrowTyped0() { const p = await setup([0]); await p.evaluate(() => { const h = window.__marxyHandle; h.panes().focus(h.panes().panes[1]); }); await p.setViewportSize({ width: 560, height: 900 }); return p; },
  async sideTyped1() { const p = await setup([1]); await fire(p, "const k = (await import('/src/kits/context.ts')).kitContextOf(h); await k.side.show('x', { title: 'X', mount(b){ b.textContent='hi'; } });"); return p; },
  async glanceTyped1() { const p = await setup([1]); await fire(p, "const k = (await import('/src/kits/context.ts')).kitContextOf(h); await k.glance.show('/r/C.txt', {});"); return p; },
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
