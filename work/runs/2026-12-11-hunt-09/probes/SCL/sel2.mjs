import { readFileSync } from 'node:fs';
const FILES = ['plans/pg16-upgrade-plan.md','reading/tide-table.txt','reading/the-case-for-ragged-lines.pdf','data/p95-latency.csv','data/release.json','logs/build-2026-10-14.log','src/indexer.rs','documents/harbour-survey-2026.docx','documents/tide-gauge-upgrade.pptx','sheets/tide-log-2026.xlsx','mail/low-water-notice.eml','notebooks/tide-heights.ipynb','site/harbour-notice.html','data/ci.yaml','data/index-runs.jsonl'];
const T = (p, ms, label) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('TIMEOUT ' + label)), ms))]);
export default async ({ boot, open }) => {
  const page = await boot(FILES[0]);
  const mod = 'Control';
  for (const f of FILES) {
    try {
      await T(open(page, '/demo/' + f), 15000, 'open');
      await page.waitForTimeout(1500);
      const n0 = await page.evaluate(() => window.marxy.handle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length);
      await page.mouse.click(720, 450).catch(() => {});
      await page.keyboard.press(`${mod}+KeyA`);
      await page.keyboard.press(`${mod}+KeyC`);
      await page.waitForTimeout(1000);
      const got = await page.evaluate((n0) => {
        const w = window.marxy.handle.shell.calls.filter((c) => c.method === 'clipboardWriteItem');
        if (w.length <= n0) return null;
        const plain = w[w.length - 1].args[0].find((r) => /plain/.test(r.type));
        return new TextDecoder().decode(plain.bytes);
      }, n0);
      let src = null; try { src = readFileSync('D:/Dev/marxy-wt/hunt-09/fixtures/demo/' + f, 'utf8'); } catch {}
      const words = (s) => (s.match(/[A-Za-z0-9]{3,}/g) ?? []).length;
      console.log(f.padEnd(40), 'copied', got === null ? 'NONE' : got.length + ' w=' + words(got), src && !/\x00/.test(src.slice(0,500)) ? 'src ' + src.length + ' w=' + words(src) : '');
    } catch (e) { console.log(f, 'ERR', e.message); }
  }
};
