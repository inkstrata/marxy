// Outline: Alt+Up on a section whose heading text repeats; the row keys are slugs numbered by position.
export default async ({ boot, plantText, open }) => {
  const A = '/r/a.md';
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, A, '# T\n\n## Alpha\n\nAAA\n\n## Same\n\nfirst body\n\n## Same\n\nsecond body\n');
  await open(page, A);
  await page.waitForTimeout(600);
  const hnd = '(window.__marxyHandle ?? window.marxy.handle)';
  await page.evaluate(`${hnd}.frame().left.show('outline', undefined, false)`);
  await page.waitForSelector('.marxy-drawer [data-marxy-left-row^="h:"]', { timeout: 10000 });
  console.log('rows', await page.evaluate(() => [...document.querySelectorAll('.marxy-drawer [data-marxy-left-row^="h:"]')].map((r) => r.dataset.marxyLeftRow)));
  await page.evaluate(`${hnd}.frame().left.focusPanel()`);
  await page.keyboard.press('Home');
  for (let i = 0; i < 8; i++) { const c = await page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow); if (c === 'h:same-2') break; await page.keyboard.press('j'); }
  const cur = () => page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow);
  const text = () => page.evaluate(`${hnd}.panes().focused.content.store().snapshot().buffer.text`);
  console.log('cursor', await cur());
  await page.keyboard.press('Alt+ArrowUp');
  await page.waitForTimeout(500);
  console.log('after 1st Alt+Up cursor', await cur(), JSON.stringify(await text()));
  await page.keyboard.press('Alt+ArrowUp');
  await page.waitForTimeout(500);
  console.log('after 2nd Alt+Up cursor', await cur(), JSON.stringify(await text()));
};
