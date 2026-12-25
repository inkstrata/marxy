// In Source, what says where the reader is (the address in the pane head, the Outline's mark, the Clip drawer) names the section
// of the text on the reading line: after typing above it, a save, an undo and a change from disk. The page behind Source
// stays the older one until Read is shown, so none of them may ask it. A heading just typed is named once it is in the
// document. WebKit.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { showPanel } from './support/frame.mjs';
import { skip, until, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const PAGE = '/r/a.md';
const section = (i) => `## S${i}\n\n${Array.from({ length: 12 }, (_, j) => `S${i} line ${j}.`).join('\n\n')}\n`;
const DOC = `# Doc\n\n${Array.from({ length: 30 }, (_, i) => section(i)).join('\n')}`;

const crumbs = (page) => page.evaluate(() => [...document.querySelectorAll('[data-marxy-crumb="section"]')].map((c) => c.textContent));
/** Waits until the address is `want`, and fails with what it says instead. */
async function addressIs(page, want, when) {
  const same = ([want]) => [...document.querySelectorAll('[data-marxy-crumb="section"]')].map((c) => c.textContent).join(' > ') === want;
  await until(page, same, [want.join(' > ')], { timeout: 15_000 }).catch(() => {});
  assert.deepEqual(await crumbs(page), want, when);
}
/** The line `text` starts, on the reading line (40 per cent down the window), and held there: a reload puts the reader's own place back after it. */
const readAt = (page, text) =>
  page.evaluate(async (text) => {
    const { view } = (await import('/src/source/editor.ts')).activeSourceEditor();
    for (let held = 0; held < 12; ) {
      const line = view.lineBlockAt(view.state.doc.toString().indexOf(text));
      const off = line.top + line.height / 2 + view.documentTop - window.innerHeight * 0.4;
      held = Math.abs(off) < line.height / 2 ? held + 1 : 0;
      if (held === 0) view.scrollDOM.scrollTop += off;
      await new Promise(requestAnimationFrame);
    }
  }, text);
/** Types with real keys at the start of the line that `at` starts. */
async function typeAbove(page, at, text) {
  await page.evaluate(async (at) => {
    const { view } = (await import('/src/source/editor.ts')).activeSourceEditor();
    view.dispatch({ selection: { anchor: view.state.doc.toString().indexOf(at) }, scrollIntoView: true });
    view.focus();
  }, at);
  await page.keyboard.type(text);
}
const undo = (page) => page.evaluate(async () => (await import('/src/commands/edits.ts')).undoDocumentEdit());
const folded = (page) => until(page, () => !window.__marxyHandle.hasUnfoldedSource());

/** The page in Source, its reading line in S12. */
const inSource = (files, fn) =>
  withApp({ files, open: [PAGE], guard: true }, async (page, app) => {
    await page.keyboard.press(`${app.mod}+e`);
    await until(page, () => document.querySelector('.cm-editor .cm-content'));
    await readAt(page, 'S12 line 1.');
    await addressIs(page, ['Doc', 'S12'], 'as it opened');
    await fn(page, app);
  });

test('typed in above a heading: the address names the section on the reading line, before a save, after it and after an undo', async () => {
  await inSource({ [PAGE]: DOC }, async (page, app) => {
    await typeAbove(page, 'S9 line 3.', 'New words typed here.\n\n'.repeat(20));
    for (const n of [9, 10, 12]) {
      await readAt(page, `S${n} line 1.`);
      await addressIs(page, ['Doc', `S${n}`], `S${n}, typed and not saved`);
    }
    await page.keyboard.press(`${app.mod}+s`);
    await folded(page);
    for (const n of [9, 10, 12]) {
      await readAt(page, `S${n} line 1.`);
      await addressIs(page, ['Doc', `S${n}`], `S${n}, saved`);
    }
    await undo(page);
    await until(page, () => !window.__marxyHandle.document().snapshot().buffer.text.includes('New words'));
    await typeAbove(page, 'S2 line 3.', 'More of them.\n\n'.repeat(30));
    await undo(page);
    await undo(page);
    for (const n of [2, 10, 12]) {
      await readAt(page, `S${n} line 1.`);
      await addressIs(page, ['Doc', `S${n}`], `S${n}, undone`);
    }
  });
});

test('a heading typed in: its text is not called by the one above, and it is named once it is saved', async () => {
  await inSource({ [PAGE]: DOC }, async (page, app) => {
    await typeAbove(page, 'S9 line 3.', '## Fresh\n\nIts words.\n\n');
    await readAt(page, 'Its words.');
    await addressIs(page, ['Doc'], 'typed: not S9, and not named yet');
    await readAt(page, 'S10 line 1.');
    await addressIs(page, ['Doc', 'S10'], 'the next one');
    await page.keyboard.press(`${app.mod}+s`);
    await folded(page);
    await readAt(page, 'Its words.');
    await addressIs(page, ['Doc', 'Fresh'], 'saved');
    // The same place under another name.
    await typeAbove(page, 'Fresh', 'Re');
    await page.keyboard.press(`${app.mod}+s`);
    await folded(page);
    await addressIs(page, ['Doc', 'ReFresh'], 'renamed');
  });
});

test('a change from disk above: the address, the Outline’s mark and the Clip drawer name the section on the reading line', async () => {
  await inSource({ [PAGE]: DOC }, async (page) => {
    await page.evaluate(([path, text]) => window.__outside(path, text), [PAGE, DOC.replace('S2 line 2.', `${'Written by another.\n\n'.repeat(60)}S2 line 2.`)]);
    await until(page, async () => (await import('/src/source/editor.ts')).activeSourceEditor().docText().includes('Written by another'));
    for (const n of [2, 5, 12]) {
      await readAt(page, `S${n} line 1.`);
      await addressIs(page, ['Doc', `S${n}`], `S${n}`);
    }
    await showPanel(page, 'outline');
    await until(page, () => document.querySelector('.marxy-drawer .marxy-l-at')?.textContent.startsWith('S12'));
    await page.evaluate(async () => {
      const { buildAppContext } = await import('/src/selection/bind.ts');
      const handle = window.__marxyHandle;
      await handle.commands().find((c) => c.id === 'branch.clip').run(buildAppContext(handle));
    });
    await until(page, () => /§ S12(?!\d)/.test(document.querySelector('.marxy-drawer[data-marxy-branch="clip"]')?.textContent ?? ''));
  });
});

test('typed and not saved: the Outline’s mark is on the section on the reading line, and a sibling in the address goes to its own text', async () => {
  await inSource({ [PAGE]: DOC }, async (page) => {
    await typeAbove(page, 'S9 line 3.', 'New words typed here.\n\n'.repeat(20));
    await readAt(page, 'S10 line 1.');
    await addressIs(page, ['Doc', 'S10'], 'typed');
    await showPanel(page, 'outline');
    await until(page, () => document.querySelector('.marxy-drawer .marxy-l-at')?.textContent.startsWith('S10'));
    await page.locator('[data-marxy-crumb="section"]').last().click();
    await page.getByRole('menuitem', { name: /^S14/ }).click();
    await until(page, async () => {
      const { view } = (await import('/src/source/editor.ts')).activeSourceEditor();
      return view.state.doc.lineAt(view.state.selection.main.head).text === '## S14';
    });
  });
});
