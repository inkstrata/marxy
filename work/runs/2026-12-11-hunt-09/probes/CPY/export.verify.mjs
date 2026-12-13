export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const race = (p, n) => Promise.race([p, new Promise((r) => setTimeout(() => r('TIMEOUT ' + n), 10000))]);
  const md = '# Doc\n\nLead.\n\n| x | y |\n| - | - |\n| p | q |\n| r | s |\n\n7. seven\n8. eight\n9. nine\n\nBody cites[^a] twice[^a] and[^b].\n\n## Secret\n\nHidden one.\n\nHidden two.\n\n## After\n\nTail.\n\n[^a]: Note A.\n[^b]: Note B.\n';
  await plantText(page, '/demo/v.md', md);
  await open(page, '/demo/v.md');
  await page.waitForSelector('.marxy-article table');
  const res = await race(page.evaluate(async (md) => {
    const { partHtml, partText } = await import('/src/export/page.ts');
    const { htmlFromRange } = await import('/src/selection/copy-html.ts');
    const { textFromRange } = await import('/src/selection/copy-text.ts');
    const art = document.querySelector('.marxy-article');
    const enc = new TextEncoder();
    const at = (n) => enc.encode(md.slice(0, md.indexOf(n))).length;
    const o = (range) => ({ range, folds: 'open', notes: null, lineOf: () => 0 });
    const out = {};
    const row = partHtml(art, o({ start: at('| r | s |'), end: at('\n7. seven') }));
    const li = partHtml(art, o({ start: at('8. eight'), end: at('9. nine') }));
    out.rowHtml = row; out.liHtml = li;
    // what a browser makes of each, as a page body
    const parse = (h) => new DOMParser().parseFromString('<body>' + h + '</body>', 'text/html').body.innerHTML;
    out.rowParsed = parse(row); out.liParsed = parse(li);
    out.liOl = li.includes('<ol');
    const whole = partHtml(art, o(null));
    out.wholeTail = whole.slice(whole.indexOf('After'));
    out.wholeHasOlFootnotes = /<ol[^>]*>\s*<li><p>Note/.test(whole);
    out.ids = (whole.match(/ id="/g) || []).length;
    out.hrefs = [...whole.matchAll(/href="(#[^"]+)"/g)].map((m) => m[1]);
    out.textTail = partText(art, null).slice(-60);
    out.refTextLine = partText(art, null).split('\n').find((l) => l.startsWith('Body'));
    out.tableText = JSON.stringify(partText(art, { start: at('| x'), end: at('\n7. seven') }));
    return out;
  }, md), 'eval');
  console.log(JSON.stringify(res, null, 1));
  // fold
  await page.click('.marxy-article h2:nth-of-type(1)', { position: { x: 3, y: 3 } });
  await page.keyboard.press('z');
  await page.waitForTimeout(500);
  const f = await race(page.evaluate(async () => {
    const { textFromRange } = await import('/src/selection/copy-text.ts');
    const { htmlFromRange } = await import('/src/selection/copy-html.ts');
    const { partText, partHtml } = await import('/src/export/page.ts');
    const art = document.querySelector('.marxy-article');
    const ps = [...art.querySelectorAll('p')];
    const a = ps.find((p) => p.textContent.startsWith('Lead')), z = ps.find((p) => p.textContent.startsWith('Tail'));
    const r = document.createRange(); r.setStartBefore(a); r.setEndAfter(z);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    const hiddenVisible = ps.filter((p) => p.textContent.startsWith('Hidden')).map((p) => getComputedStyle(p).display);
    return { hiddenVisible, native: sel.toString(), copyText: textFromRange(r), copyHtmlHasHidden: htmlFromRange(r).includes('Hidden one'),
      exportShown: partHtml(art, { range: null, folds: 'shown', notes: null, lineOf: () => 0 }).includes('Hidden one'),
      exportTextShown: partText(art, null).includes('Hidden one') };
  }), 'fold');
  console.log(JSON.stringify(f, null, 1));
};
