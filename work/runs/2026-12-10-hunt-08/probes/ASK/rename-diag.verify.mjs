export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/x.txt', 'x line\nsecond\n');
  await plantText(page, '/demo/y.txt', 'x line\nsecond\n');
  await open(page, '/demo/x.txt');
  await page.waitForTimeout(500);
  await page.evaluate(async () => { await window.marxy.handle.toggleMode(); window.marxy.handle.focusSource(); });
  await page.waitForSelector('.cm-content', { timeout: 10000 });
  await page.evaluate(() => {
    const sh = window.marxy.handle.shell; const real = sh.readFile.bind(sh); window.__log = []; const t0 = performance.now();
    sh.readFile = async (p, ...a) => { window.__log.push('read ' + p + ' @' + Math.round(performance.now() - t0)); if (p === '/demo/y.txt') await new Promise((r) => setTimeout(r, 4000)); return real(p, ...a); };
    window.__t0 = t0;
    sh.emit([{ kind: 'renamed', path: '/demo/x.txt', to: '/demo/y.txt' }]);
  });
  for (let i = 0; i < 10; i++) {
    console.log('POLL', i * 500, await page.evaluate(() => JSON.stringify({ t: Math.round(performance.now() - window.__t0), path: window.marxy.handle.panes().focused.path(), cm: !!document.querySelector('.cm-content'), log: window.__log })));
    await page.waitForTimeout(500);
  }
};
