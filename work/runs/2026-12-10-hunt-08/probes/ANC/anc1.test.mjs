import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame, showPanel } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const A = '/r/a.md';
const FILES = { [A]: '# A\n\nalpha one\n\n# B\n\nbeta one\nbeta two\n\n# C\n\ngamma\n' };
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
const notes = (p) => p.evaluate(async (a) => (await import('/src/notes/store.ts')).notesFor(a).map((n) => `${n.l0}-${n.l1}:${n.key}:${n.text}`), A);
const apply = (p, from, to, rep) => p.evaluate(({ from, to, rep }) => { const s = window.__marxyHandle.panes().focused.content.store(); const t = s.snapshot().buffer.text; const i = t.indexOf(from); return s.apply({ range: { start: i, end: i + (to ?? from).length }, replacement: rep, label: 'x' }); }, { from, to, rep });

test('S1 move a section: notes stay on line numbers', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 6, l1: 7, key: 'beta one', text: 'on beta' }]), A);
    console.log('start', await notes(p));
    // outline move: swap section A and section B in one splice
    await apply(p, '# A\n\nalpha one\n\n# B\n\nbeta one\nbeta two\n\n', null, '# B\n\nbeta one\nbeta two\n\n# A\n\nalpha one\n\n');
    await p.waitForTimeout(300);
    console.log('after swap', await notes(p));
    await p.evaluate(() => window.__marxyHandle.panes().focused.content.store().undo());
    await p.waitForTimeout(300);
    console.log('after undo', await notes(p));
  });
});

test('S2 tray piece edit index', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await p.evaluate(async () => { const t = await import('/src/tray/tray.ts'); t.clearTray(); for (const n of ['one','two','three']) t.collect({ path: '/r/a.md', first: 1, last: 1, text: n, note: '' }); });
    await showPanel(p, 'notes');
    await p.waitForSelector('.marxy-drawer [data-marxy-left-row^="t|"]');
    await p.evaluate(() => window.__marxyHandle.frame().left.focusPanel());
    await p.keyboard.press('Home');
    for (let i = 0; i < 8; i++) { const c = await p.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow); if (c === 't|1') break; await p.keyboard.press('j'); }
    await p.keyboard.press('e');
    await p.waitForSelector('.marxy-drawer input[name=edit], .marxy-drawer input');
    await p.keyboard.type('NOTE FOR TWO');
    // tray changes while the field is open (the tray page drops the first piece)
    await p.evaluate(async () => (await import('/src/tray/tray.ts')).dropPiece(0));
    await p.waitForTimeout(200);
    console.log('label', await p.evaluate(() => [...document.querySelectorAll('.marxy-drawer input')].map((i) => i.name + '=' + i.value + '|' + (i.getAttribute('aria-label') ?? ''))));
    await p.keyboard.press('Enter');
    await p.waitForTimeout(200);
    console.log('pieces', await p.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().map((x) => x.text + ':' + x.note)));
  });
});
