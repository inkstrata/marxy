export default async ({ boot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await page.evaluate(async () => (await import('/src/studio/studio.ts')).openStudioSurface('fit'));
  await page.waitForSelector('.marxy-studio-fit .marxy-studio-fit-side .marxy-article p');
  const s = () => page.evaluate(() => document.querySelector('.marxy-studio-fit-q').textContent + ' | ' + document.querySelector('.marxy-studio-fit-step').textContent);
  const fire = (init) => page.evaluate((i) => document.querySelector('.marxy-studio').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...i })), init);
  console.log('start', await s());
  for (const [label, init] of [['1 repeat', { key: '1', code: 'Digit1', repeat: true }], ['2 repeat', { key: '2', code: 'Digit2', repeat: true }], ['Ctrl+1', { key: '1', code: 'Digit1', ctrlKey: true }], ['Meta+1', { key: '1', code: 'Digit1', metaKey: true }], ['Alt+2', { key: '2', code: 'Digit2', altKey: true }]]) {
    await fire(init); await page.waitForTimeout(150); console.log(label, await s());
  }
};
