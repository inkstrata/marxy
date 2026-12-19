export default async ({ boot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await page.waitForTimeout(800); await page.keyboard.press('Control+3'); await page.waitForTimeout(1200);
  await page.click('.cm-content'); 
  const before = await page.evaluate(() => document.querySelector('.cm-content').innerText.slice(0, 60));
  await page.keyboard.press('Control+Shift+C');
  await page.waitForTimeout(600);
  console.log('menu open after Ctrl+Shift+C in Source:', await page.evaluate(() => !!document.querySelector('[role=menu]')), 'text same:', before === await page.evaluate(() => document.querySelector('.cm-content').innerText.slice(0, 60)));
  console.log('menu rows', await page.evaluate(() => [...document.querySelectorAll('[role=menu] *')].filter(e=>!e.children.length).map(e=>e.textContent).slice(0,6).join('|')));
};
