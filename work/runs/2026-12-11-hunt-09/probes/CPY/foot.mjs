export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const md = '# T\n\nClaim[^1] and more[^2].\n\n## Next\n\nTail para.\n\n[^1]: First note.\n[^2]: Second note.\n';
  await plantText(page, '/demo/n.md', md);
  await open(page, '/demo/n.md');
  await page.waitForSelector('.marxy-article h1');
  const r = await Promise.race([page.evaluate(async () => {
    const { partHtml, partText, topBlocks } = await import('/src/export/page.ts');
    const art = document.querySelector('.marxy-article');
    return { tops: topBlocks(art).map((e) => e.localName + ':' + e.dataset.marxyS + '-' + e.dataset.marxyE), html: partHtml(art, { range: null, folds: 'open', notes: null, lineOf: () => 0 }), text: partText(art, null), articleKids: [...art.children].map((e) => e.localName + '.' + e.className) };
  }), new Promise((x) => setTimeout(() => x('TIMEOUT'), 10000))]);
  console.log(JSON.stringify(r, null, 1));
};
