export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/x/a.md', '# a\n'); await plantText(page, '/demo/x/b.md', '# b\n');
  await page.evaluate(() => window.marxy.handle.open('marxy:files:/demo/x'));
  await page.waitForSelector('[data-marxy-app-page="files"] [role="option"]');
  await page.waitForTimeout(800);
  await page.focus('[data-marxy-app-page="files"] .marxy-ex-body:last-of-type, [data-marxy-app-page="files"] [data-marxy-ex-col="/demo/x"] .marxy-ex-body');
  const fire = (init) => page.evaluate((i) => { const t = document.activeElement; const ok = t.classList.contains('marxy-ex-body'); const ev = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...i }); t.dispatchEvent(ev); return [ok, ev.defaultPrevented]; }, init);
  const pressed = () => page.evaluate(() => [...document.querySelectorAll('[aria-pressed]')].map((b) => (b.title || b.textContent) + '=' + b.getAttribute('aria-pressed')).join('; '));
  console.log('start', await pressed());
  console.log('down', await fire({ key: 'ArrowDown' }));
  console.log('tilde plain', await fire({ key: '~', code: 'Backquote', shiftKey: true }));
  console.log('tilde AltGr (ctrl+alt)', await fire({ key: '~', code: 'BracketRight', ctrlKey: true, altKey: true }));
  for (let i = 0; i < 4; i++) await fire({ key: '.', code: 'Period', repeat: i > 0 });
  const h = () => page.evaluate(() => document.querySelector('[title^="Show or hide hidden"]').getAttribute('aria-pressed'));
  console.log('before', await h());
  await fire({ key: '.', code: 'Period', repeat: true }); console.log('after one auto-repeat .', await h());
  await fire({ key: '.', code: 'Period', repeat: true }); console.log('after second auto-repeat .', await h());
};
