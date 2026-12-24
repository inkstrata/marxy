import { test as nodeTest } from 'node:test';
import { showPanel, skip, withFrame } from './support/frame.mjs';
nodeTest('held u in Transforms', { skip, timeout: 120000 }, async () => {
  await withFrame({ files: { '/r/a.md': '# a\n' }, open: ['/r/a.md'] }, async (p) => {
    const text = () => p.evaluate(() => new TextDecoder().decode(window.__marxyHandle.panes().stores.held('/r/a.md').snapshot().buffer.bytes));
    await p.evaluate(async () => {
      const s = window.__marxyHandle.panes().stores.held('/r/a.md');
      for (let i = 1; i <= 5; i++) { const snap = s.snapshot(); await s.apply({ range: { file: '/r/a.md', start: snap.buffer.bytes.length, end: snap.buffer.bytes.length }, replacement: new TextEncoder().encode(`edit ${i}\n`), label: `e${i}`, baseVersion: snap.version }); }
    });
    console.log(JSON.stringify(await text()));
    await showPanel(p, 'transforms');
    await p.focus('.marxy-drawer .marxy-l-body');
    for (let i = 0; i < 40; i++) { const c = await p.evaluate(() => document.querySelector('.marxy-l-cur')?.getAttribute('data-marxy-left-row')); if (c?.startsWith('t:')) break; await p.keyboard.press('j'); }
    console.log('cur', await p.evaluate(() => document.querySelector('.marxy-l-cur')?.getAttribute('data-marxy-left-row')));
    for (let i = 0; i < 4; i++) { await p.keyboard.down('u'); await new Promise((r) => setTimeout(r, 200)); }
    await p.keyboard.up('u');
    console.log('after held u', JSON.stringify(await text()));
  });
});
