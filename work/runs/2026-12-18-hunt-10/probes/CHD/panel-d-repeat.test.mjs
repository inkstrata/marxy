import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { showPanel, skip, withFrame } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const A = '/r/a.md';
const TEXT = ['# A', '', ...[1, 2, 3, 4, 5].flatMap((n) => [`Line ${n}.`, ''])].join('\n');
const notes = [1, 2, 3, 4, 5].map((n) => ({ l0: 2 * n, l1: 2 * n + 1, key: `Line ${n}.`, text: `Note ${n}` }));
const FILES = { [A]: TEXT, '/data/notes.json': JSON.stringify({ version: 1, files: { [A]: notes } }) };
test('held d in the Notes panel', async () => {
  await withFrame({ files: FILES, open: [A], config: 'proposals = { notes = true }\nplaces = ["/r"]\n' }, async (page) => {
    await showPanel(page, 'notes');
    await page.evaluate(() => window.__marxyHandle.frame().left.focusPanel());
    await page.keyboard.press('Home');
    await page.keyboard.press('j');
    const count = () => page.evaluate(async (a) => (await import('/src/notes/store.ts')).notesFor(a).length, A);
    const fire = () => page.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', repeat: true, bubbles: true, cancelable: true })));
    console.log('PROBE notes before', await count());
    for (let i = 0; i < 3; i++) { await fire(); await page.waitForTimeout(300); }
    console.log('PROBE notes after 3 auto-repeats of d', await count());
  });
});
