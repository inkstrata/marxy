export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const long = (tag, n) => Array.from({ length: n }, (_, i) => `line ${tag} ${i + 1} some text to fill the row`).join('\n') + '\n';
  for (const n of ['a', 'b', 'c']) await plantText(page, `/demo/${n}.txt`, long(n, 3000));
  await plantText(page, '/demo/m.md', '# M\n\n' + Array.from({length:300},(_,i)=>`Paragraph ${i} with some words to fill.\n`).join('\n'));
  await plantText(page, '/demo/link.md', '# L\n\n[to a](a.txt)\n\n[to m](m.md)\n');
  const st = () => page.evaluate(() => JSON.stringify({ y: Math.round(scrollY), p: window.marxy.handle.panes().focused.path().split('/').pop() }));
  const w = (t=900) => page.waitForTimeout(t);
  const T = (label, p) => Promise.race([p, new Promise(r => setTimeout(() => r('TIMEOUT'), 10000))]).then(r => console.log(label, r));
  await open(page, '/demo/a.txt'); await w();
  await page.evaluate(() => window.scrollTo(0, 2500)); await w();
  await open(page, '/demo/b.txt'); await w();
  await page.evaluate(() => window.scrollTo(0, 1500)); await w();
  // route: handle.open without landing back to a
  await page.evaluate(() => window.marxy.handle.open('/demo/a.txt')); await w();
  await T('open a (expect 2500)', st());
  await page.evaluate(() => window.marxy.handle.open('/demo/b.txt')); await w();
  await T('open b (expect 1500)', st());
  // tab click
  const clickTab = async (name) => { await page.evaluate((n) => { const t = [...document.querySelectorAll('[role=tab]')].find(x => x.textContent.includes(n)); t && t.click(); }, name); await w(); };
  await clickTab('a.txt'); await T('tab a (2500)', st());
  await clickTab('b.txt'); await T('tab b (1500)', st());
  // reload via reread
  await page.evaluate(() => window.marxy.handle.open('/demo/b.txt', { reread: true })); await w();
  await T('reread b (1500)', st());
  // beside
  await page.evaluate(() => window.marxy.handle.open('/demo/a.txt', { target: 'other' })); await w();
  await T('beside a (2500 in other?)', page.evaluate(() => { const p = window.marxy.handle.panes(); return JSON.stringify(p.panes.map(x => [x.path().split('/').pop(), x.scroller ? 1 : 0])); }));
  const ys = () => page.evaluate(() => [...document.querySelectorAll('*')].filter(e => e.scrollTop > 0 && e.scrollHeight > e.clientHeight).map(e => e.className.toString().slice(0,30)+':'+Math.round(e.scrollTop)).join(' | '));
  await T('scrollers', ys());
};
