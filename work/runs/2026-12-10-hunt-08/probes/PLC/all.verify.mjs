const md = '# B\n\n' + Array.from({ length: 200 }, (_, p) => `B-P${p} text paragraph.`).join('\n\n') + '\n';
const txt = Array.from({ length: 400 }, (_, i) => `verse line ${i} of the poem`).join('\n') + '\n';
const prose = Array.from({ length: 300 }, (_, i) => `prose paragraph ${i} of the text`).join('\n\n') + '\n';
const html = '<html><body>' + Array.from({ length: 1500 }, (_, i) => `<p>html paragraph ${i}</p>`).join('') + '</body></html>';
const eml = 'From: a@b.c\nTo: d@e.f\nSubject: long\nContent-Type: text/plain\n\n' + Array.from({ length: 1500 }, (_, i) => `mail line ${i}\n`).join('');
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const sleep = (ms) => page.waitForTimeout(ms);
  const files = { '/demo/v.txt': txt, '/demo/p.txt': prose, '/demo/h.html': html, '/demo/m.eml': eml, '/demo/e.md': md };
  for (const [p, c] of Object.entries(files)) await plantText(page, p, c);
  const o = async (p) => { await page.evaluate((p) => window.marxy.handle.open(p), p); await sleep(1500); };
  const sc = () => page.evaluate(() => { const els = [document.scrollingElement, ...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 50 && (e === document.scrollingElement || ['auto', 'scroll'].includes(getComputedStyle(e).overflowY))).sort((a, b) => b.scrollHeight - a.scrollHeight); return els[0]; });
  const top = () => page.evaluate(() => { const els = [document.scrollingElement, ...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 50 && (e === document.scrollingElement || ['auto', 'scroll'].includes(getComputedStyle(e).overflowY))).sort((a, b) => b.scrollHeight - a.scrollHeight); return Math.round(els[0]?.scrollTop ?? -1); });
  const setTop = (v) => page.evaluate((v) => { const els = [document.scrollingElement, ...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 50 && (e === document.scrollingElement || ['auto', 'scroll'].includes(getComputedStyle(e).overflowY))).sort((a, b) => b.scrollHeight - a.scrollHeight); els[0].scrollTop = v; }, v);
  for (const f of ['/demo/v.txt', '/demo/p.txt', '/demo/h.html', '/demo/m.eml']) {
    for (let run = 0; run < 2; run++) {
      await o(f); await setTop(3000); await sleep(900);
      const s = await top();
      await o('/demo/e.md'); await page.keyboard.press('Control+['); await sleep(1500);
      const back = await top();
      await o('/demo/e.md'); await o(f); const again = await top();
      console.log(f, 'run', run, 'scrolled', s, 'back', back, 'reopen', again);
    }
  }
  // PLC-02: two panes
  const doc = (n) => `# A\n\n` + Array.from({ length: n }, (_, p) => `A-P${String(p).padStart(3, '0')} paragraph of text long enough to wrap onto a line or two in the reading column of the page.`).join('\n\n') + '\n';
  await plantText(page, '/demo/A.md', doc(300));
  await o('/demo/A.md');
  await page.evaluate(() => window.marxy.handle.open('/demo/A.md', { target: 'other' })); await sleep(2000);
  const panes = () => page.evaluate(() => [...document.querySelectorAll('section.marxy-pane')].map((s) => { const sc = [s, ...s.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 50 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY)).sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; return Math.round(sc?.scrollTop ?? -1); }));
  const sp = (i, v) => page.evaluate(([i, v]) => { const s = document.querySelectorAll('section.marxy-pane')[i]; const sc = [s, ...s.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 50 && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY)).sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; sc.scrollTop = v; }, [i, v]);
  await sp(0, 9000); await sleep(600); await sp(1, 3000); await sleep(900);
  console.log('PLC-02 apart', JSON.stringify(await panes()));
  await page.evaluate(async () => { const h = window.marxy.handle; const { panes, focused } = h.panes(); await h.open('/demo/A.md', { reread: true }); for (const p of panes) if (p !== focused) await p.content.open('/demo/A.md', { reread: true }); });
  await sleep(2000);
  console.log('PLC-02 after reopen', JSON.stringify(await panes()));
};
