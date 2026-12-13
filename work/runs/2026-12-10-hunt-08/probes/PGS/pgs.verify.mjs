import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame, showPanel, rowOf, pathsShown } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
const A = '/r/a.md', T = '/r/t.csv';
const setNotes = (p, path, list) => p.evaluate(async ([a, l]) => (await import('/src/notes/store.ts')).setNotes(a, l), [path, list]);
const notesOf = (p, a) => p.evaluate(async (a) => (await import('/src/notes/store.ts')).notesFor(a).map((n) => `${n.l0}-${n.l1}:${n.key}`), a);
const cur = async (p) => { await p.evaluate(() => window.__marxyHandle.frame().left.focusPanel()); await p.keyboard.press('Home'); for (let i = 0; i < 6; i++) { const c = await p.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow); if (c?.startsWith('n|')) break; await p.keyboard.press('j'); } };

test('V02 reply stale after edit inside part', async () => {
  await withFrame({ files: { [A]: '# A\n\nAlpha line.\nBeta line.\n\nGamma.\n' }, open: [A], config: ON }, async (p) => {
    await setNotes(p, A, [{ l0: 2, l1: 4, key: 'Alpha line.', text: 'n1' }]);
    await p.evaluate(() => window.__marxyHandle.open('marxy:reply:/r/a.md', { target: 'other' }));
    await p.waitForSelector('[data-marxy-app-page="reply"] .marxy-piece');
    const t = () => p.evaluate(() => document.querySelector('[data-marxy-app-page="reply"] .marxy-pieces')?.textContent);
    console.log('before', JSON.stringify(await t()));
    await p.evaluate(() => { const s = window.__marxyHandle.panes().panes[0].content.store(); const x = s.snapshot().buffer.text; const i = x.indexOf('Beta'); return s.apply({ range: { start: i, end: i + 4 }, replacement: 'CHANGED', label: 'x' }); });
    await p.waitForTimeout(800);
    console.log('doc now', JSON.stringify(await p.evaluate(() => window.__marxyHandle.panes().panes[0].content.store().snapshot().buffer.text)));
    console.log('after edit', JSON.stringify(await t()));
    console.log('notes', JSON.stringify(await notesOf(p, A)));
    // any note change refreshes it
    await setNotes(p, A, [{ l0: 2, l1: 4, key: 'Alpha line.', text: 'n1b' }]);
    await p.waitForTimeout(500);
    console.log('after a note change', JSON.stringify(await t()));
  });
});

test('V03 delete + undo through store, note on Three.', async () => {
  await withFrame({ files: { [A]: '# A\n\nOne.\n\nTwo.\n\nThree.\n\nFour.\n' }, open: [A], config: ON }, async (p) => {
    await setNotes(p, A, [{ l0: 6, l1: 7, key: 'Three.', text: 'n3' }]);
    console.log('start', await notesOf(p, A));
    await p.evaluate(() => { const s = window.__marxyHandle.panes().focused.content.store(); const x = s.snapshot().buffer.text; const i = x.indexOf('Three.\n\n'); return s.apply({ range: { start: i, end: i + 8 }, replacement: '', label: 'x' }); });
    await p.waitForTimeout(300); console.log('after delete', await notesOf(p, A));
    await p.evaluate(() => window.__marxyHandle.panes().focused.content.store().undo());
    await p.waitForTimeout(300); console.log('after undo', await notesOf(p, A));
  });
});

test('V04 V05 address note in panel: y and Enter', async () => {
  await withFrame({ files: { [T]: 'a,b\n1,2\n3,4\n5,6\n' }, open: [T], config: ON }, async (p) => {
    await setNotes(p, T, [{ l0: 0, l1: 0, key: '', text: 'cell note', address: ':3#b' }]);
    await p.evaluate(() => { const h = window.__marxyHandle; const o = h.open.bind(h); window.__calls = []; h.open = (...a) => (window.__calls.push(JSON.stringify(a)), o(...a)); });
    await showPanel(p, 'notes');
    await p.waitForSelector('.marxy-drawer [data-marxy-left-row^="n|"]');
    await cur(p);
    console.log('row', await p.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.textContent));
    await p.keyboard.press('y'); await p.waitForTimeout(400);
    console.log('tray', JSON.stringify(await p.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces())));
    await cur(p);
    await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
    console.log('open calls', await p.evaluate(() => window.__calls));
    console.log('cursor/selection attrs', await p.evaluate(() => [...document.querySelectorAll('[aria-selected=true],[data-marxy-cursor],.marxy-cursor,[data-marxy-current]')].slice(0, 5).map((e) => e.outerHTML.slice(0, 100))));
  });
});

test('V06 reply with no file vs unknown page', async () => {
  await withFrame({ files: { [A]: '# A\n' }, open: [A], config: ON }, async (p) => {
    for (const a of ['marxy:reply:', 'marxy:no-such-page']) {
      await p.evaluate((a) => window.__marxyHandle.open(a), a).catch((e) => console.log('err', a, String(e)));
      await p.waitForTimeout(500);
      console.log(a, JSON.stringify(await rowOf(p)), JSON.stringify(await p.evaluate(() => document.querySelector('.marxy-pane-focused, [data-marxy-pane]')?.textContent.slice(0, 120))));
    }
  });
});

test('V07 reply beside scratch, then Save As', async () => {
  await withFrame({ files: { '/r/x.md': 'x\n' }, open: ['/r/x.md'], config: ON }, async (p, { mod }) => {
    await p.evaluate(() => window.__marxyHandle.openScratch('# Hi\n\nA line.\n'));
    await p.waitForTimeout(500);
    const path = await p.evaluate(() => window.__marxyHandle.panes().focused.path());
    await setNotes(p, path, [{ l0: 2, l1: 3, key: 'A line.', text: 'sn' }]);
    await p.evaluate((a) => window.__marxyHandle.open('marxy:reply:' + a, { target: 'other' }), path);
    await p.waitForSelector('[data-marxy-app-page="reply"] .marxy-piece');
    await p.evaluate(() => window.__marxyHandle.panes().focus(window.__marxyHandle.panes().panes[0]));
    await p.evaluate(() => window.__marxyHandle.shell.queueSaveDialog('/r/hi2.md'));
    await p.keyboard.press(`${mod}+Shift+KeyS`);
    await p.waitForTimeout(1500);
    console.log('paths', JSON.stringify(await pathsShown(p)));
    console.log('notes of hi2', JSON.stringify(await notesOf(p, '/r/hi2.md')));
    console.log('reply page', await p.evaluate(() => document.querySelector('[data-marxy-app-page="reply"]')?.textContent.slice(0, 100)));
  });
});
