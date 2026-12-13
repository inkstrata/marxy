export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantBytes(page, '/demo/m.txt', Buffer.from('😀😀 a\u200Bb\n\tx\u200Bz\n', 'utf8'));
  await open(page, '/demo/m.txt');
  await page.keyboard.press('Control+3'); await page.waitForTimeout(900);
  const marks = await page.evaluate(() => [...document.querySelectorAll('.marxy-source-mark')].map((n) => n.title));
  console.log('marks', JSON.stringify(marks));
  // caret readout just after each U+200B
  await page.keyboard.press('Control+Home'); await page.keyboard.press('End'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(200);
  console.log(await page.evaluate(() => document.querySelector('.marxy-source-readout').textContent + ' | ' + document.querySelector('.marxy-source-character').textContent));
};
