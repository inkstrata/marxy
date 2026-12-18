export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/x/a.md', '# a\n'); await plantText(page, '/demo/x/b.md', '# b\n');
  await page.evaluate(() => window.marxy.handle.open('marxy:files:/demo/x'));
  await page.waitForSelector('[data-marxy-app-page="files"] [role="option"]');
  await page.waitForTimeout(800);
  await page.focus('[data-marxy-app-page="files"] [data-marxy-ex-col="/demo/x"] .marxy-ex-body');
  const fire = (init) => page.evaluate((i) => { const t = document.activeElement; const ev = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...i }); t.dispatchEvent(ev); return ev.defaultPrevented; }, init);
  await fire({ key: 'ArrowDown' });
  console.log('~ shift (US)', await fire({ key: '~', code: 'Backquote', shiftKey: true }));
  await page.waitForTimeout(300);
  console.log('dialog/compare after US ~:', await page.evaluate(() => document.querySelectorAll('[data-marxy-compare], .marxy-compare, dialog[open]').length));
  console.log('~ AltGr as ctrl+alt', await fire({ key: '~', code: 'BracketRight', ctrlKey: true, altKey: true }));
  console.log('~ AltGr with AltGraph state? (cannot be set synthetically; Chromium on Windows reports ctrlKey+altKey)');
};
