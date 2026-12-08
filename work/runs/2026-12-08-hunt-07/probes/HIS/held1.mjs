export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const body = Array.from({ length: 30 }, (_, i) => `row${i + 1}`).join('\n') + '\n';
  await plantText(page, '/demo/h.md', body);
  await open(page, '/demo/h.md'); await page.waitForTimeout(800);
  await page.keyboard.press('Control+e'); await page.waitForTimeout(800);
  await page.keyboard.press('Control+Home');
  const text = () => page.evaluate(() => document.querySelector('.cm-content')?.innerText.split('\n').filter(Boolean).length);
  console.log('lines before', await text());
  async function held(chord, key, n = 5) {
    await page.keyboard.down('Control'); if (chord.includes('Shift')) await page.keyboard.down('Shift');
    for (let i = 0; i < n; i++) await page.keyboard.down(key);
    await page.keyboard.up(key); if (chord.includes('Shift')) await page.keyboard.up('Shift'); await page.keyboard.up('Control');
    await page.waitForTimeout(400);
  }
  await held('Ctrl+Shift', 'K');
  console.log('after held Ctrl+Shift+K x5 (delete line)', await text(), 'expected 25 if it repeats like typing');
  await held('Ctrl', 'D', 4);
  const sel = await page.evaluate(() => document.querySelectorAll('.cm-selectionBackground').length);
  console.log('after held Ctrl+D x4 selection layers', sel);
};
