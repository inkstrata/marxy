const md = '# B\n\n' + Array.from({ length: 200 }, (_, p) => `B-P${p} text paragraph.`).join('\n\n') + '\n';
const mk = (n) => Array.from({ length: n }, (_, i) => `plain text line ${i} here`).join('\n') + '\n';
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/b.txt', mk(300)); await plantText(page, '/demo/e.md', md);
  const sleep = (ms) => page.waitForTimeout(ms);
  const o = async (p) => { await page.evaluate((p) => window.marxy.handle.open(p), p); await sleep(1500); };
  await o('/demo/b.txt');
  await page.evaluate(() => scrollTo(0, 3000)); await sleep(900);
  console.log('scrolled', await page.evaluate(() => scrollY));
  await o('/demo/e.md');
  await page.keyboard.press('Control+['); await sleep(1500);
  console.log('Back', await page.evaluate(() => scrollY));
  await o('/demo/e.md'); await o('/demo/b.txt');
  console.log('open', await page.evaluate(() => scrollY));
  // outline/ in-file jump keeps? split beside
  await o('/demo/b.txt');
  await page.evaluate(() => window.marxy.handle.open('/demo/b.txt', { target: 'other' })); await sleep(1500);
  console.log('beside', await page.evaluate(() => [...document.querySelectorAll('section.marxy-pane')].map(s => [s.scrollTop, scrollY])));
  console.log(JSON.stringify(await page.evaluate(() => { const art = document.querySelector('article'); return {outer: art.outerHTML.slice(0, 300)}; })));
};
