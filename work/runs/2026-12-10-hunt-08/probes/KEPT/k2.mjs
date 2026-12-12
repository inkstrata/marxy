export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const long = (tag, n) => Array.from({ length: n }, (_, i) => `line ${tag} ${i + 1} some text to fill the row`).join('\n') + '\n';
  for (const n of ['a', 'b', 'c']) await plantText(page, `/demo/${n}.txt`, long(n, 3000));
  await plantText(page, '/demo/link.md', '# L\n\n[to a](a.txt)\n\n[to b](b.txt)\n');
  // first visible line text in the focused pane
  const st = () => page.evaluate(() => { const p = window.marxy.handle.panes(); const out = p.panes.map(x => { const h = x.host || document; const r = (x.host||document.body).getBoundingClientRect(); const el = document.elementFromPoint(r.left + 80, r.top + 120); return (x.path()||'').split('/').pop()+'@'+(el?.textContent||'').slice(0,18); }); return out.join(' || ') + ' focus=' + p.focused.slot; });
  const w = (t=900) => page.waitForTimeout(t);
  const T = async (label) => console.log(label, await Promise.race([st(), new Promise(r => setTimeout(() => r('TIMEOUT'), 10000))]));
  const scrollTo = async (y) => { await page.evaluate((y) => window.scrollTo(0, y), y); await w(); };
  await open(page, '/demo/a.txt'); await w(); await scrollTo(2500); await T('a at 2500');
  await open(page, '/demo/b.txt'); await w(); await scrollTo(1500); await T('b at 1500');
  const clickTab = async (name) => { const h = await page.$$('.marxy-tab'); for (const t of h) { if ((await t.textContent()).includes(name)) { await t.click(); break; } } await w(); };
  await clickTab('a.txt'); await T('tab click a (want line a 2xxx)');
  await clickTab('b.txt'); await T('tab click b (want b 1xxx)');
  // link
  await open(page, '/demo/link.md'); await w();
  await page.evaluate(() => { const a = [...document.querySelectorAll('a')].find(x => x.textContent === 'to a'); a && a.click(); }); await w(); await T('link to a (want a 2xxx)');
  await page.keyboard.press('Alt+ArrowLeft'); await w(); await T('back to link');
  await page.evaluate(() => { const a = [...document.querySelectorAll('a')].find(x => x.textContent === 'to b'); a && a.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,ctrlKey:true})); }); await w(); await T('ctrl-click link b');
  // Read as: reopen
  await open(page, '/demo/b.txt'); await w(); await T('b again');
  await page.keyboard.press('Control+k'); await w(300);
  await page.keyboard.type('Read as'); await w(500);
  await page.screenshot({ path: 'work/runs/2026-12-10-hunt-08/probes/KEPT/k2-line.png' });
  await page.keyboard.press('Escape');
};
