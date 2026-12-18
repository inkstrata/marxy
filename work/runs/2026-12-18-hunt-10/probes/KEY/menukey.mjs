export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/a.md', '# A\n'); await open(page, '/demo/a.md'); await page.waitForTimeout(600);
  const st = () => page.evaluate(() => ({ menus: document.querySelectorAll('[role=menu]').length, first: [...document.querySelectorAll('[role=menu] [role=menuitem]')].slice(0,3).map(e=>e.textContent.trim().slice(0,20)), active: (document.activeElement?.className||document.activeElement?.tagName||'').toString().slice(0,40) }));
  await page.focus('.marxy-tabbar .marxy-tab-open');
  for (const k of ['Shift+F10', 'Shift+F10', 'ContextMenu', 'Escape', 'ContextMenu']) {
    await page.keyboard.press(k); await page.waitForTimeout(500);
    console.log(k, JSON.stringify(await st()));
  }
  // page, nothing focused
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press('Escape');
  await page.keyboard.press('Shift+F10'); await page.waitForTimeout(500);
  console.log('page Shift+F10', JSON.stringify(await st()));
};
