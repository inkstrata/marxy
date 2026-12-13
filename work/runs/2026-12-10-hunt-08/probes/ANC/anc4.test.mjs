import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame, tabsOf, showPanel } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const A = '/r/a.md';
const FILES = { [A]: '# A\n\nOne.\n' };
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
test('D1 notes of a closed scratch document', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (p) => {
    await p.evaluate(() => window.__marxyHandle.openScratch('hello\nworld\n'));
    await p.waitForTimeout(500);
    const path = await p.evaluate(() => window.__marxyHandle.panes().focused.path());
    console.log('scratch path', path, JSON.stringify((await tabsOf(p)).map((t) => t.name)));
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 1, l1: 2, key: 'world', text: 'scratch note' }]), path);
    await p.keyboard.press('Alt+w');
    await p.waitForTimeout(700);
    console.log('tabs after close', JSON.stringify((await tabsOf(p)).map((t) => t.name)), 'focused', await p.evaluate(() => window.__marxyHandle.panes().focused.path()));
    console.log('notes map', await p.evaluate(async () => [...(await import('/src/notes/store.ts')).allNotes()].map(([k, v]) => k + ':' + v.length)));
    await showPanel(p, 'notes');
    await p.waitForTimeout(500);
    console.log('panel', await p.evaluate(() => [...document.querySelectorAll('.marxy-drawer [data-marxy-left-row]')].map((r) => r.dataset.marxyLeftRow + '|' + r.textContent.slice(0, 50))));
    await p.locator('.marxy-drawer [data-marxy-left-row="n|untitled|1"]').click();
    await p.waitForTimeout(1000);
    console.log('after go', JSON.stringify((await tabsOf(p)).map((t) => t.name)), await p.evaluate(() => window.__marxyHandle.panes().focused.path()), await p.evaluate(() => [...document.querySelectorAll('[class*=notice], [role=status], [role=alert]')].map((n) => n.textContent.slice(0, 120))));
  });
});
