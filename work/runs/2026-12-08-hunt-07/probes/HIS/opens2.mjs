export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/a.md', '# A\n\nbody\n');
  const st = () => page.evaluate(() => JSON.stringify({ h1: document.querySelector('article h1')?.textContent, text: document.querySelector('article')?.innerText.slice(0, 60), tabs: [...document.querySelectorAll('[role=tab]')].map((t) => t.textContent.trim().slice(0, 8)), sel: [...document.querySelectorAll('[role=tab]')].filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent.trim().slice(0, 8)), alerts: [...document.querySelectorAll('[role=alert],[role=status],.marxy-toast')].map((n) => n.textContent.slice(0, 80)) }));
  await open(page, '/demo/a.md'); await page.waitForTimeout(800);
  console.log('a', await st());
  await page.evaluate(() => window.marxy.handle.open('/demo/missing.md').catch(e => console.log('rejected', String(e)))); await page.waitForTimeout(1500);
  console.log('after single missing open', await st());
  await page.evaluate(() => { const p = window.marxy.handle.panes(); void p.openIn('focused', '/demo/nope.md'); }); await page.waitForTimeout(1500);
  console.log('after openIn missing', await st());
  await page.evaluate(() => { const p = window.marxy.handle.panes(); void p.openIn('focused', '/demo/a.md'); void p.openIn('focused', '/demo/nope2.md'); void p.openIn('focused', '/demo/a.md');}); await page.waitForTimeout(1500);
  console.log('a,nope2,a burst', await st());
};
