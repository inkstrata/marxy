export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/h2.md', Array.from({ length: 30 }, (_, i) => `row${i + 1}`).join('\n') + '\n');
  await open(page, '/demo/h2.md'); await page.waitForTimeout(800);
  await page.keyboard.press('Control+e'); await page.waitForTimeout(800);
  await page.keyboard.press('Control+Home');
  const n = () => page.evaluate(() => document.querySelector('.cm-content')?.innerText.split('\n').filter(Boolean).length);
  console.log('before', await n());
  // synthetic repeats with event.repeat=true, five times
  for (let i = 0; i < 5; i++) await page.evaluate((rep) => { const t = document.activeElement; t.dispatchEvent(new KeyboardEvent('keydown', { key: 'K', code: 'KeyK', ctrlKey: true, shiftKey: true, repeat: rep, bubbles: true, cancelable: true })); }, i > 0);
  await page.waitForTimeout(400);
  console.log('after 1 press + 4 repeats of Ctrl+Shift+K', await n(), '(5 distinct presses would give 25)');
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Control+Shift+K'); }
  await page.waitForTimeout(300);
  console.log('after 3 distinct presses more', await n());
};
