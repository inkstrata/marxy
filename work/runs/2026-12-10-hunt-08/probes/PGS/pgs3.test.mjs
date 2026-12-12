import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { pathsShown, rowOf, skip, withFrame, showPanel } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const A = '/r/a.md', B = '/r/b.md';
const FILES = { [A]: '# A\n\nOne.\n\nTwo.\n', [B]: '# B\n\nUno.\n' };
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
const badge = (p) => p.evaluate(() => document.querySelector('.marxy-rail .marxy-l-rb[data-marxy-left="notes"] .marxy-l-badge')?.textContent ?? null);
const shape = (p) => p.evaluate(() => [...document.querySelectorAll('.marxy-drawer .marxy-l-body > *')].map((e) => e.classList.contains('marxy-l-sec') ? '# ' + e.textContent : e.dataset.marxyLeftRow ?? e.textContent.slice(0, 30)));
test('P7 badge and grouping follow focus', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 2, l1: 3, key: 'One.', text: 'n1' }]), A);
    await p.waitForTimeout(300);
    console.log('A badge', await badge(p));
    await showPanel(p, 'notes');
    console.log('A shape', await shape(p));
    await p.evaluate((b) => window.__marxyHandle.open(b), B);
    await p.waitForTimeout(500);
    console.log('B badge', await badge(p), await shape(p));
    await p.evaluate(() => window.__marxyHandle.open('marxy:tray'));
    await p.waitForTimeout(500);
    console.log('tray badge', await badge(p), await shape(p));
    await p.evaluate(() => window.__marxyHandle.open('marxy:reply:/r/a.md'));
    await p.waitForTimeout(500);
    console.log('reply badge', await badge(p), await shape(p));
  });
});
test('P8 reply page: file edited changes notes (line moves), and file closed', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 4, l1: 5, key: 'Two.', text: 'n2' }]), A);
    await p.evaluate(() => window.__marxyHandle.open('marxy:reply:/r/a.md', { target: 'other' }));
    await p.waitForSelector('[data-marxy-app-page="reply"] .marxy-piece');
    const t = () => p.evaluate(() => document.querySelector('[data-marxy-app-page="reply"] .marxy-pieces')?.textContent);
    console.log('reply0', await t());
    await p.evaluate(() => window.__marxyHandle.panes().panes[0].content.store().apply({ range: { start: 0, end: 0 }, replacement: 'Top\n\n', label: 'x' }));
    await p.waitForTimeout(500);
    console.log('reply after insert', await t());
    // text edit inside the noted line (no notes change)
    await p.evaluate(() => { const s = window.__marxyHandle.panes().panes[0].content.store(); const tx = s.snapshot().buffer.text; const i = tx.indexOf('Two.'); return s.apply({ range: { start: i, end: i + 3 }, replacement: 'TWO', label: 'x' }); });
    await p.waitForTimeout(500);
    console.log('reply after edit in quoted line', await t());
  });
});
