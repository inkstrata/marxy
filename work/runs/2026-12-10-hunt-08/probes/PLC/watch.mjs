const doc = (tag, n, extra = '') => `# ${tag}\n\n${extra}` + Array.from({ length: n }, (_, p) => `${tag}-P${String(p).padStart(3, '0')} paragraph of text that is long enough to wrap onto a line or two in the reading column of the page.`).join('\n\n') + '\n';
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/A.md', doc('A', 300));
  const sleep = (ms) => page.waitForTimeout(ms);
  const panes = () => page.evaluate(() => [...document.querySelectorAll('section.marxy-pane')].map((s) => {
    const sc = [s, ...s.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 50 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY)).sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
    const top = sc ? sc.getBoundingClientRect().top : 0; const y = top + (sc?.clientHeight ?? innerHeight) * 0.4;
    const el = [...s.querySelectorAll('p')].find((e) => { const r = e.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
    return { st: Math.round(sc?.scrollTop ?? -1), p: el?.textContent.slice(0, 8) ?? null };
  }));
  const scrollPane = (i, v) => page.evaluate(([i, v]) => { const s = document.querySelectorAll('section.marxy-pane')[i]; const sc = [s, ...s.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 50 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY)).sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; sc.scrollTop = v; }, [i, v]);
  await page.evaluate(() => window.marxy.handle.open('/demo/A.md')); await sleep(1200);
  await page.evaluate(() => window.marxy.handle.open('/demo/A.md', { target: 'other' })); await sleep(2000);
  await scrollPane(0, 9000); await sleep(600);
  await scrollPane(1, 3000); await sleep(900);
  console.log('before', JSON.stringify(await panes()));
  await plantText(page, '/demo/A.md', doc('A', 300, 'Inserted by another program.\n\nTwo.\n\n'));
  await sleep(4000);
  console.log('after disk change', JSON.stringify(await panes()));
};
