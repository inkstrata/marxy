export default async ({ boot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const info = () => page.evaluate(() => ({ menu: !!document.querySelector('[role="menu"]'), rows: [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].map((r) => r.textContent.trim().slice(0, 30)), active: document.activeElement?.tagName, notice: document.querySelector('.marxy-notice, [role="status"]')?.textContent?.slice(0, 80) ?? null }));
  await page.locator('#doc pre[data-marxy-s], .marxy-article pre').first().click();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  console.log('after Enter', JSON.stringify(await info()));
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', repeat: true, bubbles: true, cancelable: true })));
  await page.waitForTimeout(400);
  console.log('after auto-repeat Enter', JSON.stringify(await info()));
};
