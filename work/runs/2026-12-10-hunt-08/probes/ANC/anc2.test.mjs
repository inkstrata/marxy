import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame, showPanel } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const A = '/r/a.md';
const FILES = { [A]: '# A\n\nOne.\n\nTwo.\n\nThree.\n\nFour.\n' };
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
const notes = (p) => p.evaluate(async (a) => (await import('/src/notes/store.ts')).notesFor(a).map((n) => `${n.l0}-${n.l1}:${n.key}:${n.text}`), A);

test('C1 two noted lines deleted together', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 2, l1: 3, key: 'One.', text: 'on one' }, { l0: 4, l1: 5, key: 'Two.', text: 'on two' }]), A);
    await p.evaluate(() => { const s = window.__marxyHandle.panes().focused.content.store(); const t = s.snapshot().buffer.text; const i = t.indexOf('One.'); return s.apply({ range: { start: i, end: t.indexOf('Three.') }, replacement: '', label: 'x' }); });
    await p.waitForTimeout(300);
    console.log('after delete', await notes(p));
    await showPanel(p, 'notes');
    await p.waitForSelector('.marxy-drawer [data-marxy-left-row^="n|"]');
    console.log('rows', await p.evaluate(() => [...document.querySelectorAll('.marxy-drawer [data-marxy-left-row^="n|"]')].map((r) => r.dataset.marxyLeftRow + '|' + r.textContent.slice(0, 40))));
    console.log('boxes', await p.evaluate(() => [...document.querySelectorAll('[data-marxy-mnote]')].map((r) => r.dataset.marxyMnote + '|' + r.textContent.slice(0, 40))));
    // now the margin writes on that line: simulate putNote on same line
    await p.evaluate(async (a) => { const m = await import('/src/notes/store.ts'); const an = await import('/src/notes/anchor.ts'); m.setNotes(a, an.putNote(m.notesFor(a), { l0: 2, l1: 3, key: '', text: 'x' })); }, A);
    console.log('after putNote on same line', await notes(p));
  });
});

test('C2 undo of the delete', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 2, l1: 3, key: 'One.', text: 'on one' }, { l0: 4, l1: 5, key: 'Two.', text: 'on two' }]), A);
    await p.evaluate(() => { const s = window.__marxyHandle.panes().focused.content.store(); const t = s.snapshot().buffer.text; const i = t.indexOf('One.'); return s.apply({ range: { start: i, end: t.indexOf('Three.') }, replacement: '', label: 'x' }); });
    await p.waitForTimeout(300);
    await p.evaluate(() => window.__marxyHandle.panes().focused.content.store().undo());
    await p.waitForTimeout(300);
    console.log('after undo', await notes(p));
  });
});
