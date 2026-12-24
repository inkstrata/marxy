import { test as nodeTest } from 'node:test';
import { showPanel, skip, withFrame } from './support/frame.mjs';
nodeTest('held d in Notes panel tray rows', { skip, timeout: 120000 }, async () => {
  await withFrame({ files: { '/docs/a.md': '# A\n\nSome words.\n' }, open: ['/docs/a.md'] }, async (page) => {
    await page.evaluate(async () => {
      const { collect } = await import('/src/tray/tray.ts');
      for (let n = 1; n <= 6; n++) collect({ path: '/docs/a.md', first: n, last: n, text: `Piece ${n}.`, note: '' });
    });
    await page.evaluate(async () => { const s = await import('/src/proposals/state.ts'); s.setProposals({ ...s.proposalsNow(), notes: true }); });
    await new Promise((r) => setTimeout(r, 500));
    await showPanel(page, 'notes').catch((e) => console.log('show failed', e.message.slice(0, 80)));
    const rows = () => page.evaluate(() => [...document.querySelectorAll('.marxy-drawer .marxy-l-prow')].map((r) => r.getAttribute('data-marxy-left-row')).join(' '));
    console.log('rows', await rows());
    await page.focus('.marxy-drawer .marxy-l-body');
    for (let i = 0; i < 20; i++) { const c = await page.evaluate(() => document.querySelector('.marxy-l-cur')?.getAttribute('data-marxy-left-row')); if (c?.startsWith('t|')) break; await page.keyboard.press('j'); }
    console.log('cur', await page.evaluate(() => document.querySelector('.marxy-l-cur')?.getAttribute('data-marxy-left-row')));
    for (let i = 0; i < 4; i++) { await page.keyboard.down('d'); await new Promise((r) => setTimeout(r, 200)); }
    await page.keyboard.up('d');
    console.log('rows after', await rows());
    console.log('tray', await page.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces?.().length));
  });
});
