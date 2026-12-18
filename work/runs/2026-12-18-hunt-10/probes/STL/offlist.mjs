export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/loose/x.md', '# x\n');
  await open(page, '/loose/x.md', 800);
  const tabs = () => page.evaluate(() => window.marxy.handle.frame().tabs.model.tabs.map((t) => t.path));
  await page.evaluate(() => { const m = window.marxy.handle.frame().tabs.model; for (const t of [...m.tabs]) if (t.path !== '/loose/x.md') m.remove(t.id); });
  console.log('tabs', await tabs());
  await page.evaluate(() => window.marxy.handle.frame().left.show('places', undefined, true));
  await page.waitForTimeout(800);
  const sel = '[data-marxy-left-row="f:/loose/x.md"]';
  console.log('row present', await page.locator(sel).count());
  await page.locator(sel).click(); console.log('cur', await page.evaluate(() => document.querySelector('.marxy-l-cur')?.dataset.marxyLeftRow));
  console.log('groups', await page.evaluate(() => [...document.querySelectorAll('[data-marxy-left-row^="g:"]')].map((g) => g.dataset.marxyLeftRow))); await page.keyboard.press('Enter'); console.log('menu', await page.evaluate(() => document.querySelector('[role=menu]')?.textContent)); await page.keyboard.press('Escape'); await page.keyboard.press('d');
  await page.waitForTimeout(800);
  console.log('tabs after d', await tabs());
  console.log('notices', await page.evaluate(() => [...document.querySelectorAll('.marxy-notice')].map((n) => n.textContent.trim().slice(0, 120))));
  console.log('foot', await page.evaluate(() => document.querySelector('.marxy-l-foot')?.textContent), 'active', await page.evaluate(() => document.activeElement?.className)); console.log('row still', await page.locator(sel).count());
};
