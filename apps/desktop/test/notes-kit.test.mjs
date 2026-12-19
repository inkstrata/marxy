// Notes, a kit behind the proposal `notes`: off by default it has no rail button and no Alt+9; on, its button's badge
// counts this file's notes and follows an add or a remove, its panel lists every note grouped by file then the tray,
// going to a note of another file opens that file beside at the note's lines, and the tray's keys act from the panel.
// Playwright WebKit over the memory shell.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { drawerShows, pathsShown, showPanel, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const A = '/r/a.md';
const B = '/r/b.md';
const C = '/s/c.md';
// b.md is long, so its note's line is far below the top: going there has to scroll.
const B_TEXT = ['# B', '', ...Array.from({ length: 120 }, (_, i) => `Paragraph ${i + 1} of the long file.\n`), 'The noted line, far down.', ''].join('\n');
const B_LINE = B_TEXT.split('\n').indexOf('The noted line, far down.');
const FILES = {
  [A]: '# A\n\nThe first line.\n\nThe second line.\n',
  [B]: B_TEXT,
  [C]: '# C\n\nElsewhere.\n',
  '/data/notes.json': `${JSON.stringify(
    {
      version: 1,
      files: {
        [A]: [
          { l0: 2, l1: 3, key: 'The first line.', text: 'Check the first' },
          { l0: 4, l1: 5, key: 'The second line.', text: 'And the second' },
        ],
        [B]: [{ l0: B_LINE, l1: B_LINE + 1, key: 'The noted line, far down.', text: 'Far down' }],
        [C]: [{ l0: 2, l1: 3, key: 'Elsewhere.', text: 'In another place' }],
      },
    },
    null,
    2,
  )}\n`,
};
const ON = 'proposals = { notes = true }\nplaces = ["/r", "/s"]\n';

const button = (page) => page.locator('.marxy-rail .marxy-l-rb[data-marxy-left="notes"]');
const badge = (page) =>
  page.evaluate(() => {
    const b = document.querySelector('.marxy-rail .marxy-l-rb[data-marxy-left="notes"]');
    return b ? { text: b.querySelector('.marxy-l-badge')?.textContent ?? null, label: b.getAttribute('aria-label') } : null;
  });
const cur = (page) => page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-prow.marxy-l-cur')?.dataset.marxyLeftRow ?? null);
/** Gives the panel the keys and moves its cursor with j until it rests on row `k`. */
async function goRow(page, k) {
  await page.evaluate(() => window.__marxyHandle.frame().left.focusPanel());
  await page.waitForFunction(() => document.querySelector('.marxy-drawer').contains(document.activeElement));
  await page.keyboard.press('Home');
  for (let i = 0; i < 40 && (await cur(page)) !== k; i++) await page.keyboard.press('j');
  assert.equal(await cur(page), k, `the cursor reaches ${k}`);
}
/** The panel top to bottom: sections as `# name`, file heads as `> name`, rows by their key. */
const panelShape = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.marxy-drawer .marxy-l-body > *')].map((e) =>
      e.classList.contains('marxy-l-sec') ? `# ${e.querySelector('span').textContent}` : e.classList.contains('marxy-l-gh') ? `> ${e.querySelector('b').textContent}` : e.dataset.marxyLeftRow ?? e.textContent,
    ),
  );
const notesOf = (page, path) => page.evaluate(async (p) => (await import('/src/notes/store.ts')).notesFor(p).map((n) => n.text), path);
const tray = (page) => page.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().map((p) => `${p.path}:${p.first}-${p.last} ${p.text.trim()}`));

test('off by default: no button, no Alt+9 and no command', async () => {
  await withFrame({ files: FILES, open: [A] }, async (page) => {
    assert.equal(await button(page).count(), 0);
    const before = await page.evaluate(() => window.__marxyHandle.frame().left.shown());
    await page.keyboard.press('Alt+Digit9');
    assert.equal(await page.evaluate(() => window.__marxyHandle.frame().left.shown()), before, 'Alt+9 shows nothing');
    assert.notEqual(before, 'notes');
    const runs = await page.evaluate(async () => {
      const { commands } = await import('/src/commands/index.ts');
      const c = commands().find((x) => x.id === 'left.notes');
      return c ? c.when?.({}) ?? true : null;
    });
    assert.equal(runs, false, 'its command is there but does not run');
  });
});

test('on, its button is the ninth; its badge counts this file\'s notes and follows an add and a remove', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (page) => {
    await page.waitForFunction(() => document.querySelector('.marxy-rail .marxy-l-rb[data-marxy-left="notes"] .marxy-l-badge')?.textContent === '2');
    assert.deepEqual(await badge(page), { text: '2', label: 'Notes, 2 in this file' });
    await page.evaluate(async (a) => {
      const { notesFor, setNotes } = await import('/src/notes/store.ts');
      setNotes(a, [...notesFor(a), { l0: 0, l1: 1, key: '# A', text: 'The title' }]);
    }, A);
    await page.waitForFunction(() => document.querySelector('.marxy-rail .marxy-l-rb[data-marxy-left="notes"] .marxy-l-badge')?.textContent === '3');
    await page.evaluate(async (a) => (await import('/src/notes/store.ts')).setNotes(a, []), A);
    await page.waitForFunction(() => {
      const b = document.querySelector('.marxy-rail .marxy-l-rb[data-marxy-left="notes"]');
      return b && !b.querySelector('.marxy-l-badge') && b.getAttribute('aria-label') === 'Notes';
    });
    await page.keyboard.press('Alt+Digit9');
    await drawerShows(page, 'notes');
  });
});

