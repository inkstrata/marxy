// A mixed-ending file that names target.md on its 4th line (Source's rule), then target.md's Links panel and the Outline of a CR-only log.
export default async ({ boot, open, plantText, shot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/target.md', '# target\n');
  await plantText(page, '/demo/ref-mixed.md', 'a\nb\rc\r\nsee [t](target.md) here\nz\n');
  await plantText(page, '/demo/ref-cr.md', 'a\rb\rc\rsee [t](target.md) here\rz\r');
  await open(page, '/demo/ref-mixed.md'); await open(page, '/demo/ref-cr.md'); await open(page, '/demo/target.md');
  for (const k of ['Alt+4']) {
    await page.keyboard.press(k); await page.waitForTimeout(2500);
    await shot(page, k.replace('+',''), {wait: 300}); const t = await page.evaluate(() => document.body.innerText);
    const i = t.toLowerCase().indexOf('pointing here');
    console.log(k, i >= 0 ? JSON.stringify(t.slice(i, i + 420)) : '-');
  }
};
