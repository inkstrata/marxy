import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame, showPanel } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const T = '/r/t.csv';
const FILES = { [T]: 'a,b\n1,2\n3,4\n5,6\n' };
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
test('P13 y on an address note', async () => {
  await withFrame({ files: FILES, open: [T], config: ON }, async (p) => {
    await p.evaluate(async (t) => (await import('/src/notes/store.ts')).setNotes(t, [{ l0: 0, l1: 0, key: '', text: 'cell note', address: ':4#b' }]), T);
    await showPanel(p, 'notes');
    await p.waitForSelector('.marxy-drawer [data-marxy-left-row^="n|"]');
    await p.evaluate(() => window.__marxyHandle.frame().left.focusPanel());
    await p.keyboard.press('Home');
    for (let i = 0; i < 5; i++) { const c = await p.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow); if (c?.startsWith('n|')) break; await p.keyboard.press('j'); }
    await p.keyboard.press('y'); await p.waitForTimeout(400);
    console.log('tray', JSON.stringify(await p.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces())));
    console.log('panel', await p.evaluate(() => [...document.querySelectorAll('.marxy-drawer .marxy-l-body > *')].map((e) => e.textContent.slice(0, 60))));
  });
});
