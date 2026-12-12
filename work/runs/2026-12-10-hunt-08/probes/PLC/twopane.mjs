const doc = (tag, n) => `# ${tag}\n\n` + Array.from({ length: n }, (_, p) => `${tag}-P${String(p).padStart(3, '0')} paragraph of text that is long enough to wrap onto a line or two in the reading column of the page.`).join('\n\n') + '\n';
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
  console.log('two panes', JSON.stringify(await panes()));
  await scrollPane(0, 9000); await sleep(600);
  await scrollPane(1, 3000); await sleep(900);
  console.log('scrolled apart', JSON.stringify(await panes()));
  // reopen as Read as does: focused first, then the others
  await page.evaluate(async () => { const h = window.marxy.handle; const { panes, focused } = h.panes(); await h.open('/demo/A.md', { reread: true }); for (const p of panes) if (p !== focused) await p.content.open('/demo/A.md', { reread: true }); });
  await sleep(2000);
  console.log('after reopen', JSON.stringify(await panes()));
  console.log('focused idx', await page.evaluate(() => { const h = window.marxy.handle.panes(); return h.panes.indexOf(h.focused); }));
};
