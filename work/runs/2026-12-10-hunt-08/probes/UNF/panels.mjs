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
  await page.waitForTimeout(500);
  const panel = () => page.evaluate(() => { const p = document.querySelector('[data-marxy-left-panel], .marxy-left-body, .marxy-panel'); return (p ? p.innerText : document.body.innerText).replace(/\s+/g, ' ').slice(0, 700); });
  for (const name of ['Versions', 'Export', 'Places', 'Transforms']) {
    await page.click(`button[aria-label="${name}"]`);
    await page.waitForTimeout(700);
    console.log('PANEL', name, JSON.stringify(await panel()));
    console.log('  badge', JSON.stringify(await page.evaluate((n) => document.querySelector(`button[aria-label="${n}"]`).outerHTML.slice(0, 300), name)));
  }
  console.log('FOCUS', await page.evaluate(() => document.activeElement.className));
  console.log('STILL unfolded', await page.evaluate(() => window.marxy.handle.hasUnfoldedSource()));
};
