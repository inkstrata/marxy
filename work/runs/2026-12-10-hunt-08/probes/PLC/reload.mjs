const doc = (tag, n, extra='') => `# ${tag}\n\n${extra}` + Array.from({ length: n }, (_, p) => `${tag}-P${String(p).padStart(3, '0')} paragraph of text that is long enough to wrap onto a line or two in the reading column of the page.`).join('\n\n') + '\n';
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/A.md', doc('A', 300));
  await plantText(page, '/demo/B.md', doc('B', 300));
  const sleep = (ms) => page.waitForTimeout(ms);
  const at = () => page.evaluate(() => {
    const y = innerHeight * 0.4;
    const el = [...document.querySelectorAll('p')].find((e) => { const r = e.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
    const cl = [...document.querySelectorAll('#marxy-source .cm-line')].find((e) => { const r = e.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
    return { y: Math.round(scrollY), mode: document.body.dataset.marxyMode, p: el?.textContent.slice(0, 8) ?? null, src: cl?.textContent.slice(0, 8) ?? null };
  });
  const T = async (label, pr) => { const r = await Promise.race([pr, new Promise((r) => setTimeout(() => r('TIMEOUT'), 10000))]); console.log(label, JSON.stringify(r)); };
  await page.evaluate(() => window.marxy.handle.open('/demo/A.md')); await sleep(1200);
  await page.evaluate(() => scrollTo(0, 9000)); await sleep(800);
  await T('A', at());
  // reread unchanged
  await page.evaluate(() => window.marxy.handle.open('/demo/A.md', { reread: true })); await sleep(1500);
  await T('A reread same', at());
  // reread with content added at top (a few lines)
  await plantText(page, '/demo/A.md', doc('A', 300, 'Added at top by another program.\n\nAnd more.\n\n'));
  await page.evaluate(() => window.marxy.handle.open('/demo/A.md', { reread: true })); await sleep(1500);
  await T('A reread after top insert', at());
  // Source mode round trip
  await page.keyboard.press('Control+e'); await sleep(1500);
  await T('A source', at());
  await page.evaluate(() => scrollTo(0, 6000)); await sleep(800);
  await T('A source scrolled', at());
  await page.evaluate(() => window.marxy.handle.open('/demo/B.md')); await sleep(1500);
  await T('B', at());
  await page.keyboard.press('Control+['); await sleep(1800);
  await T('A back (was source)', at());
  // truncate file shorter then reread
  await plantText(page, '/demo/A.md', doc('A', 20));
  await page.evaluate(() => window.marxy.handle.open('/demo/A.md', { reread: true })); await sleep(1500);
  await T('A reread truncated', at());
};
