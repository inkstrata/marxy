// Search results are lines of the file as it was searched; edit the file, then replace on a hit.
export default async ({ boot, plantText, open }) => {
  const A = '/r/a.md';
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, A, '# A\n\nOne.\n\nTwo here.\n\nThree.\n');
  await open(page, A);
  await page.waitForTimeout(600);
  const hnd = '(window.__marxyHandle ?? window.marxy.handle)';
  await page.evaluate(`${hnd}.frame().left.show('search', { q: 'here', scope: 'file' }, false)`);
  await page.waitForSelector('.marxy-drawer [data-marxy-left-row^="h:"]', { timeout: 10000 });
  await page.locator('.marxy-drawer [data-marxy-left-field=search-r]').fill('there');
  await page.waitForTimeout(600);
  const hits = () => page.evaluate(() => [...document.querySelectorAll('.marxy-drawer [data-marxy-left-row^="h:"]')].map((r) => r.dataset.marxyLeftRow + ' | ' + r.textContent));
  console.log('hits', await hits());
  const text = () => page.evaluate(`${hnd}.panes().focused.content.store().snapshot().buffer.text`);
  // a new line above that also contains "here" is typed in the document; the old hit's line number is now wrong
  await page.evaluate(`${hnd}.panes().focused.content.store().apply({ range: { start: 5, end: 5 }, replacement: 'Zero here too.\\n\\n', label: 'x' })`);
  await page.waitForTimeout(1500);
  console.log('doc', JSON.stringify(await text()));
  console.log('hits after edit', await hits());
  const row = page.locator('.marxy-drawer [data-marxy-left-row^="h:"]').first();
  await page.evaluate(`${hnd}.frame().left.focusPanel()`);
  await page.keyboard.press('Home');
  for (let i = 0; i < 6; i++) { const c = await page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow); if (c?.startsWith('h:')) break; await page.keyboard.press('j'); }
  console.log('cursor', await page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow));
  await page.keyboard.press('r');
  await page.waitForTimeout(800);
  console.log('doc after r', JSON.stringify(await text()));
};
