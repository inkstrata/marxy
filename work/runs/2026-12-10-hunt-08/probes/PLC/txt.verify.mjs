const mk = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('\n') + '\n';
const md = '# B\n\n' + Array.from({ length: 200 }, (_, p) => `B-P${p} text paragraph.`).join('\n\n') + '\n';
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const sleep = (ms) => page.waitForTimeout(ms);
  await plantText(page, '/demo/e.md', md);
  const cases = { '/demo/a.txt': mk(300, (i) => `plain text line ${i} here`), '/demo/b.txt': mk(3000, (i) => `plain text line ${i} here`), '/demo/c.txt': mk(400, (i) => `verse line ${i} of the poem`) };
  for (const [p, c] of Object.entries(cases)) await plantText(page, p, c);
  const info = () => page.evaluate(() => { const a = document.querySelector('article'); const els = [document.scrollingElement, ...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 50 && (e === document.scrollingElement || ['auto', 'scroll'].includes(getComputedStyle(e).overflowY))).sort((x, y) => y.scrollHeight - x.scrollHeight); return { top: Math.round(els[0]?.scrollTop ?? -1), reading: a?.closest('[data-marxy-reading]')?.getAttribute('data-marxy-reading') ?? a?.getAttribute('data-marxy-reading'), carriers: document.querySelectorAll('article [data-marxy-s]').length, pos: window.marxy.handle.position?.() }; });
  for (const p of Object.keys(cases)) {
    await page.evaluate((p) => window.marxy.handle.open(p), p); await sleep(1500);
    await page.evaluate(() => { const els = [document.scrollingElement, ...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 50 && (e === document.scrollingElement || ['auto', 'scroll'].includes(getComputedStyle(e).overflowY))).sort((x, y) => y.scrollHeight - x.scrollHeight); els[0].scrollTop = 3000; }); await sleep(900);
    console.log(p, 'scrolled', JSON.stringify(await info()));
    await page.evaluate(() => window.marxy.handle.open('/demo/e.md')); await sleep(1500);
    await page.keyboard.press('Control+['); await sleep(1500);
    console.log(p, 'back', JSON.stringify(await info()));
  }
};
