const R = 'file:///D:/Dev/marxy-wt/hunt-10/apps/desktop/test/support/';
const { bootTwoPanes } = await import(R + 'two-pane.mjs');
const { openBrowser, closeKit } = await import(R + 'kit.mjs');
const files = { '/r/A.md': '# A\n\nfirst para\n\nsecond para\n', '/r/B.md': '# B\n\nbee\n', '/r/C.md': '# C\n\ncee\n' };
const browser = await openBrowser();
const T = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
async function setup(typedSlots, extra = []) {
  const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
  await bootTwoPanes(page, { files, open: ['/r/A.md', '/r/B.md'] });
  for (const e of extra) await page.evaluate((p) => window.__marxyHandle.open(p), e).catch(() => {});
  if (extra.length) await page.evaluate(() => window.__marxyHandle.open('/r/A.md'));
  await page.evaluate(() => { const h = window.__marxyHandle; h.panes().focus(h.panes().panes[0]); });
  for (const slot of typedSlots) {
    await page.evaluate(async () => { const h = window.__marxyHandle; h.panes().focus(h.panes().panes[0]); const i = new TextDecoder().decode(h.panes().panes[0].content.store().snapshot().buffer.bytes).indexOf('first'); h.selection.selectBlockAtByte(i); });
    await page.keyboard.press('Control+Enter');
    await page.waitForSelector('.marxy-block-editor');
    await page.keyboard.press('Control+End');
    await page.keyboard.type('BLK');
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
    blk: document.querySelectorAll('.marxy-block-editor').length, heldUnsaved: ['/r/A.md','/r/B.md','/r/C.md'].filter((p) => hasUnsavedAt(h, p)),
  };
});
const menu = async (page, path, item) => {
  await page.click(`[data-marxy-tab-path="${path}"]`, { button: 'right' });
  await page.getByText(item, { exact: true }).first().click();
};

const fire = (page, src) => page.evaluate((src) => { void (new Function('h', 'return (async()=>{' + src + '})()'))(window.__marxyHandle); }, src);
const scen = {
  async blkSanity() { return await setup([0]); },
  async blkKitOpenHere() { const p = await setup([0]); await fire(p, "const k = (await import('/src/kits/context.ts')).kitContextOf(h); await k.open('/r/C.md', { here: true });"); return p; },
  async blkClosePane0() { const p = await setup([0]); await fire(p, "await h.panes().close(h.panes().panes[0]);"); return p; },
  async blkTabClose() { const p = await setup([0]); await p.evaluate(() => { const r = window.__marxyHandle.frame().tabs; void r.close(r.model.byPath('/r/A.md').id); }); return p; },
  async blkColumns() { const p = await setup([0]); await fire(p, "const m = await import('/src/commands/columns.ts'); await m.showInColumns(h);"); return p; },
  async blkScratchBeside() { const p = await setup([0]); await p.evaluate(() => { const h = window.__marxyHandle; h.panes().focus(h.panes().panes[1]); }); await fire(p, "await h.panes().close(h.panes().panes[0]);"); return p; },
  async blkCloseOthersB() { const p = await setup([0]); await menu(p, '/r/B.md', 'Close the others'); return p; },
  async blkNarrow() { const p = await setup([0]); await p.evaluate(() => { const h = window.__marxyHandle; h.panes().focus(h.panes().panes[1]); }); await p.setViewportSize({ width: 560, height: 900 }); return p; },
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
