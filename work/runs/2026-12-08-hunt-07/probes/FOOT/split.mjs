export default async ({ boot, shot }) => {
  const page = await boot('data/gauges.sqlite');
  const to = (p, l) => Promise.race([p, new Promise((r) => setTimeout(() => r('TIMEOUT ' + l), 8000))]);
  const st = (l) => to(page.evaluate((l) => ({ l, panes: [...document.querySelectorAll('.marxy-pane')].map((p) => { const f = p.querySelector(':scope > .marxy-foot'); const m = p.querySelector(':scope > .marxy-viewer-mount'); const r = (e) => e && !e.hidden ? Math.round(e.getBoundingClientRect().left) + '-' + Math.round(e.getBoundingClientRect().right) + '@' + Math.round(e.getBoundingClientRect().top) + '-' + Math.round(e.getBoundingClientRect().bottom) : null; return { attr: p.hasAttribute('data-marxy-foot'), foot: r(f), mount: r(m), pos: f && getComputedStyle(f).position }; }), allFoots: document.querySelectorAll('.marxy-foot').length }), l), l);
  console.log(JSON.stringify(await st('one')));
  await page.keyboard.press('Control+Shift+p'); await page.waitForTimeout(400); await page.keyboard.type('Split this document'); await page.waitForTimeout(400); await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  console.log(JSON.stringify(await st('split')));
  await shot(page, 'split');
  await page.evaluate(()=>document.querySelector('.marxy-pane[data-marxy-pane="0"]')?.focus()); await page.keyboard.press('Control+1'); await page.waitForTimeout(1200);
  console.log(JSON.stringify(await st('back to one')));
};
