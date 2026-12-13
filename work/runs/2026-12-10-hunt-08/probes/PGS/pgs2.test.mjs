import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { pathsShown, rowOf, skip, withFrame, showPanel } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const A = '/r/a.md';
const TXT = '# A\n\nOne.\n\nTwo.\n\nThree.\n\nFour.\n';
const FILES = { [A]: TXT };
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
const notes = (p) => p.evaluate(async (a) => (await import('/src/notes/store.ts')).notesFor(a).map((n) => `${n.l0}-${n.l1}:${n.key}:${n.text}`), A);
const setup = async (p) => {
  await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 4, l1: 5, key: 'Two.', text: 'on two' }]), A);
  await showPanel(p, 'notes');
  await p.waitForSelector('.marxy-drawer [data-marxy-left-row^="n|"]');
  await p.evaluate(() => window.__marxyHandle.frame().left.focusPanel());
  await p.keyboard.press('Home');
  for (let i = 0; i < 5; i++) { const c = await p.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow); if (c?.startsWith('n|')) break; await p.keyboard.press('j'); }
  await p.keyboard.press('e');
  await p.waitForFunction(() => document.activeElement?.tagName === 'INPUT' && document.activeElement.value === 'on two');
};
test('P2b type, then follow, then Enter', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await setup(p);
    await p.keyboard.type(' EDITED');
    await p.evaluate(() => window.__marxyHandle.panes().focused.content.store().apply({ range: { start: 0, end: 0 }, replacement: 'New top\n\n', label: 'x' }));
    await p.waitForTimeout(300);
    console.log('active', await p.evaluate(() => document.activeElement?.tagName + ':' + document.activeElement?.value));
    console.log('followed', await notes(p));
    await p.keyboard.press('Enter');
    await p.waitForTimeout(300);
    console.log('after enter', await notes(p));
  });
});
test('P4 switch notes off with the edit open, then on', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await setup(p);
    await p.keyboard.type(' EDITED');
    await p.evaluate(async () => { const m = await import('/src/proposals/state.ts'); window.__m = m; m.setProposals({ ...m.proposalsNow(), notes: false }); });
    await p.waitForTimeout(400);
    console.log('off body', await p.evaluate(() => document.querySelector('.marxy-drawer')?.textContent.slice(0, 200)), await p.evaluate(() => !!document.querySelector('.marxy-rail [data-marxy-left=notes]')));
    await p.evaluate(() => window.__m.setProposals({ ...window.__m.proposalsNow(), notes: true }));
    await p.waitForTimeout(400);
    console.log('on body', await p.evaluate(() => document.querySelector('.marxy-drawer')?.textContent.slice(0, 200)), await p.evaluate(() => !!document.querySelector('.marxy-rail [data-marxy-left=notes]')));
    console.log('active', await p.evaluate(() => document.activeElement?.tagName + ':' + document.activeElement?.value));
    console.log('inputs', await p.evaluate(() => [...document.querySelectorAll('.marxy-drawer input')].map((i) => i.value)));
  });
});
test('P5 tray/reply tabs: Mod+Shift+T, tab cap, gone when unshown', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p, { mod }) => {
    await p.evaluate(() => window.__marxyHandle.open('marxy:tray'));
    await p.waitForTimeout(300);
    await p.evaluate(() => window.__marxyHandle.open('marxy:reply:/r/a.md'));
    await p.waitForTimeout(300);
    console.log('row', await rowOf(p));
    await p.keyboard.press('Alt+w'); await p.waitForTimeout(300);
    console.log('closed reply', await rowOf(p), await pathsShown(p));
    await p.keyboard.press(`${mod}+Shift+t`); await p.waitForTimeout(400);
    console.log('reopen', await rowOf(p), await pathsShown(p));
    await p.keyboard.press('Alt+w'); await p.waitForTimeout(300);
    await p.keyboard.press('Alt+w'); await p.waitForTimeout(300);
    console.log('after 2 closes', await rowOf(p), await pathsShown(p));
    // listeners: count notes listeners via monkeypatch
    const n = await p.evaluate(async () => {
      const s = await import('/src/notes/store.ts'); let on = 0, off = 0;
      return { have: typeof s.onNotes };
    });
  });
});
test('P6 reply page after Save As of scratch / rename', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 4, l1: 5, key: 'Two.', text: 'on two' }]), A);
    await p.evaluate(() => window.__marxyHandle.open('marxy:reply:/r/a.md'));
    await p.waitForSelector('[data-marxy-app-page="reply"] .marxy-piece');
    await p.evaluate(() => window.__marxyHandle.panes().focused.history?.back?.());
    // move notes as Save As does
    await p.evaluate(async () => { const s = await import('/src/changes/state.ts'); });
    console.log('ok');
  });
});
