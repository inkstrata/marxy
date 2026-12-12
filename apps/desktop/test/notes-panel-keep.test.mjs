// Notes panel: a note or a tray piece being edited in the panel's field is held as itself, so lines that move or a tray
// that is reordered while the field is open do not send the keep to another note or nowhere. Playwright WebKit over the
// memory shell.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { showPanel, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const A = '/r/a.md';
const FILES = {
  [A]: '# A\n\nThe first line.\n\nThe second line.\n',
  '/data/notes.json': `${JSON.stringify({ version: 1, files: { [A]: [{ l0: 2, l1: 3, key: 'The first line.', text: 'Check the first' }, { l0: 4, l1: 5, key: 'The second line.', text: 'And the second' }] } }, null, 2)}\n`,
};
const ON = 'proposals = { notes = true }\nplaces = ["/r"]\n';
const FIELD = 'input[data-marxy-left-field="edit"]';
const cur = (page) => page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-prow.marxy-l-cur')?.dataset.marxyLeftRow ?? null);
async function goRow(page, k) {
  await page.evaluate(() => window.__marxyHandle.frame().left.focusPanel());
  await page.waitForFunction(() => document.querySelector('.marxy-drawer').contains(document.activeElement));
  await page.keyboard.press('Home');
  for (let i = 0; i < 40 && (await cur(page)) !== k; i++) await page.keyboard.press('j');
  assert.equal(await cur(page), k);
}
const label = (page) => page.evaluate((s) => document.querySelector(s)?.closest('label, .marxy-l-fld, div')?.textContent ?? '', FIELD);
const says = (page) => page.evaluate(() => document.body.textContent);
async function typeInField(page, text) {
  await page.waitForFunction((s) => document.activeElement?.matches(s), FIELD);
  await page.keyboard.press('Control+KeyA');
  await page.keyboard.type(text);
}

test('a note edited while its lines move is still the note kept, and the label follows', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (page) => {
    await showPanel(page, 'notes');
    await goRow(page, `n|${A}|2`);
    await page.keyboard.press('e');
    await typeInField(page, 'Changed');
    // The follow pass makes new note objects on the moved lines.
    await page.evaluate(async (a) => {
      const { notesFor, setNotes } = await import('/src/notes/store.ts');
      setNotes(a, notesFor(a).map((n) => ({ ...n, l0: n.l0 + 3, l1: n.l1 + 3 })));
    }, A);
    await page.waitForFunction((s) => /a\.md:6/.test(document.querySelector(s)?.closest('label, .marxy-l-fld, div')?.textContent ?? ''), FIELD);
    await page.focus(FIELD);
    await page.keyboard.press('Enter');
    await page.waitForFunction(async (a) => (await import('/src/notes/store.ts')).notesFor(a).some((n) => n.text === 'Changed'), A);
    const texts = await page.evaluate(async (a) => (await import('/src/notes/store.ts')).notesFor(a).map((n) => n.text), A);
    assert.deepEqual(texts.sort(), ['And the second', 'Changed']);
  });
});

test('a note edited after it was removed says so and brings nothing back', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (page) => {
    await showPanel(page, 'notes');
    await goRow(page, `n|${A}|2`);
    await page.keyboard.press('e');
    await typeInField(page, 'Changed');
    await page.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, []), A);
    await page.focus(FIELD);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => /is gone, so the change was not kept/.test(document.body.textContent));
    assert.equal(await page.evaluate(async (a) => (await import('/src/notes/store.ts')).notesFor(a).length, A), 0);
  });
});

test('a note typed on a tray piece stays with that piece when the tray is reordered', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (page) => {
    await showPanel(page, 'notes');
    await page.evaluate(async (a) => {
      const { collectMany } = await import('/src/tray/tray.ts');
      collectMany([{ path: a, first: 3, last: 3, text: 'The first line.', note: '' }, { path: a, first: 5, last: 5, text: 'The second line.', note: '' }]);
    }, A);
    await page.waitForFunction(() => document.querySelector('.marxy-drawer .marxy-l-prow[data-marxy-left-row="t|1"]'));
    await goRow(page, 't|0');
    await page.keyboard.press('e');
    await typeInField(page, 'About the first');
    await page.evaluate(async () => (await import('/src/tray/tray.ts')).movePiece(0, 1));
    assert.match(await label(page), /piece 2/, 'the label follows the piece');
    await page.focus(FIELD);
    await page.keyboard.press('Enter');
    await page.waitForFunction(async () => (await import('/src/tray/tray.ts')).trayPieces().some((p) => p.note === 'About the first'));
    const notes = await page.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().map((p) => `${p.first}:${p.note}`));
    assert.deepEqual(notes, ['5:', '3:About the first']);
  });
});
