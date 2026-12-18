export default async ({ boot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await page.waitForTimeout(800);
  const open = () => page.evaluate(() => !!document.querySelector('#marxy-palette[open]') || !!document.querySelector('dialog[open]'));
  const fire = (init) => page.evaluate((init) => { const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }); document.body.dispatchEvent(e); return e.defaultPrevented; }, init);
  // US: Ctrl+/ ; German: the / is Shift+7
  console.log('US Ctrl+/ prevented', await fire({ key: '/', code: 'Slash', ctrlKey: true }), 'open', await open());
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  console.log('DE Ctrl+Shift+7 (key "/") prevented', await fire({ key: '/', code: 'Digit7', ctrlKey: true, shiftKey: true }), 'open', await open());
};
