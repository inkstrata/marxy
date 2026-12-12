export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const md = '# Top\n\nBefore para.\n\n## Secret\n\nHidden inside the fold.\n\nSecond hidden.\n\n## Next\n\nAfter para.\n';
  await plantText(page, '/demo/f.md', md);
  await open(page, '/demo/f.md');
  await page.waitForSelector('.marxy-article h2');
  const race = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r('TIMEOUT'), 10000))]);
  await race(page.click('.marxy-article h2:nth-of-type(1)', { position: { x: 3, y: 3 } }));
  await page.keyboard.press('z');
  await page.waitForTimeout(500);
  console.log(await race(page.evaluate(async () => {
    const { textFromRange } = await import('/src/selection/copy-text.ts');
    const { htmlFromRange } = await import('/src/selection/copy-html.ts');
    const art = document.querySelector('.marxy-article');
    const out = { folded: [...art.querySelectorAll('.marxy-fold-out')].map((e) => e.localName + ':' + e.textContent.slice(0, 20)) };
    const ps = [...art.querySelectorAll('p')];
    const r = document.createRange();
    r.setStart(ps[0].firstChild, 0);
    r.setEnd(ps.at(-1).firstChild, 5);
    out.text = textFromRange(r);
    out.html = htmlFromRange(r);
    out.display = ps.map((p) => getComputedStyle(p).display);
    out.native = (() => { const s = getSelection(); s.removeAllRanges(); s.addRange(r); return s.toString(); })();
    return out;
  })));
};
