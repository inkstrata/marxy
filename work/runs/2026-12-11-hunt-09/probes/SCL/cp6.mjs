const csv = (n) => 'id,name,note\n' + Array.from({ length: n }, (_, r) => `${r},name${r},note ${r} zeta`).join('\n') + '\n';
const log = (n) => Array.from({ length: n }, (_, r) => `2026-01-01 10:00:${String(r % 60).padStart(2, '0')} INFO line ${r} zeta`).join('\n') + '\n';
const txt = (n) => Array.from({ length: n }, (_, r) => `plain line ${r} zeta`).join('\n') + '\n';
const jsonl = (n) => Array.from({ length: n }, (_, r) => JSON.stringify({ id: r, t: 'zeta' })).join('\n') + '\n';
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const cases = { 'big.csv': [csv(5000), 5001], 'big.log': [log(5000), 5000], 'big.txt': [txt(5000), 5000], 'big.jsonl': [jsonl(5000), 5000], 'big.tsv': [csv(5000).replace(/,/g, '\t'), 5001] };
  for (const [name, [text, lines]] of Object.entries(cases)) {
    await plantText(page, '/demo/' + name, text); await open(page, '/demo/' + name); await page.waitForTimeout(3000);
    const n0 = await page.evaluate(() => window.marxy.handle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length);
    await page.mouse.click(720, 450);
    await page.keyboard.press('Control+KeyA'); await page.keyboard.press('Control+KeyC'); await page.waitForTimeout(2500);
    const r = await page.evaluate((n0) => { const w = window.marxy.handle.shell.calls.filter((c) => c.method === 'clipboardWriteItem'); if (w.length <= n0) return { w: 0 }; const t = new TextDecoder().decode(w[w.length - 1].args[0].find((r) => /plain/.test(r.type)).bytes); return { len: t.length, zetas: t.split('zeta').length - 1, head: t.slice(0, 60), tail: t.slice(-50) }; }, n0);
    console.log(name, 'expected zeta', lines - (name.endsWith('sv') || name.endsWith('csv') ? 1 : 0), JSON.stringify(r));
    // find count
    await page.keyboard.press('Control+f'); await page.keyboard.press('Control+a'); await page.keyboard.type('zeta'); await page.waitForTimeout(4000);
    console.log('   find', await page.textContent('.marxy-find-count'));
    await page.keyboard.press('Escape');
  }
};
