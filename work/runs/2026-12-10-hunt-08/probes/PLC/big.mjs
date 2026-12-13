const big = (tag, n) => `# ${tag}\n\n` + Array.from({ length: n }, (_, p) => (p % 400 === 0 ? `## Section ${p}\n\n` : '') + `${tag}-P${String(p).padStart(5, '0')} paragraph of text that is long enough to wrap onto a line or two in the reading column of the page, with more words.`).join('\n\n') + '\n';
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/big.md', big('Big', 12000));
  await plantText(page, '/demo/z.md', '# Z\n\nz\n');
  const sleep = (ms) => page.waitForTimeout(ms);
  const at = () => page.evaluate(() => { const y = innerHeight * 0.4; const el = [...document.querySelectorAll('p')].find((e) => { const r = e.getBoundingClientRect(); return r.top <= y && r.bottom > y; }); return [Math.round(scrollY), Math.round(document.scrollingElement.scrollHeight), el?.textContent.slice(0, 12)]; });
  const o = async (p, opt, ms = 4000) => { await page.evaluate(([p, opt]) => window.marxy.handle.open(p, opt), [p, opt]); await sleep(ms); };
  await o('/demo/big.md');
  console.log('opened', JSON.stringify(await at()));
  await page.evaluate(() => scrollTo(0, document.scrollingElement.scrollHeight * 0.7)); await sleep(2500);
  const a = await at(); console.log('scrolled', JSON.stringify(a));
  await o('/demo/z.md', undefined, 1500);
  await page.keyboard.press('Control+['); await sleep(1000);
  for (const ms of [500, 1500, 3000, 5000]) { await sleep(ms === 500 ? 500 : ms - 0); console.log('Back +', ms, JSON.stringify(await at())); }
  await o('/demo/z.md', undefined, 1500);
  await o('/demo/big.md', undefined, 500);
  for (let i = 0; i < 4; i++) { console.log('open +', i, JSON.stringify(await at())); await sleep(1500); }
};
