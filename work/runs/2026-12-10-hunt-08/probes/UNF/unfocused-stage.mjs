// Left pane: x.txt in Source with typed, unfolded text. Right pane focused on another file. A replace staged into x.txt (what Search/Transforms do via storeToStage + store.apply, after foldFirst which folds only the FOCUSED pane).
const dec = (b) => new TextDecoder().decode(b);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/x.txt', 'x line\nsecond\n');
  await open(page, '/demo/x.txt');
  await page.waitForTimeout(400);
  await page.evaluate(async () => { await window.marxy.handle.toggleMode(); window.marxy.handle.focusSource(); });
  await page.waitForSelector('.cm-content', { timeout: 10000 });
  await page.click('.cm-content'); await page.keyboard.press('Control+Home');
  await page.keyboard.type('TYPED ', { delay: 40 });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.marxy.handle.panes().openIn('other', '/demo/plans/pg16-upgrade-plan.md'));
  await page.waitForTimeout(800);
  await page.evaluate(() => { const ps = window.marxy.handle.panes(); ps.focus(ps.panes[1]); }); await page.waitForTimeout(300);
  const st = () => page.evaluate(() => { const h = window.marxy.handle; return { focused: h.panes().focused.path(), panes: h.panes().panes.map((p) => p.path() + ':' + p.view.mode + ':unfolded=' + p.view.sourceHasUnfoldedEdits()), cm: [...document.querySelectorAll('.cm-content')].map((c) => c.innerText.slice(0, 30)), storeText: new TextDecoder().decode(h.panes().panes[0].content.store().snapshot().buffer.bytes), dirty: h.panes().panes[0].content.store().snapshot().dirty }; });
  console.log('BEFORE', JSON.stringify(await st()));
  const r = await page.evaluate(async () => {
    const h = window.marxy.handle; const held = await import('/src/left/held.ts');
    if (h.hasUnfoldedSource()) await h.foldSource();  // foldFirst: focused pane only
    const s = await held.storeToStage(h, '/demo/x.txt');
    const t = new TextDecoder().decode(s.snapshot().buffer.bytes);
    const ok = await s.apply({ range: { file: '/demo/x.txt', start: 0, end: 6 }, replacement: 'REPLACED', label: 'stage', baseVersion: s.snapshot().version });
    return { ok, t };
  });
  console.log('STAGED', JSON.stringify(r));
  await page.waitForTimeout(800);
  console.log('AFTER', JSON.stringify(await st()));
  console.log('NOTICES', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent))));
  await page.evaluate(async () => { await window.marxy.handle.panes().panes[0].content.foldSource(); });
  await page.waitForTimeout(500);
  console.log('FOLDED', JSON.stringify(await st()));
  console.log('UNDO text history: tabs', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-marxy-tab-path]')].map((t) => t.getAttribute('data-marxy-tab-path') + (t.querySelector('.marxy-tab-close[data-marxy-dirty]') ? ' *DIRTY*' : '')))));
};
