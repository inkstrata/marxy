export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const long = (tag, n) => Array.from({ length: n }, (_, i) => `line ${tag} ${i + 1} some text to fill the row`).join('\n') + '\n';
  const md = (n) => Array.from({ length: n }, (_, i) => `## Section ${i + 1}\n\nParagraph ${i + 1} text text text.\n`).join('\n');
  await plantText(page, '/demo/a.md', md(200));
  await plantText(page, '/demo/b.md', md(200));
  await plantText(page, '/demo/c.txt', long('c', 3000));
  await plantText(page, '/demo/d.py', long('d', 3000).replace(/^/gm, '# '));
  await plantText(page, '/demo/e.log', long('e', 3000));
  const st = () => page.evaluate(() => JSON.stringify({ y: Math.round(scrollY), cm: [...document.querySelectorAll('.cm-scroller')].map((e) => Math.round(e.scrollTop)), mode: document.querySelector('#marxy-source') && !document.querySelector('#marxy-source').hidden ? 'src' : 'rd' }));
  const settle = () => page.waitForTimeout(1000);
  await open(page, '/demo/a.md'); await settle();
  await page.evaluate(() => window.scrollTo(0, 3000));
  await settle(); console.log('a scrolled', await st());
  for (const f of ['/demo/c.txt', '/demo/d.py', '/demo/e.log', '/demo/b.md']) { await open(page, f); await settle(); console.log('first open', f, await st()); }
  await open(page, '/demo/a.md'); await settle(); console.log('reopen a', await st());
  await open(page, '/demo/c.txt'); await settle(); console.log('reopen c', await st());
};
