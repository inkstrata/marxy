import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame, rowOf, pathsShown } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
test('P16 reply page on a scratch document that is then saved', async () => {
  await withFrame({ files: { '/r/x.md': 'x\n' }, open: ['/r/x.md'], config: ON }, async (p, { mod }) => {
    await p.evaluate(() => window.__marxyHandle.openScratch('# Hi\n\nA line.\n'));
    await p.waitForTimeout(600);
    const path = await p.evaluate(() => window.__marxyHandle.panes().focused.path());
    console.log('scratch path', path);
    await p.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, [{ l0: 2, l1: 3, key: 'A line.', text: 'scratch note' }]), path);
    await p.evaluate((a) => window.__marxyHandle.open('marxy:reply:' + a, { target: 'other' }), path);
    await p.waitForSelector('[data-marxy-app-page="reply"] .marxy-piece');
    console.log('row', await rowOf(p));
    await p.evaluate(() => window.__marxyHandle.panes().focus(window.__marxyHandle.panes().panes[0]));
    await p.evaluate(() => window.__marxyHandle.shell.queueSaveDialog('/r/hi.md'));
    await p.keyboard.press(`${mod}+Shift+KeyS`);
    await p.waitForTimeout(1500);
    console.log('paths', await pathsShown(p), await rowOf(p));
    console.log('notes new', await p.evaluate(async () => (await import('/src/notes/store.ts')).notesFor('/r/hi.md').length));
    console.log('reply page', await p.evaluate(() => document.querySelector('[data-marxy-app-page="reply"]')?.textContent.slice(0, 120)));
  });
});
