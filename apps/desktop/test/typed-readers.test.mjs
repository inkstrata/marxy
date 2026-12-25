// What hands the reader the document's text reads it as they have it: text typed in Source and not yet folded into the
// store is in a comparison with an earlier copy, in what a kind copies, in the Line's line numbers, in the Clip panel's
// copies and in the patch of the unsaved changes; and Read as, which reads the file again, says why it will not.
// One test for each reader: type in Source with real keys, then use it. WebKit.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { drawerShows, showPanel } from './support/frame.mjs';
import { skip, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const WORD = 'zqxkeep';
const PAGE = '/r/a.md';
const LOG = '/r/CHANGELOG.md';
const SESSION = '/r/shell.session';
const OTHER = '/r/b.md';
const TWINS = '/r/twins.md';
const LONG = '/r/long.md';
const filler = (word) => Array.from({ length: 80 }, (_, i) => `${word} paragraph ${i}.`).join('\n\n');
const FILES = {
  [PAGE]: '# Alpha\n\nFirst page.\n',
  [OTHER]: '# Alpha\n\nAnother page.\n',
  [LOG]: '# Changelog\n\n## 1.0.0\n\n- the first one\n',
  [SESSION]: '$ ls\na b\n',
  [TWINS]: `# Log\n\n${filler('Top')}\n\n### Fixed\n\n- two\n\n## 1.0.0\n\n### Fixed\n\n- one\n\n## Older\n\n${filler('After')}\n`,
  [LONG]: `# Doc\n\n${filler('Alpha')}\n\n## Beta\n\n${filler('Beta')}\n`,
};

const run = (page, id) =>
  page.evaluate(async (command) => {
    const { buildAppContext } = await import('/src/selection/bind.ts');
    const handle = window.__marxyHandle;
    await handle.commands().find((c) => c.id === command).run(buildAppContext(handle));
  }, id);
const copied = (page) =>
  page.evaluate(() => {
    const call = window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').at(-1);
    return call ? new TextDecoder().decode(call.args[0].find((r) => r.type === 'public.utf8-plain-text').bytes) : null;
  });
const copiedHolds = (page, word) =>
  page.waitForFunction((w) => {
    const call = window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').at(-1);
    return !!call && new TextDecoder().decode(call.args[0].find((r) => r.type === 'public.utf8-plain-text').bytes).includes(w);
  }, word);
const notices = (page) => page.evaluate(() => [...document.querySelectorAll('#marxy-notices .marxy-notice')].map((n) => n.textContent).join('\n'));
/** A comparison is a scratch page: its text holds `word` on a line the diff marks. */
const diffShows = (page, word) => page.waitForFunction((w) => [...document.querySelectorAll('pre')].some((p) => p.textContent.includes(w)), word);

/** Source open in the focused pane, then `keys` pressed and `text` typed: not folded. */
async function typeInSource(page, app, text = WORD, keys = [`${app.mod}+End`]) {
  await page.keyboard.press(`${app.mod}+e`);
  await page.waitForFunction(() => document.querySelector('.cm-editor .cm-content'));
  await page.click('.cm-editor .cm-line >> nth=0');
  for (const key of keys) await page.keyboard.press(key);
  await page.keyboard.type(text);
  await page.waitForFunction(() => window.__marxyHandle.hasUnfoldedSource());
}

/** A kept copy of the page as it was: an edit saved, which keeps the bytes it replaced. Back in Read after. */
async function keptCopy(page, app) {
  await typeInSource(page, app, 'saved');
  await page.keyboard.press(`${app.mod}+s`);
  await page.waitForFunction(() => !window.__marxyHandle.hasUnfoldedSource() && !window.__marxyHandle.document().snapshot().dirty);
  await page.keyboard.press(`${app.mod}+e`);
  await page.waitForFunction(() => window.__marxyHandle.panes().focused.view.mode === 'rendered');
}

test('Versions compares a kept copy with the typing', async () => {
  await withApp({ files: FILES, open: [PAGE] }, async (page, app) => {
    await keptCopy(page, app);
    await typeInSource(page, app);
    await showPanel(page, 'versions');
    const row = '.marxy-drawer [data-marxy-left-row^="c:"]';
    await page.waitForSelector(row);
    await page.click(row, { button: 'right' });
    await page.getByRole('menuitem', { name: /compare/i }).click();
    await diffShows(page, WORD);
  });
});

test('the Line’s earlier copy compares with the typing', async () => {
  await withApp({ files: FILES, open: [PAGE] }, async (page, app) => {
    await keptCopy(page, app);
    await typeInSource(page, app);
    await page.keyboard.press(`${app.mod}+KeyK`);
    await page.keyboard.press(`${app.mod}+KeyA`);
    await page.keyboard.type('~The copy kept');
    await page.waitForFunction(() => document.querySelector('#marxy-palette')?.textContent.includes('The copy kept at'));
    await page.keyboard.press('Enter');
    await diffShows(page, WORD);
  });
});

test('a comparison of two files reads the typing', async () => {
  await withApp({ files: FILES, open: [PAGE] }, async (page, app) => {
    await typeInSource(page, app);
    await page.evaluate(async ([from, to]) => (await import('/src/commands/compare.ts')).compareTwoFiles(from, to), [OTHER, PAGE]);
    await diffShows(page, WORD);
  });
});

test('the patch of the unsaved changes holds the typing', async () => {
  await withApp({ files: FILES, open: [PAGE] }, async (page, app) => {
    await typeInSource(page, app);
    await page.evaluate(async () => (await import('/src/changes/page.ts')).openChangesPage(window.__marxyHandle, window.__marxyHandle.document()));
    await diffShows(page, WORD);
  });
});

test('Copy release notes copies the release typed in Source', async () => {
  await withApp({ files: FILES, open: [LOG] }, async (page, app) => {
    await typeInSource(page, app, `\n\n## 2.0.0\n\n${WORD}`, ['End']);
    await run(page, 'changelog.copy-release-notes');
    await copiedHolds(page, WORD);
    assert.match(await copied(page), /^## 2\.0\.0/);
  });
});

for (const [command, part] of [['terminal.copy-commands', 'commands'], ['terminal.copy-output', 'output']]) {
  test(`Copy ${part} takes the typed command`, async () => {
    await withApp({ files: FILES, open: [SESSION] }, async (page, app) => {
      await typeInSource(page, app, `$ echo ${WORD}cmd\n${WORD}out`);
      await run(page, command);
      await copiedHolds(page, part === 'commands' ? `${WORD}cmd` : `${WORD}out`);
    });
  });
}

test('the Line’s :N counts the lines the editor has and lands on one of the typed ones', async () => {
  await withApp({ files: FILES, open: [PAGE] }, async (page, app) => {
    // Three lines on disk; seven with the typing, the sixth being `two`.
    await typeInSource(page, app, `\none\ntwo\n${WORD}`);
    await page.keyboard.press(`${app.mod}+Home`);
    await page.keyboard.press(`${app.mod}+KeyK`);
    await page.keyboard.press(`${app.mod}+KeyA`);
    await page.keyboard.type(':6');
    await page.waitForFunction(() => document.querySelector('#marxy-palette')?.textContent.includes('Go to line 6'));
    await page.keyboard.press('Enter');
    await page.waitForFunction(async () => {
      const state = (await import('/src/source/editor.ts')).activeSourceEditor()?.view.state;
      return state?.doc.lineAt(state.selection.main.head).number === 6;
    });
  });
});

test('Read as bytes over typed Source says why it does not read the file again', async () => {
  await withApp({ files: FILES, open: [PAGE] }, async (page, app) => {
    await typeInSource(page, app);
    await page.evaluate(async (path) => {
      const { readAs } = await import('/src/read-as/ladder.ts');
      const { buildAppContext } = await import('/src/selection/bind.ts');
      await readAs(path, 'bytes', buildAppContext(window.__marxyHandle));
    }, PAGE);
    assert.match(await notices(page), /Save or undo the changes first/);
    assert.ok(await page.evaluate((w) => document.querySelector('.cm-editor .cm-content').textContent.includes(w), WORD), 'the typing stays');
  });
});

for (const [name, holds] of [['Copy the text as written', WORD], ['Copy it as Markdown', WORD]]) {
  test(`Clip: ${name} takes the typing, with the drawer already open`, async () => {
    await withApp({ files: FILES, open: [PAGE] }, async (page, app) => {
      await run(page, 'branch.clip');
      await drawerShows(page, 'clip');
      await typeInSource(page, app);
      await page.locator('.marxy-drawer .marxy-ditem', { hasText: name }).click();
      await copiedHolds(page, holds);
    });
  });
}

test('Clip opened over typed Source counts the bytes the editor has', async () => {
  await withApp({ files: FILES, open: [PAGE] }, async (page, app) => {
    await typeInSource(page, app);
    await run(page, 'branch.clip');
    await drawerShows(page, 'clip');
    const want = `${new TextEncoder().encode(FILES[PAGE] + WORD).length} bytes`;
    await page.waitForFunction((w) => [...document.querySelectorAll('.marxy-drawer .marxy-ditem')].some((b) => b.textContent.includes('Copy the text as written') && b.textContent.includes(w)), want);
  });
});

test('Clip: a section row copies the section it names after the page is scrolled past it', async () => {
  await withApp({ files: FILES, open: [LONG] }, async (page) => {
    await run(page, 'branch.clip');
    await drawerShows(page, 'clip');
    const row = page.locator('.marxy-drawer .marxy-ditem', { hasText: 'Copy it as Markdown' });
    await row.waitFor();
    const box = await page.locator('article#doc').boundingBox();
    await page.mouse.move(box.x + box.width / 2, 450);
    for (let i = 0; i < 60; i++) {
      await page.mouse.wheel(0, 600);
      const past = await page.evaluate(() => window.__marxyHandle.panes().focused.view.position().byteOffset > window.__marxyHandle.document().snapshot().buffer.text.indexOf('Beta paragraph 3.'));
      if (past) break;
    }
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.view.position().byteOffset > window.__marxyHandle.document().snapshot().buffer.text.indexOf('## Beta'));
    await row.click();
    await copiedHolds(page, 'Alpha paragraph 0.');
    assert.match(await copied(page), /^# Doc/);
  });
});

test('Clip: a section whose heading is gone from the typing says so and copies nothing', async () => {
  await withApp({ files: FILES, open: [PAGE] }, async (page, app) => {
    await run(page, 'branch.clip');
    await drawerShows(page, 'clip');
    const row = page.locator('.marxy-drawer .marxy-ditem', { hasText: 'Copy it as Markdown' });
    await page.keyboard.press(`${app.mod}+e`);
    await page.waitForFunction(() => document.querySelector('.cm-editor .cm-content'));
    await row.waitFor();
    // Not by a key in the page, after which the rows are drawn again without the section: they still name it.
    await page.evaluate(async () => {
      const { view } = (await import('/src/source/editor.ts')).activeSourceEditor();
      view.dispatch({ changes: { from: 0, to: 2, insert: 'Was ' }, userEvent: 'input.type' });
    });
    await page.waitForFunction(() => window.__marxyHandle.hasUnfoldedSource());
    await row.click();
    await page.waitForFunction(() => document.querySelector('#marxy-notices')?.textContent.includes('is gone or can’t be told apart'));
    assert.equal(await copied(page), null);
  });
});

test('Read this file as a kind over typed Source says why, and keeps no choice', async () => {
  await withApp({ files: FILES, open: [PAGE] }, async (page, app) => {
    await typeInSource(page, app);
    await run(page, 'kind.show-as.log');
    assert.match(await notices(page), /Save or undo the changes first/);
    assert.doesNotMatch(await notices(page), /shown as/);
    assert.deepEqual(await page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'writeFileAtomic' && String(c.args[0]).endsWith('kinds.json'))), []);
  });
});

