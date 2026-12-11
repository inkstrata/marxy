// Real key presses in Source of clean X while a reread (Read as / Show as path: open(path,{reread:true})) of X is slow.
const T = (p, ms, what) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('stalled ' + what)), ms))]);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/x.txt', 'x line\nsecond\n');
  await open(page, '/demo/x.txt');
  await page.waitForTimeout(500);
  await page.evaluate(async () => { await window.marxy.handle.toggleMode(); window.marxy.handle.focusSource(); });
  await page.waitForSelector('.cm-content', { timeout: 10000 });
  await page.waitForTimeout(500);
  await page.click('.cm-content');
  await T(page.evaluate(() => {
    const h = window.marxy.handle;
    window.__storeBefore = h.panes().focused.content.store();
    const real = h.shell.readFile.bind(h.shell);
    h.shell.readFile = async (p, ...a) => { if (p === '/demo/x.txt') await new Promise((r) => setTimeout(r, 4000)); return real(p, ...a); };
    window.__t0 = performance.now();
    window.__opening = h.open('/demo/x.txt', { reread: true }).then(() => 'done');
  }), 10000, 'start');
  await page.waitForTimeout(300);
  await page.keyboard.press('Control+Home');
  await page.keyboard.type('TYPED ', { delay: 40 });
  await page.waitForTimeout(300);
  console.log('CM during read', await page.evaluate(() => document.querySelector('.cm-content')?.innerText.slice(0, 30)));
  console.log('dirty before landing', await page.evaluate(() => window.__storeBefore.snapshot().dirty));
  await T(page.evaluate(() => window.__opening), 10000, 'opening');
  await page.waitForTimeout(800);
  console.log('END', JSON.stringify(await page.evaluate(() => {
    const h = window.marxy.handle;
    const st = h.panes().focused.content.store();
    return {
      sameStore: st === window.__storeBefore,
      text: new TextDecoder().decode(h.openDocument().buffer.bytes),
      dirty: h.openDocument().dirty,
      cm: document.querySelector('.cm-content')?.innerText.slice(0, 30),
      notices: [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent),
      dialog: [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].map((n) => n.textContent.slice(0, 60)),
    };
  })));
};
