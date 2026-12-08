export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const T = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('stall')), ms))]);
  await plantText(page, '/demo/wrap.md', '# Title\n\nalpha beta\ngamma delta\n\nepsilon zeta\n\n- item one\n- item two\n');
  await open(page, '/demo/wrap.md');
  await page.waitForTimeout(800);
  async function find(q) {
    await page.keyboard.press('Control+f');
    await page.waitForTimeout(200);
    await page.keyboard.press('Control+a');
    await page.keyboard.type(q);
    await page.waitForTimeout(500);
    const txt = await page.evaluate(() => {
      const f = document.querySelector('[role="search"]');
      return f ? f.innerText.replace(/\s+/g, ' ') : 'no bar';
    });
    const hl = await page.evaluate(() => (CSS.highlights ? [...CSS.highlights.keys()].map(k => k + ':' + CSS.highlights.get(k).size) : 'nohl'));
    console.log(JSON.stringify(q), '=>', txt, JSON.stringify(hl));
    await page.keyboard.press('Escape');
  }
  for (const q of ['beta gamma', 'zeta ', ' epsilon', 'delta epsilon', 'Title alpha', 'one item', 'delta\nepsilon', 'one - item']) await T(find(q)).catch(e => console.log(q, e.message));
};
