import { readFileSync } from 'node:fs';
const FILES = ['plans/pg16-upgrade-plan.md','reading/tide-table.txt','reading/the-case-for-ragged-lines.pdf','data/p95-latency.csv','data/release.json','logs/build-2026-10-14.log','src/indexer.rs','documents/harbour-survey-2026.docx','documents/tide-gauge-upgrade.pptx','sheets/tide-log-2026.xlsx','mail/low-water-notice.eml','notebooks/tide-heights.ipynb','site/harbour-notice.html','data/ci.yaml'];
const T = (p, ms, label) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('TIMEOUT ' + label)), ms))]);
export default async ({ boot, open }) => {
  let page = await boot(FILES[0]);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  for (const f of FILES) {
    try {
      await T(open(page, '/demo/' + f), 15000, 'open');
      await page.waitForTimeout(1500);
      await page.mouse.click(700, 500).catch(() => {});
      await page.keyboard.press('Escape');
      await page.keyboard.press('Control+a');
      await page.waitForTimeout(300);
      await page.evaluate(() => navigator.clipboard.writeText('SENTINEL'));
      await page.keyboard.press('Control+c');
      await page.waitForTimeout(800);
      const clip = await T(page.evaluate(() => navigator.clipboard.readText()), 5000, 'clip');
      const sel = await page.evaluate(() => (getSelection()?.toString() ?? '').length);
      console.log(f.padEnd(42), 'clip', clip.length, clip === 'SENTINEL' ? '(unchanged)' : '', 'sel', sel);
    } catch (e) { console.log(f, 'ERR', e.message); }
  }
};
