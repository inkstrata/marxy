const txt = (p) => p.evaluate(() => { const x = document.body.innerText; return x.replace(/\s+/g, ' ').slice(0, 600); });
const art = (p) => p.evaluate(() => { const a = document.querySelector('#doc .marxy-article, #doc article, .marxy-article'); return a ? { h: Math.round(a.getBoundingClientRect().height), t: a.textContent.trim().slice(0, 80), empty: document.querySelector('[data-marxy-empty]') !== null } : null; });
export default async ({ boot, plantBytes, plantText, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const plant = async (name, bytes) => { const path = '/demo/v-' + name; await plantBytes(page, path, Buffer.from(bytes)); await open(page, path, 800); return path; };
  console.log('== EMP-01 cards');
  for (const [n, b] of [['a.pem', []], ['b.pem', [10]], ['c.svg', [0xEF, 0xBB, 0xBF]]]) {
    await plant(n, b);
    const t = await txt(page); console.log(n, JSON.stringify(b), '=>', /not text/.test(t) ? 'says "not text"' : 'no "not text"', '|', t.slice(0, 260));
  }
  console.log('== EMP-02 metadata');
  for (const [n, b] of [['one.csv', [10]], ['zero.json', []], ['zero.xml', []]]) {
    await plant(n, b); await page.keyboard.press('Alt+2'); await page.waitForTimeout(500);
    const t = await page.evaluate(() => { const x = document.body.innerText.replace(/\s+/g, ' '); const i = x.indexOf('Metadata'); return x.slice(i, i + 700); });
    console.log(n, '=>', /1 bytes/.test(t) ? '"1 bytes" present' : '', /does not read as/i.test(t) ? '"does not read as" present' : '', /cannot draw as a tree/i.test(t) ? 'tree-blame present' : '', '|', t.slice(0, 300));
  }
  console.log('== EMP-04/05 whitespace-only pages');
  for (const ext of ['csv', 'tsv', 'md', 'log', 'ts', 'html', 'eml', 'json', 'xml', 'ipynb']) {
    await plant('ws.' + ext, [10]); await page.keyboard.press('Alt+1').catch(() => {}); await page.waitForTimeout(400);
    console.log(ext, JSON.stringify(await art(page)), '|', (await txt(page)).slice(0, 200));
  }
  await plant('zero.md', []);
  console.log('zero md', JSON.stringify(await art(page)));
  console.log('== EMP-03 copy as on empty file');
  await plant('empty-copy.md', []);
  await page.evaluate(() => { window.__w = []; const o = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = async (s) => { window.__w.push(s); return o(s).catch(() => {}); }; });
  await page.keyboard.press('Control+Shift+P'); await page.waitForTimeout(400);
  await page.keyboard.type('Copy as Markdown'); await page.waitForTimeout(400); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  console.log('clipboard writes', JSON.stringify(await page.evaluate(() => window.__w)), 'notices', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent))));
  await page.keyboard.press('Control+Shift+P'); await page.waitForTimeout(400);
  await page.keyboard.type('Copy as quote'); await page.waitForTimeout(400); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  console.log('clipboard writes', JSON.stringify(await page.evaluate(() => window.__w)), 'notices', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent))));
};
