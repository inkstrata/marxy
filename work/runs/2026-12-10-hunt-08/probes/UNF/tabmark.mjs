export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/x.txt', 'x line\nsecond\n');
  await open(page, '/demo/x.txt');
  await page.waitForTimeout(500);
  const tabs = () => page.evaluate(() => [...document.querySelectorAll('[data-marxy-tab-path]')].map((t) => t.getAttribute('data-marxy-tab-path') + (t.querySelector('.marxy-tab-close[data-marxy-dirty]') ? ' *DIRTY*' : '') + ' title=' + JSON.stringify(t.title)));
  await page.evaluate(async () => { await window.marxy.handle.toggleMode(); window.marxy.handle.focusSource(); });
  await page.waitForSelector('.cm-content', { timeout: 10000 });
  await page.click('.cm-content');
  await page.keyboard.press('Control+Home');
  await page.keyboard.type('TYPED ', { delay: 40 });
  await page.waitForTimeout(500);
  console.log('TABS typed', JSON.stringify(await tabs()));
  console.log('HEAD chips', JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('.marxy-head *')].filter(n=>/nsaved/.test(n.textContent)&&n.children.length===0).map(n=>n.textContent))));
  await page.screenshot({ path: 'work/runs/2026-12-10-hunt-08/probes/UNF/tabmark.png' });
};
