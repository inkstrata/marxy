export default async ({ boot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await page.evaluate(async () => (await import('/src/studio/studio.ts')).openStudioSurface('fit'));
  await page.waitForSelector('.marxy-studio-fit .marxy-studio-fit-side .marxy-article p');
  const s = () => page.evaluate(() => document.querySelector('.marxy-studio-fit-q').textContent + ' | ' + document.querySelector('.marxy-studio-fit-step').textContent);
  const fire = (init) => page.evaluate((i) => document.querySelector('.marxy-studio').dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...i })), init);
  console.log('start', await s());
  await fire({ key: ' ', code: 'Space' }); console.log('one space', await s());
  await fire({ key: ' ', code: 'Space', repeat: true }); console.log('one repeat space', await s());
  await fire({ key: ' ', code: 'Space', repeat: true }); console.log('second repeat space', await s());
};
