const doc = (tag, n) => `# ${tag}\n\n` + Array.from({ length: n }, (_, p) => `${tag}-P${String(p).padStart(3, '0')} paragraph of text that is long enough to wrap onto a line or two in the reading column of the page.`).join('\n\n') + '\n';
const code = Array.from({ length: 1500 }, (_, i) => `export const value${String(i).padStart(5, '0')} = ${i}; // line ${i}`).join('\n') + '\n';
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/A.md', doc('A', 300));
  await plantText(page, '/demo/B.md', doc('B', 300));
  await plantText(page, '/demo/c.ts', code);
  const sleep = (ms) => page.waitForTimeout(ms);
  const at = () => page.evaluate(() => {
    const y = innerHeight * 0.4;
    const el = [...document.querySelectorAll('p')].find((e) => { const r = e.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
    const cl = [...document.querySelectorAll('#marxy-source .cm-line')].find((e) => { const r = e.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
    return { y: Math.round(scrollY), cm: Math.round(document.querySelector('.cm-scroller')?.scrollTop ?? -1), mode: document.body.dataset.marxyMode, p: el?.textContent.slice(0, 8) ?? null, src: cl?.textContent.slice(0, 20) ?? null };
  });
  const T = async (label, pr) => { const r = await Promise.race([pr, new Promise((r) => setTimeout(() => r('TIMEOUT'), 10000))]); console.log(label, JSON.stringify(r)); };
  const o = async (p, opt) => { await page.evaluate(([p, opt]) => window.marxy.handle.open(p, opt), [p, opt]); await sleep(1500); };
  // markdown in source
  await o('/demo/A.md');
  await page.keyboard.press('Control+e'); await sleep(1500);
  await page.evaluate(() => { const s = document.querySelector('.cm-scroller'); s.scrollTop = 5000; window.scrollTo(0, 5000); }); await sleep(900);
  await T('A src scrolled', at());
  await o('/demo/B.md');
  await page.keyboard.press('Control+['); await sleep(1800);
  await T('A back', at());
  // code file
  await o('/demo/c.ts');
  await T('c.ts open', at());
  await page.evaluate(() => { window.scrollTo(0, 15000); 0; }); await sleep(900);
  await T('c.ts scrolled', at());
  await o('/demo/B.md');
  await o('/demo/c.ts');
  await T('c.ts via open', at());
  await o('/demo/B.md');
  await page.keyboard.press('Control+['); await sleep(1800);
  await T('c.ts via Back', at());
  // reread
  await o('/demo/c.ts', { reread: true });
  await T('c.ts reread', at());
};
