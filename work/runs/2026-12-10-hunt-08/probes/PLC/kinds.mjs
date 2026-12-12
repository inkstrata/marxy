const md = '# B\n\n' + Array.from({ length: 200 }, (_, p) => `B-P${p} text paragraph.`).join('\n\n') + '\n';
const csv = 'id,name,val\n' + Array.from({ length: 3000 }, (_, i) => `${i},name${i},${i * 3}`).join('\n') + '\n';
const json = JSON.stringify({ items: Array.from({ length: 2000 }, (_, i) => ({ id: i, name: `n${i}`, tags: ['a', 'b'] })) }, null, 2);
const log = Array.from({ length: 4000 }, (_, i) => `2026-12-10T10:${String(i % 60).padStart(2, '0')}:00 INFO line number ${i} of the log`).join('\n') + '\n';
const diff = Array.from({ length: 300 }, (_, i) => `diff --git a/f${i}.txt b/f${i}.txt\n--- a/f${i}.txt\n+++ b/f${i}.txt\n@@ -1,2 +1,2 @@\n-old ${i}\n+new ${i}\n same\n`).join('');
const txt = Array.from({ length: 3000 }, (_, i) => `plain text line ${i} here`).join('\n') + '\n';
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const files = { '/demo/t.csv': csv, '/demo/d.json': json, '/demo/l.log': log, '/demo/x.diff': diff, '/demo/p.txt': txt, '/demo/B.md': md };
  for (const [p, t] of Object.entries(files)) await plantText(page, p, t);
  const sleep = (ms) => page.waitForTimeout(ms);
  // the biggest scrollable element
  const state = () => page.evaluate(() => {
    const cands = [document.scrollingElement, ...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 200 && (e === document.scrollingElement || ['auto', 'scroll'].includes(getComputedStyle(e).overflowY)) && e.clientHeight > 200);
    cands.sort((a, b) => b.scrollHeight - a.scrollHeight);
    const s = cands[0];
    return s ? { tag: s.tagName + '.' + (s.className + '').slice(0, 30), top: Math.round(s.scrollTop) } : null;
  });
  const scrollTo = (v) => page.evaluate((v) => {
    const cands = [document.scrollingElement, ...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 200 && (e === document.scrollingElement || ['auto', 'scroll'].includes(getComputedStyle(e).overflowY)) && e.clientHeight > 200);
    cands.sort((a, b) => b.scrollHeight - a.scrollHeight); cands[0].scrollTop = v;
  }, v);
  const o = async (p) => { await page.evaluate((p) => window.marxy.handle.open(p), p); await sleep(1500); };
  for (const p of Object.keys(files).filter((p) => p !== '/demo/B.md')) {
    await o(p);
    const mode = await page.evaluate(() => document.body.dataset.marxyMode);
    await scrollTo(6000); await sleep(800);
    const a = await state();
    await o('/demo/B.md');
    await page.keyboard.press('Control+['); await sleep(1800);
    const b = await state();
    await o('/demo/B.md'); await o(p);
    const c = await state();
    console.log(p, mode, 'scrolled', JSON.stringify(a), 'Back', JSON.stringify(b), 'open', JSON.stringify(c));
  }
};
