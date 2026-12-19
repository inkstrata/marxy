export default async ({ boot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const T = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('stall')), ms))]);
  await T(page.evaluate(async () => (await import('/src/studio/studio.ts')).openStudioSurface('fit')));
  await page.waitForSelector('.marxy-studio-fit .marxy-studio-fit-side .marxy-article p');
  const step = () => page.evaluate(() => document.querySelector('.marxy-studio-fit-step')?.textContent);
  const fire = (init) => page.evaluate((i) => document.querySelector('.marxy-studio').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...i })), init);
  console.log('start', await step());
  await fire({ key: '1', code: 'Digit1' });
  console.log('after plain 1', await step());
  await fire({ key: '1', code: 'Digit1', ctrlKey: true });
  console.log('after Ctrl+1', await step());
  await fire({ key: '1', code: 'Digit1', metaKey: true });
  console.log('after Meta+1', await step());
  for (let i = 0; i < 3; i++) await fire({ key: ' ', code: 'Space', repeat: true });
  console.log('after 3 repeat spaces', await step(), await page.evaluate(() => !document.querySelector('.marxy-studio-fit-summary').hidden));
};
