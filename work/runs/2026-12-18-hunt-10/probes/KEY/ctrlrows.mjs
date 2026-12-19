export default async ({ boot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await page.waitForTimeout(800); await page.keyboard.press('Control+3'); await page.waitForTimeout(1200);
  for (const q of ['toggle task', 'toggle comment', 'select block']) {
    await page.keyboard.press('Control+Shift+p');
    await page.waitForTimeout(500);
    await page.keyboard.press('Control+a');
    await page.keyboard.type('>' + q);
    await page.waitForTimeout(700);
    console.log(q, '=>', await page.evaluate(() => [...document.querySelectorAll('#marxy-palette .marxy-palette-row')].slice(0,3).map(r => r.innerText.replace(/\n+/g,' / ')).join(' || ')));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
};
