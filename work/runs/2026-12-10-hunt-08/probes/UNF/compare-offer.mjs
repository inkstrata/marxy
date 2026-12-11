export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/x.txt', 'x line\nsecond\n');
  await open(page, '/demo/x.txt');
  await page.waitForTimeout(400);
  await page.evaluate(async () => { await window.marxy.handle.toggleMode(); window.marxy.handle.focusSource(); });
  await page.waitForSelector('.cm-content', { timeout: 10000 });
  await page.click('.cm-content'); await page.keyboard.press('Control+Home');
  await page.keyboard.type('TYPED ', { delay: 40 });
  await page.waitForTimeout(300);
  const rows = async (label) => {
    await page.keyboard.press('Control+k'); await page.waitForTimeout(500);
    await page.keyboard.type('unsaved', { delay: 30 }); await page.waitForTimeout(800);
    console.log(label, JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[role=option]')].map(n => n.textContent.slice(0, 70)).filter(t => /nsaved|ompare/.test(t)))));
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  };
  await rows('UNFOLDED');
  await page.evaluate(() => window.marxy.handle.foldSource()); await page.waitForTimeout(500);
  console.log('dirty now', await page.evaluate(() => window.marxy.handle.document().snapshot().dirty));
  await page.click('.cm-content').catch(() => {});
  await rows('FOLDED');
};
