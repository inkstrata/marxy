const doc = (tag, n) => `# ${tag}\n\n` + Array.from({ length: n }, (_, p) => `${tag}-P${String(p).padStart(3, '0')} paragraph of text that is long enough to wrap onto a line or two in the reading column of the page.`).join('\n\n') + '\n';
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/A.md', doc('A', 300));
  await plantText(page, '/demo/B.md', doc('B', 300));
  const sleep = (ms) => page.waitForTimeout(ms);
  const T = (label, pr) => Promise.race([pr, new Promise((r) => setTimeout(() => r('TIMEOUT'), 10000))]).then((r) => { console.log(label, JSON.stringify(r)); return r; });
  const panes = () => page.evaluate(() => [...document.querySelectorAll('section.marxy-pane')].map((s) => {
    const sc = [s, ...s.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 50 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY)) ;
    const top = sc ? sc.getBoundingClientRect().top : 0; const h = sc ? sc.clientHeight : innerHeight; const y = top + h * 0.4;
    const el = [...s.querySelectorAll('p')].find((e) => { const r = e.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
    return { st: sc?.scrollTop ?? null, p: el?.textContent.slice(0, 8) ?? null };
  }));
  await page.evaluate(() => window.marxy.handle.open('/demo/A.md')); await sleep(1200);
  await page.evaluate(() => scrollTo(0, 9000)); await sleep(800);
  await T('before beside', panes());
  await page.evaluate(() => window.marxy.handle.open('/demo/A.md', { target: 'other' })); await sleep(2000);
  await T('after A beside A', panes());
  await page.evaluate(() => window.marxy.handle.open('/demo/B.md', { target: 'other' })); await sleep(1500);
  await T('B in other', panes());
  // scroll other pane to far, then Back in other pane
  await page.keyboard.press('Control+['); await sleep(1500);
  await T('Back in focused', panes());
  await page.reload?.call; 
};
