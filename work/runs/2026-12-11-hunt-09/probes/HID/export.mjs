export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const md = '# Top\n\nSee [below](#café-notes) and [end](#end).\n\n## Café notes\n\nx\n\n## End\n\ny[^a]\n\n[^a]: note\n';
  await plantText(page, '/demo/exp.md', md);
  await open(page, '/demo/exp.md');
  await page.waitForTimeout(800);
  const t = (p) => Promise.race([p, new Promise((r) => setTimeout(() => r('TIMEOUT'), 10000))]);
  const out = await t(page.evaluate(async () => {
    const m = await import('/src/export/page.ts');
    const article = document.getElementById('doc');
    return { page: [...article.querySelectorAll('[id]')].map((e) => e.id), html: m.partHtml(article, { range: null, folds: 'open', notes: null, lineOf: () => 1 }) };
  }));
  console.log(JSON.stringify(out, null, 1));
};
