import { strict as assert } from 'node:assert';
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

test('P1 undo of a deleted noted line', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 4, l1: 5, key: 'Two.', text: 'on two' }]), A);
    console.log('start', await notes(p));
    // delete "Two.\n\n" bytes
    const r = await p.evaluate(async () => {
      const pane = window.__marxyHandle.panes().focused; const s = pane.content.store();
      const t = s.snapshot().buffer.text; const i = t.indexOf('Two.\n\n');
      return s.apply({ range: { start: i, end: i + 6 }, replacement: '', label: 'x' });
    });
    await p.waitForTimeout(300);
    console.log('after delete', await notes(p));
    await p.evaluate(() => window.__marxyHandle.panes().focused.content.store().undo());
    await p.waitForTimeout(300);
    console.log('after undo', await notes(p));
  });
});

test('P2 edit stale while notes follow', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 4, l1: 5, key: 'Two.', text: 'on two' }]), A);
    await showPanel(p, 'notes');
    await p.waitForSelector('.marxy-drawer [data-marxy-left-row^="n|"]');
    await p.evaluate(() => window.__marxyHandle.frame().left.focusPanel());
    await p.keyboard.press('Home');
    for (let i = 0; i < 5; i++) { const c = await p.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-cur')?.dataset.marxyLeftRow); if (c?.startsWith('n|')) break; await p.keyboard.press('j'); }
    await p.keyboard.press('e');
    await p.waitForSelector('.marxy-drawer input[name=edit], .marxy-drawer input');
    // edit text above: insert a line so the note moves
    await p.evaluate(() => { const s = window.__marxyHandle.panes().focused.content.store(); return s.apply({ range: { start: 0, end: 0 }, replacement: 'New top\n\n', label: 'x' }); });
    await p.waitForTimeout(300);
    console.log('followed', await notes(p));
    const inputs = await p.evaluate(() => [...document.querySelectorAll('.marxy-drawer input')].map((i) => i.name + '=' + i.value));
    console.log('inputs', inputs);
    await p.keyboard.type(' EDITED');
    await p.keyboard.press('Enter');
    await p.waitForTimeout(300);
    console.log('after enter', await notes(p));
  });
});

test('P3 addresses: typed twice, variants', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    for (const a of ['marxy:tray', 'marxy:tray:x', 'marxy:reply:', 'marxy:reply:/r/a.md']) {
      await p.evaluate((a) => window.__marxyHandle.open(a), a).catch((e) => console.log('err', a, String(e)));
      await p.waitForTimeout(300);
      console.log(a, JSON.stringify(await pathsShown(p)), JSON.stringify(await rowOf(p)));
    }
    await p.evaluate(async () => (await import('/src/commands/app-page-open.ts')).openAppPageOnce(window.__marxyHandle, 'marxy:tray'));
    console.log('once', JSON.stringify(await pathsShown(p)), JSON.stringify(await rowOf(p)));
  });
});
