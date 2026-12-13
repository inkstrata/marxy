export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/x.txt', 'x line\nsecond\n');
  await plantText(page, '/demo/h.txt', 'held line\nthird\n');
  await open(page, '/demo/x.txt');
  await page.waitForTimeout(400);
  await page.evaluate(async () => {
    const h = window.marxy.handle; const held = await import('/src/left/held.ts');
    const st = await held.storeToStage(h, '/demo/h.txt');
    await st.apply({ range: { start: 0, end: 4 }, replacement: 'STAGED', label: 'stage' });
    await h.toggleMode(); h.focusSource();
  });
  await page.waitForSelector('.cm-content', { timeout: 10000 });
  await page.click('.cm-content'); await page.keyboard.press('Control+Home');
  await page.keyboard.type('TYPED ', { delay: 40 });
  await page.waitForTimeout(500);
  console.log('TABS', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-marxy-tab-path]')].map((t) => t.getAttribute('data-marxy-tab-path') + (t.querySelector('.marxy-tab-close[data-marxy-dirty]') ? ' *DIRTY*' : '')))));
  await page.click('button[aria-label="Places"]'); await page.waitForTimeout(800);
  console.log('PLACES', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[title*="/demo/x.txt"],[title*="/demo/h.txt"]')].map((n) => n.title + ' | ' + n.className))));
  await page.click('button[aria-label="Search"]'); await page.waitForTimeout(500);
  console.log('SEARCHTXT', JSON.stringify(await page.evaluate(() => document.body.innerText.replace(/\s+/g,' ').match(/.{0,60}nsaved.{0,60}/g))));
};