/** Clip over the repeated headings, its rows naming the first `Fixed`, with Source open. Returns the Markdown row. */
async function namingFirstFixed(page, app) {
  await run(page, 'branch.clip');
  await drawerShows(page, 'clip');
  const row = page.locator('.marxy-drawer .marxy-ditem', { hasText: 'Copy it as Markdown' });
  await row.waitFor();
  // The first `Fixed` brought to the top of the page, and pressed, so the rows name it.
  const fixed = page.locator('article#doc h3').first();
  await page.evaluate(() => {
    const handle = window.__marxyHandle;
    handle.panes().focused.view.landOn(handle.document().snapshot().buffer.text.indexOf('### Fixed'));
  });
  await page.waitForFunction(() => {
    const handle = window.__marxyHandle;
    return handle.panes().focused.view.position().byteOffset === handle.document().snapshot().buffer.text.indexOf('### Fixed');
  });
  await fixed.click();
  const named = () => page.waitForFunction(() => document.querySelector('.marxy-drawer')?.textContent.includes('§ Fixed'));
  await named();
  await page.keyboard.press(`${app.mod}+e`);
  await page.waitForFunction(() => document.querySelector('.cm-editor .cm-content'));
  await named();
  return row;
}

/**
 * Each of `edits` replaces the first `find` with `insert`, or puts `insert` before or after it. Put in through the editor,
 * so no key redraws the rows.
 */
