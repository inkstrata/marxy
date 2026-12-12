export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const lines = [];
  for (let i = 0; i < 40; i++) lines.push(`2024-05-01 10:00:${String(i).padStart(2, '0')} ${i === 20 ? 'ERROR boom at step' : 'INFO routine message'} ${i}`);
  await plantText(page, '/demo/app.log', lines.join('\n') + '\n');
  await open(page, '/demo/app.log');
  await page.waitForSelector('.marxy-article pre');
  const race = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r('TIMEOUT'), 10000))]);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Filter by level');
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter'); await page.waitForTimeout(500); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  console.log(await race(page.evaluate(async () => {
    const { partText, partHtml } = await import('/src/export/page.ts');
    const art = document.querySelector('.marxy-article');
    const out = { hiddenText: art.querySelectorAll('.marxy-log-hidden-text').length, hiddenRun: art.querySelectorAll('.marxy-log-hidden-run').length, shown: art.innerText.split('\n').length };
    const t = partText(art, null);
    out.textLines = t.split('\n').length;
    out.textHasInfo = t.includes('routine message 3');
    const h = partHtml(art, { range: null, folds: 'shown', notes: null, lineOf: () => 0 });
    out.htmlHasInfo = h.includes('routine message 3');
    out.sample = t.slice(0, 120);
    return out;
  })));
};
