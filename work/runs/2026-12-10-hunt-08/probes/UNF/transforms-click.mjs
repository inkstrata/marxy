export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/x.txt', 'x line\nsecond\n');
  await open(page, '/demo/x.txt');
  await page.waitForTimeout(400);
  await page.evaluate(async () => { await window.marxy.handle.toggleMode(); window.marxy.handle.focusSource(); });
  await page.waitForSelector('.cm-content', { timeout: 10000 });
  await page.click('.cm-content'); await page.keyboard.press('Control+Home'); await page.keyboard.press('End');
  await page.keyboard.type('     ', { delay: 40 });
  await page.waitForTimeout(400);
  console.log('unfolded', await page.evaluate(() => window.marxy.handle.hasUnfoldedSource()));
  await page.click('button[aria-label="Transforms"]'); await page.waitForTimeout(800);
  const txt = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').match(/Trim trailing spaces.{0,60}/)?.[0]);
  console.log('ROW unfolded:', await txt());
  await page.getByText('Trim trailing spaces', { exact: false }).first().click(); await page.waitForTimeout(800);
  console.log('AFTER CLICK', JSON.stringify(await page.evaluate(() => ({ notices: [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent), dirty: window.marxy.handle.document().snapshot().dirty, text: new TextDecoder().decode(window.marxy.handle.document().snapshot().buffer.bytes), row: document.body.innerText.replace(/\s+/g, ' ').match(/Trim trailing spaces.{0,50}/)?.[0] }))));
};
