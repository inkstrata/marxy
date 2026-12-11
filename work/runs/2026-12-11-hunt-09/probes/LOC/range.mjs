export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantBytes(page, '/demo/r.txt', Buffer.from('l1\nl2\nl3\nl4\nl5\nl6\n', 'utf8'));
  await open(page, '/demo/r.txt');
  const bar = () => page.evaluate(() => document.querySelector('.marxy-source-readout')?.textContent + ' | sel=' + (document.querySelector('.marxy-source-selection')?.textContent || '-') + ' | ' + document.querySelector('.marxy-verb-bar, [data-marxy-verb-bar]')?.textContent);
  for (const mode of ['Control+3', 'Control+1']) {
    await page.keyboard.press(mode); await page.waitForTimeout(600);
    await page.keyboard.press('Control+k'); await page.waitForTimeout(250);
    await page.keyboard.type(':2-4'); await page.waitForTimeout(400);
    console.log(mode, 'row:', await page.evaluate(() => document.querySelector('[data-marxy-line-row], .marxy-line-row')?.textContent));
    await page.keyboard.press('Enter'); await page.waitForTimeout(700);
    console.log(mode, 'after', await bar());
  }
};
