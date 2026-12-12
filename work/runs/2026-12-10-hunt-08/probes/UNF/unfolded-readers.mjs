// Source text typed, not folded: which readers see it?
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/x.txt', 'x line\nsecond\n');
  await open(page, '/demo/x.txt');
  await page.waitForTimeout(500);
  await page.evaluate(async () => { await window.marxy.handle.toggleMode(); window.marxy.handle.focusSource(); });
  await page.waitForSelector('.cm-content', { timeout: 10000 });
  await page.click('.cm-content');
  await page.keyboard.press('Control+Home');
  await page.keyboard.type('TYPED ', { delay: 40 });
  await page.waitForTimeout(300);
  console.log('STATE', JSON.stringify(await page.evaluate(() => {
    const h = window.marxy.handle; const p = h.panes().focused;
    return { storeDirty: p.content.store().snapshot().dirty, unfolded: h.hasUnfoldedSource(), hasUnsaved: p.content.hasUnsavedChanges(),
      tabDirty: !!document.querySelector('[data-marxy-tab-path] [data-marxy-dirty], [data-marxy-tab-path][data-marxy-dirty]'), cm: document.querySelector('.cm-content').innerText.slice(0,20) };
  })));
  // Line: look for compare rows
  await page.keyboard.press('Control+k'); await page.waitForTimeout(500);
  await page.keyboard.type('unsaved', { delay: 30 }); await page.waitForTimeout(700);
  console.log('LINE', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[role=option], .marxy-line-row, [data-marxy-line-row]')].map(n=>n.textContent.slice(0,80)).slice(0,10))));
  await page.screenshot({ path: 'work/runs/2026-12-10-hunt-08/probes/UNF/line.png' });
  await page.keyboard.press('Escape');
};
