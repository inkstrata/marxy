import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const A = '/r/a.md';
const FILES = { [A]: '# A\n\n- a\n- b\n- c\n- d\n- e\n' };
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
const notes = (p) => p.evaluate(async (a) => (await import('/src/notes/store.ts')).notesFor(a).map((n) => `${n.l0}-${n.l1}:${n.key}:${n.text}`), A);
test('C3 click a stacked note and leave', async () => {
  await withFrame({ files: FILES, open: [A], config: ON, viewport: { width: 1700, height: 1000 } }, async (p) => {
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 4, l1: 5, key: '- c', text: 'on c' }, { l0: 5, l1: 6, key: '- d', text: 'on d' }]), A);
    await p.evaluate(() => { const s = window.__marxyHandle.panes().focused.content.store(); const t = s.snapshot().buffer.text; const i = t.indexOf('- c'); return s.apply({ range: { start: i, end: t.indexOf('- e') }, replacement: '', label: 'x' }); });
    await p.waitForTimeout(500);
    console.log('before', await notes(p));
    await p.waitForSelector('.marxy-mnote, [data-marxy-mnote]', { timeout: 5000 }).catch(() => console.log('no box'));
    console.log('boxes', await p.evaluate(() => [...document.querySelectorAll('[data-marxy-mnote]')].map((r) => r.dataset.marxyMnote + '|' + r.textContent)));
    await p.locator('[data-marxy-mnote]').first().click();
    await p.waitForTimeout(200);
    await p.mouse.click(5, 5);
    await p.waitForTimeout(500);
    console.log('after click+leave', await notes(p));
  });
});
