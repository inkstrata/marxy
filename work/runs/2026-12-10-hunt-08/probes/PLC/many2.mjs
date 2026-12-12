const N = 1500;
const rep = (f) => Array.from({ length: N }, (_, i) => f(i));
const files = {
  'a.html': '<html><body>' + rep((i) => `<p>HTML paragraph ${i} with text that is long enough to wrap in the column.</p>`).join('\n') + '</body></html>',
  'a.srt': rep((i) => `${i + 1}\n00:00:${String(i % 60).padStart(2, '0')},000 --> 00:00:${String(i % 60).padStart(2, '0')},500\nSubtitle ${i}\n`).join('\n'),
  'a.rst': rep((i) => `Title ${i}\n========\n\nBody ${i} text.\n`).join('\n'),
  'a.env': rep((i) => `KEY${i}=value${i}`).join('\n') + '\n',
  'a.eml': 'From: a@b.c\nTo: d@e.f\nSubject: s\n\n' + rep((i) => `Body line ${i} of the mail`).join('\n\n') + '\n',
};
const big = () => { const c = [document.scrollingElement, ...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 200 && (e === document.scrollingElement || ['auto', 'scroll'].includes(getComputedStyle(e).overflowY)) && e.clientHeight > 150); c.sort((a, b) => b.scrollHeight - a.scrollHeight); return c[0]; };
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/z.md', '# Z\n\nz\n');
  for (const [n, t] of Object.entries(files)) await plantText(page, '/demo/' + n, t);
  const sleep = (ms) => page.waitForTimeout(ms);
  const o = async (p) => { await page.evaluate((p) => window.marxy.handle.open(p), p); await sleep(1000); };
  const B = `(${big.toString()})()`;
  for (const n of Object.keys(files)) {
    await o('/demo/' + n);
    const info = await page.evaluate(`(() => { const e = ${B}; if (!e) return null; e.scrollTop = (e.scrollHeight - e.clientHeight) * 0.4; return [e.tagName + '.' + e.className, Math.round(e.scrollTop), Math.round(e.scrollHeight)]; })()`);
    await sleep(900);
    await o('/demo/z.md'); await o('/demo/' + n);
    const b = await page.evaluate(`(() => { const e = ${B}; return e ? Math.round(e.scrollTop) : null; })()`);
    const mode = await page.evaluate(() => document.body.dataset.marxyMode);
    console.log(n, mode, JSON.stringify(info), 'back', b);
  }
};