const typeAround = (page, edits) =>
  page.evaluate(async (list) => {
    const { view } = (await import('/src/source/editor.ts')).activeSourceEditor();
    const doc = view.state.doc.toString();
    view.dispatch({
      changes: list.map(({ find, insert, where }) => {
        const at = doc.indexOf(find);
        return { from: where === 'after' ? at + find.length : at, to: where === 'over' ? at + find.length : undefined, insert };
      }),
    });
  }, edits);

const LONG_TAIL = ` and ${'a long tail '.repeat(5)}`;

test('Clip: of headings that repeat, the row copies its own when Source is typed in above and below it', async () => {
  await withApp({ files: FILES, open: [TWINS] }, async (page, app) => {
    const row = await namingFirstFixed(page, app);
    // Typed above it, then under it, more than lies between the two.
    await typeAround(page, [{ find: '# Log', insert: 'Intro.\n\n', where: 'before' }, { find: '- two', insert: LONG_TAIL, where: 'after' }]);
    await row.click();
    await copiedHolds(page, 'a long tail');
    assert.match(await copied(page), /^### Fixed\n\n- two/);
  });
});

test('Clip: a release with its own same-named heading typed in below the named one leaves the row on its own', async () => {
  await withApp({ files: FILES, open: [TWINS] }, async (page, app) => {
    const row = await namingFirstFixed(page, app);
    await typeAround(page, [{ find: '- two\n\n', insert: '## 1.5.0\n\n### Fixed\n\n- between\n\n', where: 'after' }]);
    await row.click();
    await copiedHolds(page, '###');
    assert.match(await copied(page), /^### Fixed\n\n- two/);
  });
});

test('Clip: a named heading deleted while a same-named one remains says so and copies nothing', async () => {
  await withApp({ files: FILES, open: [TWINS] }, async (page, app) => {
    const row = await namingFirstFixed(page, app);
    await typeAround(page, [{ find: '### Fixed\n\n- two\n\n', insert: '', where: 'over' }]);
    await row.click();
    await page.waitForFunction(() => document.querySelector('#marxy-notices')?.textContent.includes('§ Fixed is gone or can’t be told apart'));
    assert.equal(await copied(page), null);
  });
});

test('Clip: a release added above and a long bullet under the named heading leave the row on its own', async () => {
  await withApp({ files: FILES, open: [TWINS] }, async (page, app) => {
    const row = await namingFirstFixed(page, app);
    await typeAround(page, [{ find: '### Fixed', insert: '## 3.0.0\n\n### Fixed\n\n- three\n\n', where: 'before' }, { find: '- two', insert: LONG_TAIL, where: 'after' }]);
    await row.click();
    await copiedHolds(page, '###');
    assert.match(await copied(page), /^### Fixed\n\n- two and a long tail/);
  });
});

test('Clip: a release cut above the named heading, with its own of the name, and another added at the end leave the row on its own', async () => {
  await withApp({ files: FILES, open: [TWINS] }, async (page, app) => {
    const row = await namingFirstFixed(page, app);
    // What stood first now stands second, under 2.0.0: the first `Fixed` of the file is a new one.
    await typeAround(page, [
      { find: '### Fixed', insert: '### Fixed\n\n- three\n\n## 2.0.0\n\n', where: 'before' },
      { find: 'After paragraph 79.', insert: '\n\n## 0.1.0\n\n### Fixed\n\n- none', where: 'after' },
    ]);
    await row.click();
    await copiedHolds(page, '###');
    assert.equal((await copied(page)).trimEnd(), '### Fixed\n\n- two');
  });
});

test('Always open this folder as a kind over typed Source says why, and writes no rule', async () => {
  await withApp({ files: FILES, open: [PAGE] }, async (page, app) => {
    await typeInSource(page, app);
    await run(page, 'kind.folder.log');
    assert.match(await notices(page), /Save or undo the changes first/);
    assert.deepEqual(await page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'writeFileAtomic' && !String(c.args[0]).startsWith('/data/')).map((c) => c.args[0])), [], 'no rule was written');
  });
});
