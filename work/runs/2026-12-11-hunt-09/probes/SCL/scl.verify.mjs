const csv = (n) => 'id,name,note\n' + Array.from({ length: n }, (_, r) => `${r},name${r},note ${r} zeta`).join('\n') + '\n';
const wide = (rag) => { const h = Array.from({ length: 14 }, (_, i) => 'col' + i).join(','); const b = Array.from({ length: 40 }, (_, r) => Array.from({ length: r === rag ? 30 : 14 }, (_, c) => `v${r}x${c}`).join(',')); return h + '\n' + b.join('\n') + '\n'; };
const clip = (page, n0) => page.evaluate((n0) => { const w = window.marxy.handle.shell.calls.filter((c) => c.method === 'clipboardWriteItem'); if (w.length <= n0) return null; return new TextDecoder().decode(w[w.length - 1].args[0].find((r) => /plain/.test(r.type)).bytes); }, n0);
const n0of = (page) => page.evaluate(() => window.marxy.handle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  // SCL-01: selection text after Mod+A on each viewer (what a native copy takes)
  for (const f of ['documents/harbour-survey-2026.docx', 'mail/low-water-notice.eml', 'plans/pg16-upgrade-plan.md']) {
    await open(page, '/demo/' + f); await page.waitForTimeout(2000);
    await page.mouse.click(760, 420); await page.keyboard.press('Control+a');
    const s = await page.evaluate(() => window.getSelection().toString());
    console.log('S1', f, s.length, 'chrome', /Filter files and folders/.test(s), JSON.stringify(s.slice(0, 50)));
  }
  // SCL-02: find on xlsx, html with a different word
  for (const [f, w] of [['sheets/tide-log-2026.xlsx', 'October'], ['site/harbour-notice.html', 'notice'], ['documents/harbour-survey-2026.docx', 'harbour']]) {
    await open(page, '/demo/' + f); await page.waitForTimeout(2000);
    const vis = await page.evaluate((w) => (document.querySelector('section.marxy-pane')?.innerText ?? '').toLowerCase().includes(w.toLowerCase()) || [...document.querySelectorAll('iframe')].some((i) => (i.contentDocument?.body?.innerText ?? '').toLowerCase().includes(w.toLowerCase())), w);
    await page.keyboard.press('Control+f'); await page.keyboard.type(w); await page.waitForTimeout(1200);
    console.log('S2', f, w, 'onPage', vis, await page.textContent('.marxy-find-count').catch(() => 'nofield'));
    await page.keyboard.press('Escape');
  }
  // SCL-03
  for (const rag of [-1, 2, 20, 35]) {
    await plantText(page, '/demo/w' + rag + '.csv', wide(rag)); await open(page, '/demo/w' + rag + '.csv'); await page.waitForTimeout(2000);
    const r = await page.evaluate(() => { const b = document.querySelector('.marxy-reading-scroll'); const note = b?.parentElement.querySelector(':scope > .marxy-reading-foot'); return { words: note?.getAttribute('data-marxy-more-cols'), sw: b?.scrollWidth, cw: b?.clientWidth, max: Math.max(...[...b.querySelectorAll('tr')].map((r) => r.cells.length)) }; });
    console.log('S3 ragged row', rag, JSON.stringify(r));
  }
  // SCL-04/05/06
  const cases = { 'a.csv': csv(5000), 'b.csv': 'a,b\n1,2\n3,4\n', 'c.txt': 'line one\nline two\nline three\n', 'plans/pg16-upgrade-plan.md': null };
  for (const [n, t] of Object.entries(cases)) {
    const p = t === null ? '/demo/' + n : '/demo/' + n;
    if (t !== null) await plantText(page, p, t);
    await open(page, p); await page.waitForTimeout(2500);
    const n0 = await n0of(page);
    await page.mouse.click(720, 450); await page.keyboard.press('Control+KeyA'); await page.keyboard.press('Control+KeyC'); await page.waitForTimeout(2000);
    const c = await clip(page, n0);
    console.log('S456', n, c === null ? 'no marxy write' : JSON.stringify({ len: c.length, zeta: c.split('zeta').length - 1, head: c.slice(0, 70), tail: c.slice(-40) }));
  }
};
