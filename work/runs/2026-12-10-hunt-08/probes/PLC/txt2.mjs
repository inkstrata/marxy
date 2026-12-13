const md = '# B\n\n' + Array.from({ length: 200 }, (_, p) => `B-P${p} text paragraph.`).join('\n\n') + '\n';
const mk = (n) => Array.from({ length: n }, (_, i) => `plain text line ${i} here`).join('\n') + '\n';
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/b.txt', mk(300)); await plantText(page, '/demo/e.md', md);
  const sleep = (ms) => page.waitForTimeout(ms);
  const o = async (p) => { await page.evaluate((p) => window.marxy.handle.open(p), p); await sleep(1500); };
  await o('/demo/b.txt');
  await page.evaluate(() => scrollTo(0, 3000)); await sleep(900);
  console.log(JSON.stringify(await page.evaluate(() => { const v = window.marxy.handle.panes().focused.view; return { pos: v.position?.(), blocks: v.blockPosition?.('/demo/b.txt', 'rendered'), n: document.querySelector('article')?.children.length, kids: [...document.querySelector('article').children].slice(0,3).map(c=>c.tagName+':'+c.dataset.marxyS+'-'+c.dataset.marxyE) }; })));
  await o('/demo/e.md');
  await o('/demo/b.txt');
  console.log(await page.evaluate(() => scrollY));
};
