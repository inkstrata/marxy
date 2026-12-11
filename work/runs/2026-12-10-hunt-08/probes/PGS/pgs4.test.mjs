import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { pathsShown, rowOf, skip, withFrame, showPanel } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const A = '/r/a.md', B = '/r/b.md';
const FILES = { [A]: '# A\n\nOne.\nOne more.\n\nTwo.\n', [B]: '# B\n\nUno.\n' };
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
test('P9 listeners after Back / close', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 2, l1: 4, key: 'One.', text: 'n1' }]), A);
    await p.evaluate(() => window.__marxyHandle.open('marxy:tray'));
    await p.waitForSelector('[data-marxy-app-page="tray"]');
    await p.evaluate(() => { window.__col = document.querySelector('[data-marxy-app-page="tray"] .marxy-apppage-column'); });
    await p.keyboard.press('Alt+ArrowLeft');
    await p.waitForFunction(() => window.__marxyHandle.panes().focused.path() === '/r/a.md');
    await p.evaluate(async () => (await import('/src/tray/tray.ts')).collect({ path: '/r/a.md', first: 3, last: 3, text: 'x', note: '' }));
    await p.waitForTimeout(300);
    console.log('tray column redrawn after Back:', await p.evaluate(() => window.__col.querySelectorAll('.marxy-piece').length));
    await p.evaluate(() => window.__marxyHandle.open('marxy:reply:/r/a.md', { target: 'other' }));
    await p.waitForSelector('[data-marxy-app-page="reply"] .marxy-piece');
    await p.evaluate(() => { window.__rcol = document.querySelector('[data-marxy-app-page="reply"] .marxy-apppage-column'); });
    const t = () => p.evaluate(() => document.querySelector('[data-marxy-app-page="reply"] .marxy-pieces')?.textContent);
    console.log('reply0', await t());
    await p.evaluate(() => { const s = window.__marxyHandle.panes().panes[0].content.store(); const tx = s.snapshot().buffer.text; const i = tx.indexOf('One more.'); return s.apply({ range: { start: i, end: i + 4 }, replacement: 'EDIT', label: 'x' }); });
    await p.waitForTimeout(600);
    console.log('reply after editing line 2 of the part', await t(), JSON.stringify(await p.evaluate(async (a) => (await import('/src/notes/store.ts')).notesFor(a), A)));
    // close the reply pane via closing tab
    console.log('panes', await pathsShown(p));
    await p.evaluate(() => window.__marxyHandle.panes().panes[1].close?.());
    await p.waitForTimeout(300);
    console.log('panes after close', await pathsShown(p));
    await p.evaluate(async (a) => { const m = await import('/src/notes/store.ts'); m.setNotes(a, [...m.notesFor(a), { l0: 5, l1: 6, key: 'Two.', text: 'n2' }]); }, A);
    await p.waitForTimeout(500);
    console.log('reply column after close has pieces', await p.evaluate(() => window.__rcol.querySelectorAll('.marxy-piece').length));
  });
});
