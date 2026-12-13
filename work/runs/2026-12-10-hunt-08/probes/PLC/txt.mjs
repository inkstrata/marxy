const md = '# B\n\n' + Array.from({ length: 200 }, (_, p) => `B-P${p} text paragraph.`).join('\n\n') + '\n';
const mk = (n) => Array.from({ length: n }, (_, i) => `plain text line ${i} here`).join('\n') + '\n';
const prose = Array.from({ length: 300 }, (_, i) => `Paragraph ${i} of ordinary prose that goes on for a sentence or two so it wraps.`).join('\n\n') + '\n';
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const files = { '/demo/a.txt': mk(3000), '/demo/b.txt': mk(300), '/demo/c.txt': prose, '/demo/e.md': md };
  for (const [p, t] of Object.entries(files)) await plantText(page, p, t);
  const sleep = (ms) => page.waitForTimeout(ms);
  const o = async (p) => { await page.evaluate((p) => window.marxy.handle.open(p), p); await sleep(1500); };
  for (const p of ['/demo/a.txt', '/demo/b.txt', '/demo/c.txt']) {
    await o(p);
    await page.evaluate(() => scrollTo(0, 3000)); await sleep(900);
    const y1 = await page.evaluate(() => [Math.round(scrollY), document.documentElement.scrollHeight, document.body.dataset.marxyMode, document.querySelector('[data-marxy-kind]')?.dataset.marxyKind ?? document.body.dataset.marxyKind]);
    await o('/demo/e.md');
    await o(p);
    const y2 = await page.evaluate(() => Math.round(scrollY));
    console.log(p, JSON.stringify(y1), '->', y2);
  }
};
