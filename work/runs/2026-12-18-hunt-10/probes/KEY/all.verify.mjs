export default async ({ boot, plantText, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await page.waitForTimeout(800);
  const isOpen = () => page.evaluate(() => !!document.querySelector('dialog[open]'));
  const fire = (init) => page.evaluate((init) => { const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }); document.body.dispatchEvent(e); return e.defaultPrevented; }, init);
  // KEY-02: synthetic repeats, Ctrl+Shift+P
  const seen = [];
  for (let i = 0; i < 5; i++) { await fire({ key: 'P', code: 'KeyP', ctrlKey: true, shiftKey: true, repeat: i > 0 }); await page.waitForTimeout(300); seen.push(await isOpen()); }
  console.log('KEY-02 synthetic repeat flags (first real) open:', JSON.stringify(seen));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // KEY-04
  console.log('KEY-04 DE Ctrl+Shift+7 prevented', await fire({ key: '/', code: 'Digit7', ctrlKey: true, shiftKey: true }), 'open', await isOpen());
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // KEY-01: rows
  const rows = async (q) => { await page.keyboard.press('Control+Shift+p'); await page.waitForTimeout(500); await page.keyboard.type(q); await page.waitForTimeout(600);
    const t = await page.evaluate(() => (document.querySelector('dialog[open]')?.innerText ?? '').slice(0, 200).replace(/\n/g, ' | ')); await page.keyboard.press('Escape'); await page.waitForTimeout(300); return t; };
  await plantText(page, '/demo/a.md', '# A\n'); await open(page, '/demo/a.md'); await page.waitForTimeout(500);
  console.log('KEY-01 rows:', await rows('next tab'));
  const tabs = () => page.evaluate(() => [...document.querySelectorAll('.marxy-tabbar .marxy-tab')].map(t => t.getAttribute('aria-selected')).join());
  const b = await tabs(); await fire({ key: 'Tab', code: 'Tab', ctrlKey: true }); await page.waitForTimeout(400);
  console.log('KEY-01 tabs before', b, 'after synthetic Ctrl+Tab', await tabs());
  // KEY-03
  await page.keyboard.press('Control+3'); await page.waitForTimeout(1200); await page.click('.cm-content');
  console.log('KEY-03 rows:', await rows('toggle comment'));
  await page.click('.cm-content');
  await page.keyboard.press('Control+Shift+C'); await page.waitForTimeout(600);
  console.log('KEY-03 menu after Ctrl+Shift+C:', await page.evaluate(() => !!document.querySelector('[role=menu]')));
};
