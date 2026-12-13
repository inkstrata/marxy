import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame, showPanel } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const T = '/r/t.csv', A = '/r/a.md';
const FILES = { [T]: 'a,b\n1,2\n3,4\n5,6\n', [A]: '# A\n\nx\n' };
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
test('P11 address note: o from the panel', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await p.evaluate(async (t) => (await import('/src/notes/store.ts')).setNotes(t, [{ l0: 0, l1: 0, key: '', text: 'cell note', address: ':4#b' }]), T);
    await p.evaluate(() => { const h = window.__marxyHandle; const o = h.open.bind(h); window.__calls = []; h.open = (...a) => (window.__calls.push(JSON.stringify(a)), o(...a)); });
    await showPanel(p, 'notes');
    await p.waitForSelector('.marxy-drawer [data-marxy-left-row^="n|"]');
    await p.evaluate(() => window.__marxyHandle.frame().left.focusPanel());
    await p.keyboard.press('Home');
    for (let i = 0; i < 5; i++) { const c = await p.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow); if (c?.startsWith('n|')) break; await p.keyboard.press('j'); }
    console.log('row', await p.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.textContent));
    await p.keyboard.press('Enter');
    await p.waitForTimeout(1500);
    console.log('open calls', await p.evaluate(() => window.__calls));
  });
});
