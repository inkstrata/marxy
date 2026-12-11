export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const lines = [];
  for (let i = 0; i < 30; i++) lines.push(`2024-06-02 09:00:${String(i).padStart(2, '0')} ${i === 12 ? 'ERROR disk gone' : 'INFO ok-line'} n${i}`);
  await plantText(page, '/demo/svc.log', lines.join('\n') + '\n');
  await open(page, '/demo/svc.log');
  await page.waitForSelector('.marxy-article pre');
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Filter by level');
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  const r = await Promise.race([page.evaluate(async () => {
    const { partText, partHtml } = await import('/src/export/page.ts');
    const { textFromRange } = await import('/src/selection/copy-text.ts');
    const { htmlFromRange } = await import('/src/selection/copy-html.ts');
    const art = document.querySelector('.marxy-article');
    const rg = document.createRange(); rg.selectNodeContents(art);
    const t = partText(art, null);
    return { hiddenEls: art.querySelectorAll('.marxy-log-hidden-text').length, pageText: art.innerText.split('\n').filter(Boolean).length,
      exportTextInfoLines: t.split('\n').filter((l) => l.includes('INFO')).length,
      exportHtmlInfo: (partHtml(art, { range: null, folds: 'open', notes: null, lineOf: () => 0 }).match(/INFO/g) || []).length,
      rangeTextInfo: (textFromRange(rg).match(/INFO/g) || []).length, richHtmlInfo: (htmlFromRange(rg).match(/INFO/g) || []).length };
  }), new Promise((x) => setTimeout(() => x('TIMEOUT'), 10000))]);
  console.log(JSON.stringify(r));
};
