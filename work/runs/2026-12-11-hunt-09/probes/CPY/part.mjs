export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const md = '# T\n\nIntro para.\n\n| a | b |\n| - | - |\n| 1 | 2 |\n| 3 | 4 |\n\n3. three\n4. four\n5. five\n\nLast para with *em* and more.\n\n[^1]: A footnote.\n';
  await plantText(page, '/demo/p.md', md);
  await open(page, '/demo/p.md');
  await page.waitForSelector('.marxy-article table');
  const out = await Promise.race([page.evaluate(async (md) => {
    const { partHtml, partText, topBlocks } = await import('/src/export/page.ts');
    const art = document.querySelector('.marxy-article');
    const lineOf = () => 0;
    const bytes = new TextEncoder().encode(md);
    const at = (needle) => new TextEncoder().encode(md.slice(0, md.indexOf(needle))).length;
    const res = {};
    res.tops = topBlocks(art).map((e) => e.localName + ':' + e.dataset.marxyS + '-' + e.dataset.marxyE);
    res.all = [...art.querySelectorAll('[data-marxy-s]')].map((e) => e.localName + ':' + e.dataset.marxyS + '-' + e.dataset.marxyE).join(' ');
    const rng = (a, b) => ({ start: at(a), end: b === null ? bytes.length : at(b) });
    const tests = {
      row2: rng('| 3 | 4 |', '\n3. three'),
      rows: rng('| 1 | 2 |', '\n3. three'),
      li4: rng('4. four', '5. five'),
      lastFirst: rng('Intro para.', 'Last para'),
      midPara: { start: at('Last para') + 5, end: at('Last para') + 15 },
    };
    for (const [k, range] of Object.entries(tests)) {
      res[k] = { range, html: partHtml(art, { range, folds: 'open', notes: null, lineOf }), text: partText(art, range) };
    }
    res.whole = { html: partHtml(art, { range: null, folds: 'open', notes: null, lineOf }).length, text: partText(art, null) };
    return res;
  }, md), new Promise((r) => setTimeout(() => r('TIMEOUT'), 10000))]);
  console.log(JSON.stringify(out, null, 1));
};
