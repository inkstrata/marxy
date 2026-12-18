export default async ({ boot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await page.keyboard.press('Control+KeyP');
  await page.waitForSelector('#marxy-palette[open]');
  await page.fill('#marxy-palette .marxy-palette-query', 'pg16');
  await page.waitForTimeout(800);
  const pinned = () => page.evaluate(() => JSON.stringify(window.__marxyPalette?.session?.pinned ?? 'no hook'));
  const fire = (init) => page.evaluate((i) => window.dispatchEvent(new KeyboardEvent('keydown', { key: '.', code: 'Period', ctrlKey: true, bubbles: true, cancelable: true, ...i })), init);
  console.log('start', await pinned());
  await fire({}); await page.waitForTimeout(150); console.log('press', await pinned());
  await fire({ repeat: true }); await page.waitForTimeout(150); console.log('repeat 1', await pinned());
  await fire({ repeat: true }); await page.waitForTimeout(150); console.log('repeat 2', await pinned());
  await fire({ shiftKey: true }); await page.waitForTimeout(150); console.log('Ctrl+Shift+. ', await pinned());
};
