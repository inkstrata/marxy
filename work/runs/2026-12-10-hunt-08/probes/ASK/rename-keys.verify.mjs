// Real key presses in Source of clean X while the follow of an outside rename (X -> Y) reads Y slowly.
const T = (p, ms, what) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('stalled ' + what)), ms))]);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/x.txt', 'x line\nsecond\n');
  await plantText(page, '/demo/y.txt', 'x line\nsecond\n');
  await open(page, '/demo/x.txt');
  await page.waitForTimeout(500);
  await page.evaluate(async () => { await window.marxy.handle.toggleMode(); window.marxy.handle.focusSource(); });
  await page.waitForSelector('.cm-content', { timeout: 10000 });
  await page.waitForTimeout(500);
  await page.click('.cm-content');
  const info = await T(page.evaluate(async () => {
    const h = window.marxy.handle; const sh = h.shell;
    
    const real = sh.readFile.bind(sh);
    sh.readFile = async (p, ...a) => { if (p === '/demo/y.txt') await new Promise((r) => setTimeout(r, 4000)); return real(p, ...a); };
    window.__xs = h.panes().focused.content.store();
    sh.emit([{ kind: 'renamed', path: '/demo/x.txt', to: '/demo/y.txt' }]);
    return { path: h.panes().focused.path(), hasEmit: typeof sh.emit };
  }), 10000, 'start');
  console.log('START', JSON.stringify(info));
  for (let i = 0; i < 8; i++) {
    console.log('POLL', i * 60, await page.evaluate(() => JSON.stringify({ path: window.marxy.handle.panes().focused.path(), cm: !!document.querySelector('.cm-content'), act: document.activeElement?.className, text: document.querySelector('.cm-content')?.innerText?.slice(0, 20) })));
    await page.waitForTimeout(60);
  }
  if (await page.$('.cm-content')) await page.click('.cm-content');
  await page.keyboard.press('Control+Home');
  await page.keyboard.type('TYPED ', { delay: 40 });
  console.log('CM', await page.evaluate(() => document.querySelector('.cm-content')?.innerText.slice(0, 30)));
  console.log('MID', await page.evaluate(() => window.marxy.handle.panes().focused.path()));
  await page.waitForTimeout(5000);
  console.log('END', JSON.stringify(await T(page.evaluate(() => {
    const h = window.marxy.handle; const p = h.panes().focused;
    return { path: p.path(), sameStore: p.content.store() === window.__xs, text: new TextDecoder().decode(p.content.store().snapshot().buffer.bytes), dirty: p.content.store().snapshot().dirty,
      cm: document.querySelector('.cm-content')?.innerText?.slice(0, 30),
      notices: [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent),
      dialog: [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].map((n) => n.textContent.slice(0, 80)) };
  }), 10000, 'end')));
};
