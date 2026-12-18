export default async ({ boot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const info = () => page.evaluate(() => ({ menu: !!document.querySelector('[role="menu"]'), notice: document.querySelector('.marxy-notice, [role="status"]')?.textContent?.slice(0, 40) ?? null }));
  const open = async () => { await page.locator('.marxy-article pre').first().click(); await page.keyboard.press('Enter'); await page.waitForTimeout(300); };
  const fire = (init) => page.evaluate((i) => window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...i })), init);
  for (const [label, init] of [['repeat Enter', { key: 'Enter', code: 'Enter', repeat: true }], ['Ctrl+Enter', { key: 'Enter', code: 'Enter', ctrlKey: true }], ['Alt+Enter', { key: 'Enter', code: 'Enter', altKey: true }], ['Meta+Space', { key: ' ', code: 'Space', metaKey: true }]]) {
    await open(); const a = await info(); await fire(init); await page.waitForTimeout(300);
    console.log(label, 'before', JSON.stringify(a), 'after', JSON.stringify(await info()));
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  }
};