test('the panel lists every note by file (this file, this place, the rest), then the tray', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (page) => {
    await showPanel(page, 'notes');
    await page.waitForFunction(() => document.querySelectorAll('.marxy-drawer .marxy-l-gh').length === 3);
    assert.deepEqual(await panelShape(page), [
      '# This file',
      '> a.md',
      `n|${A}|2`,
      `n|${A}|4`,
      '# In r',
      '> b.md',
      `n|${B}|${B_LINE}`,
      '# Elsewhere',
      '> c.md',
      `n|${C}|2`,
      '# Tray',
      'Nothing collected. Press y on any part of a file, or on a note here.',
    ]);
  });
});

test('going to a note of another file opens it beside, at the note\'s line', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (page) => {
    await showPanel(page, 'notes');
    await goRow(page, `n|${B}|${B_LINE}`);
    await page.keyboard.press('Enter');
    await page.waitForFunction((b) => window.__marxyHandle.panes().panes.some((p) => p.path() === b), B);
    assert.deepEqual(await pathsShown(page), [A, B], 'b.md is beside a.md');
    // The noted line is on screen in the pane beside, though it is far below the file's top.
    await page.waitForFunction(() => {
      const pane = window.__marxyHandle.panes().panes[1];
      const box = pane.host.getBoundingClientRect();
      const line = [...pane.article.querySelectorAll('p')].find((p) => p.textContent === 'The noted line, far down.');
      if (!line) return false;
      const r = line.getBoundingClientRect();
      return r.top >= box.top && r.bottom <= box.bottom;
    });
  });
});

test('the tray\'s keys act from the panel: y collects, e edits, d removes, / filters', async () => {
  await withFrame({ files: FILES, open: [A], config: ON }, async (page) => {
    await showPanel(page, 'notes');
    await goRow(page, `n|${A}|4`);
    await page.keyboard.press('y');
    await page.waitForFunction(() => document.querySelector('.marxy-drawer .marxy-l-prow[data-marxy-left-row="t|0"]'));
    assert.deepEqual(await tray(page), [`${A}:5-5 The second line.`]);

    await goRow(page, `n|${A}|2`);
    await page.keyboard.press('e');
    await page.waitForFunction(() => document.activeElement?.matches('input[data-marxy-left-field="edit"]'));
    await page.keyboard.press(`${(await page.evaluate(() => navigator.platform)) === 'MacIntel' ? 'Meta' : 'Control'}+KeyA`);
    await page.keyboard.type('Checked');
    await page.keyboard.press('Enter');
    await page.waitForFunction(async (a) => (await import('/src/notes/store.ts')).notesFor(a)[0]?.text === 'Checked', A);

    await goRow(page, `n|${A}|4`);
    await page.keyboard.press('d');
    await page.waitForFunction(async (a) => (await import('/src/notes/store.ts')).notesFor(a).length === 1, A);
    assert.deepEqual(await notesOf(page, A), ['Checked']);

    await goRow(page, 't|0');
    await page.keyboard.press('d');
    await page.waitForFunction(async () => (await import('/src/tray/tray.ts')).trayPieces().length === 0);

    await page.evaluate(() => window.__marxyHandle.frame().left.focusPanel());
    await page.keyboard.press('/');
    await page.waitForFunction(() => document.activeElement?.matches('input[data-marxy-left-field="filter"]'));
    await page.keyboard.type('another');
    await page.waitForFunction(() => document.querySelectorAll('.marxy-drawer .marxy-l-body .marxy-l-row.marxy-l-prow').length === 1);
    assert.deepEqual((await panelShape(page)).filter((s) => s.startsWith('n|')), [`n|${C}|2`]);
  });
});

test('a note on a fence a section repeats follows its own section when that section is moved last', async () => {
  const section = (name) => `## ${name}\n\n\`\`\`\ncode\n\`\`\`\n\n`;
  const D = '/r/d.md';
  const files = {
    [D]: `${section('A')}${section('B')}${section('C').trimEnd()}\n`,
    '/data/notes.json': `${JSON.stringify({ version: 1, files: { [D]: [{ l0: 4, l1: 5, key: '```', text: 'A closing fence' }] } })}\n`,
  };
  await withFrame({ files, open: [D], config: ON }, async (page) => {
    await page.waitForFunction(async (d) => (await import('/src/notes/store.ts')).notesFor(d).length === 1, D);
    // The Outline's own move: A down past B, then past C.
    const text = () => page.evaluate(() => new TextDecoder().decode(window.__marxyHandle.panes().focused.content.store().snapshot().buffer.bytes));
    await showPanel(page, 'outline');
    await goRow(page, 'h:a');
    await page.keyboard.press('Alt+ArrowDown');
    await page.waitForFunction(() => /## B[\s\S]*## A[\s\S]*## C/.test(new TextDecoder().decode(window.__marxyHandle.panes().focused.content.store().snapshot().buffer.bytes)));
    await page.waitForFunction(() => document.querySelector('.marxy-drawer .marxy-l-prow.marxy-l-cur')?.dataset.marxyLeftRow === 'h:a');
    await page.keyboard.press('Alt+ArrowDown');
    await page.waitForFunction(() => /## B[\s\S]*## C[\s\S]*## A/.test(new TextDecoder().decode(window.__marxyHandle.panes().focused.content.store().snapshot().buffer.bytes)));
    const moved = await text();
    assert.equal(moved.indexOf('## A') > moved.indexOf('## C'), true, 'A is last');
    const l0 = await page.evaluate(async (d) => (await import('/src/notes/store.ts')).notesFor(d)[0].l0, D);
    assert.equal(l0, moved.split('\n').lastIndexOf('```'), 'on the closing fence of A, now at the end');
  });
});
