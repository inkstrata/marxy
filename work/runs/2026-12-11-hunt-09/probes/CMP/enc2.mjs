export default async ({ boot, open }) => {
  const page = await boot('encodings/harbourmaster-1998.txt');
  await page.waitForTimeout(500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('~tide-notes');
  await page.waitForTimeout(800);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2000);
  const t = await page.evaluate(() => document.body.innerText);
  const i = t.indexOf('The comparison you');
  console.log('PAGE:', JSON.stringify(t.slice(Math.max(0, i - 50), i + 1100)));
  console.log('HAS NUL:', t.includes('\u0000'), 'FFFD:', t.includes('�'));
};
