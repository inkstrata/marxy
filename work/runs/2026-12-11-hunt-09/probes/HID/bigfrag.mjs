export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const filler = ('Words that fill a line of text so the file is big enough to be read as lines. '.repeat(3) + '\n\n').repeat(1000);
  let md = '# Big\n\n';
  for (let i = 0; i < 24; i++) md += filler + (i === 20 ? '## Target\n\nhere\n\n' : '');
  console.log('size', md.length);
  await plantText(page, '/demo/big.md', md);
  await plantText(page, '/demo/link.md', '# Link\n\n[go](big.md#target)\n\n[go2](big.md#big)\n');
  await open(page, '/demo/link.md');
  await page.waitForTimeout(800);
  const t = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r('TIMEOUT'), 10000))]);
  await page.click('#doc a[href="big.md#target"]');
  await page.waitForTimeout(3000);
  console.log(JSON.stringify(await t(page.evaluate(() => {
    const d = document.getElementById('doc');
    const sc = d.closest('[data-marxy-scroller]') ?? document.scrollingElement;
    return { text: d.textContent.slice(0, 40), top: sc.scrollTop, lines: d.querySelectorAll('[data-marxy-line],.marxy-line').length, hasId: !!d.querySelector('#target'), title: document.title };
  }))));
};
