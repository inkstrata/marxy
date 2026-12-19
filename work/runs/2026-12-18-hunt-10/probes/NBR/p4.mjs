export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/m.md', '# H $x^2$ h\n\n| a |\n|---|\n| $y_1$ |\n\nPara $a_b$ end.\n');
  await open(page, '/demo/m.md');
  for (const s of ['h1','td:last-child','p:not(.marxy-reading-head p)']) console.log(s, await page.evaluate((s) => [...document.querySelectorAll('.marxy-article '+s)].map(e=>e.innerHTML).join('\n---\n'), s));
};
