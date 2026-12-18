export default async ({ boot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await page.waitForTimeout(800);
  await page.keyboard.press('Control+3'); await page.waitForTimeout(1000); await page.click('.cm-content'); await page.keyboard.press('Control+Alt+f'); await page.waitForTimeout(800);
  const st = () => page.evaluate(() => ({ dialogs: [...document.querySelectorAll('dialog[open]')].map(d => d.id || d.className.slice(0,30)), active: document.activeElement?.tagName + '.' + (document.activeElement?.className||'').slice(0,30) }));
  console.log('replace sheet', JSON.stringify(await st()));
  for (const k of ['Control+k', 'Control+Shift+p', 'Control+/', 'Control+3']) {
    await page.keyboard.press(k); await page.waitForTimeout(600);
    console.log(k, JSON.stringify(await st()));
  }
};
