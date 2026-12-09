export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const rows = (eol, n) => Array.from({ length: n }, (_, i) => `row${i + 1}`).join(eol) + eol;
  await plantText(page, '/demo/crlf.txt', rows('\r\n', 12));
  await plantText(page, '/demo/cr.txt', rows('\r', 12));
  await plantText(page, '/demo/wrap.md', 'one\ntwo\nthree\n\n- a\n- b\n- c\n\nlast para line 1\nlast para line 2\n');
  const T = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('stall')), ms))]);
  async function go(file, q, source) {
    await open(page, file); await page.waitForTimeout(700);
    const isSrc = await page.evaluate(() => !!document.querySelector('#marxy-source') && !document.querySelector('#marxy-source').hidden);
    if (source !== isSrc) { await page.keyboard.press('Control+e'); await page.waitForTimeout(700); }
    await page.keyboard.press('Control+k'); await page.waitForTimeout(300);
    await page.keyboard.type(q); await page.waitForTimeout(500);
    const note = await page.evaluate(() => (document.querySelector('#marxy-palette')?.innerText || '').replace(/\s+/g, ' ').slice(0, 140));
    await page.keyboard.press('Enter'); await page.waitForTimeout(700);
    const where = await page.evaluate(() => ({
      active: document.querySelector('.cm-activeLine')?.textContent,
      sel: String(getSelection()).slice(0, 40),
      cur: document.querySelector('[data-marxy-cursor], .marxy-cursor, [data-marxy-current]')?.textContent?.slice(0, 40),
    }));
    console.log(file, q, source ? 'source' : 'read', '|', note, '|', JSON.stringify(where));
  }
  for (const [f, q, s] of [['/demo/crlf.txt', ':5', true], ['/demo/cr.txt', ':5', true], ['/demo/crlf.txt', ':12', true], ['/demo/crlf.txt', ':13', true], ['/demo/crlf.txt', ':3-5', true], ['/demo/wrap.md', ':3', false], ['/demo/wrap.md', ':10', false], ['/demo/wrap.md', ':6', false]]) await T(go(f, q, s)).catch(e => console.log(f, q, e.message));
};
