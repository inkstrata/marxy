const FILES = ['plans/pg16-upgrade-plan.md','reading/tide-table.txt','reading/the-case-for-ragged-lines.pdf','data/p95-latency.csv','logs/build-2026-10-14.log','documents/harbour-survey-2026.docx','documents/tide-gauge-upgrade.pptx','sheets/tide-log-2026.xlsx','mail/low-water-notice.eml','notebooks/tide-heights.ipynb','site/harbour-notice.html','sheets/harbour-dues-1999.xls','documents/harbour-survey-1998.doc','archives/vendor-drop.zip'];
const W = ['the', 'tide', 'e'];
export default async ({ boot, open }) => {
  const page = await boot(FILES[0]);
  for (const f of FILES) {
    await open(page, '/demo/' + f); await page.waitForTimeout(2000);
    for (const w of W) {
      await page.keyboard.press('Escape');
      await page.keyboard.press('Control+f');
      await page.keyboard.press('Control+a');
      await page.keyboard.type(w);
      await page.waitForTimeout(1200);
      const count = await page.textContent('.marxy-find-count').catch(() => 'none');
      // marks painted vs text: count visible text occurrences in the pane's main content (incl. iframes ignored)
      const dom = await page.evaluate((w) => {
        const root = document.querySelector('#doc') ?? document.body;
        const t = (root.innerText || '').toLowerCase();
        return t.split(w).length - 1;
      }, w);
      // step through with Enter until wrap
      const seen = [];
      for (let i = 0; i < 400; i++) {
        const c = await page.textContent('.marxy-find-count').catch(() => '');
        const m = /^(\d+) of (\d+)/.exec(c); if (!m) break;
        if (seen.length && m[1] === seen[0]) break;
        seen.push(m[1]);
        await page.keyboard.press('Enter');
        await page.waitForTimeout(25);
      }
      console.log(f.padEnd(40), w.padEnd(5), 'count', JSON.stringify(count), 'dom', dom, 'stepped', seen.length);
    }
    await page.keyboard.press('Escape');
  }
};
