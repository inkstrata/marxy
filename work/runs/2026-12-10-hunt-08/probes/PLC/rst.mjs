const N = 1500;
const rep = (f) => Array.from({ length: N }, (_, i) => f(i));
const files = {
  'a.rst': rep((i) => `Title ${i}\n========\n\nBody ${i} text.\n`).join('\n'),
  'a.org': rep((i) => `* Heading ${i}\nbody ${i}\n`).join(''),
  'a.srt': rep((i) => `${i + 1}\n00:00:${String(i % 60).padStart(2, '0')},000 --> 00:00:${String(i % 60).padStart(2, '0')},500\nSubtitle ${i}\n`).join('\n'),
};
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/z.md', '# Z\n\nz\n');
  for (const [n, t] of Object.entries(files)) await plantText(page, '/demo/' + n, t);
  const sleep = (ms) => page.waitForTimeout(ms);
  const o = async (p) => { await page.evaluate((p) => window.marxy.handle.open(p), p); await sleep(1200); };
  const line = () => page.evaluate(() => { const s = document.querySelector('.cm-scroller'); const r = s.getBoundingClientRect(); const y = r.top + s.clientHeight * 0.4; const l = [...document.querySelectorAll('.cm-line')].find((e) => { const b = e.getBoundingClientRect(); return b.top <= y && b.bottom > y; }); return [Math.round(s.scrollTop), l?.textContent.slice(0, 20)]; });
  for (const n of Object.keys(files)) {
    await o('/demo/' + n);
    await page.evaluate(() => { const s = document.querySelector('.cm-scroller'); s.scrollTop = (s.scrollHeight - s.clientHeight) * 0.4; }); await sleep(1000);
    const a = await line();
    await o('/demo/z.md'); await o('/demo/' + n);
    const b = await line();
    await sleep(1500);
    const c = await line();
    console.log(n, JSON.stringify(a), JSON.stringify(b), JSON.stringify(c));
  }
};
