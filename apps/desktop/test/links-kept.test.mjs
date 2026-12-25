// A link in a page is Marxy's to follow, however it is pressed: a middle click does what Mod+click does, and no press, on
// any page, loads anything in the app's window or opens one at the app's address (names/kept.ts). Every link gives a
// link's menu, by the mouse and by the menu key, also those with no part of their own behind them: HTML's `<a>`, a
// footnote's number and its way back, a note's copy in the margin, a notebook's (selection/page-menu.ts). The menus of
// links written in Markdown are link-any-file.test.mjs's. The whole app over the memory shell.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { epub3Parts, epubZip } from '../../../packages/core/src/book/testing/samples.ts';
import { storedZip, wordParts } from '../../../packages/core/src/office/testing/samples.ts';
import { closeHarness } from './support/two-pane.mjs';
import { pathsShown, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
after(() => closeHarness());

const DOC = '/r/doc.md';
const OTHER = '/r/other.md';
const NOTEBOOK = '/r/tide.ipynb';
const BOOK = '/r/measure.epub';
const WORD = '/r/survey.docx';
const SESSION = '/s/session.jsonl';
const markdown = (...lines) => `${lines.join('\n\n')}\n`;
const notebook = {
  cells: [
    { cell_type: 'markdown', metadata: {}, source: ['A [link](other.md) and <a href="other.md#deep">one in HTML</a>.'] },
    { cell_type: 'code', metadata: {}, execution_count: 1, source: ['show()'], outputs: [{ output_type: 'display_data', metadata: {}, data: { 'text/html': ['<p><a href="https://example.org/table">a table</a></p>'] } }] },
  ],
  metadata: { language_info: { name: 'python' } },
  nbformat: 4,
  nbformat_minor: 5,
};
const word = () => {
  const parts = wordParts();
  parts['word/document.xml'] = '<?xml version="1.0"?><w:document xmlns:w="w" xmlns:r="r"><w:body><w:p><w:hyperlink r:id="rL"><w:r><w:t>beside</w:t></w:r></w:hyperlink></w:p></w:body></w:document>';
  parts['word/_rels/document.xml.rels'] = '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rL" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="other.md" TargetMode="External"/></Relationships>';
  return storedZip(parts);
};
const turn = (type, content, i) => JSON.stringify({ type, uuid: `u${i}`, parentUuid: i ? `u${i - 1}` : null, sessionId: 's', cwd: '/r', timestamp: `2026-10-12T10:0${i}:00.000Z`, message: { role: type, content } });
const FILES = {
  [DOC]: markdown(
    '# Doc',
    'A [link](other.md), [the site](https://example.org/x), [a scheme](foo:bar), [below](#below) and [out](../../etc/x.md).',
    'In HTML: <a href="other.md#deep">a <b>file</b></a>, <a href="https://example.org/html">the web</a> and <a href="#below">below</a>. It calls a note.[^n]',
    '## Below',
    'The end.',
    '[^n]: The note has [its own link](other.md?note).',
  ),
  [OTHER]: '# Other\n\n## Deep\n\nWords.\n',
  [NOTEBOOK]: JSON.stringify(notebook),
  [BOOK]: epubZip(epub3Parts()),
  [WORD]: word(),
  [SESSION]: `${[turn('user', 'Where is it?', 0), turn('assistant', [{ type: 'text', text: 'See [the plan](other.md) for it.' }], 1)].join('\n')}\n`,
};
const CONFIG = '[[kind]]\nglob = "/s/**"\nis = "transcript"\nread = true\n';
const MENU = '.marxy-verb-menu';

/** The app on `open`, wide enough for two columns, with every window it opens and every address it loads kept in `went`. */
const withApp = (open, fn, viewport = { width: 1800, height: 1000 }) =>
  withFrame({ files: FILES, open: [open], config: CONFIG, viewport }, async (page) => {
    const went = [];
    page.context().on('page', (p) => went.push(`a window at ${p.url()}`));
    page.on('framenavigated', (f) => f === page.mainFrame() && went.push(`loaded ${f.url()}`));
    // A press that got away would have left by the time the app has answered the next thing asked of it.
    await fn(page, async (what) => {
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50))));
      assert.deepEqual(went, [], what);
    });
  });

/** The link to `href` on the page itself, once it is drawn: not its copy in a margin note. */
const at = async (page, href) => {
  const link = page.locator('article:visible a[href]').and(page.locator(`[href="${href}"]`)).and(page.locator(':not(.marxy-note-margin *)')).first();
  await link.waitFor();
  return link;
};
const shows = (page, want) => page.waitForFunction((w) => JSON.stringify(window.__marxyHandle.panes().panes.map((p) => p.path())) === w, JSON.stringify(want));
const browsed = (page) => page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'openExternal').map((c) => c.args[0]));
const notices = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-notice .marxy-notice-text')].map((el) => el.textContent));
/** Back to `path` alone in the window. */
async function only(page, path) {
  await page.evaluate(async (p) => {
    const panes = window.__marxyHandle.panes();
    panes.focus(panes.panes[0]);
    if (panes.panes[1]) await panes.close(panes.panes[1]);
    if (panes.panes[0].path() !== p) await window.__marxyHandle.open(p);
  }, path);
  await shows(page, [path]);
}

test('a middle click on a link does what Mod+click does: a file opens in the other pane, the web in the browser', async () => {
  await withApp(DOC, async (page, stayed) => {
    await (await at(page, 'other.md')).click({ button: 'middle' });
    await shows(page, [DOC, OTHER]);
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().focused.slot), 0, 'the page pressed on keeps the focus');
    await stayed('a relative link');
    await only(page, DOC);
    // Selected text does not hold it back.
    await page.evaluate(() => getSelection().selectAllChildren(document.querySelector('article h1')));
    await (await at(page, 'other.md#deep')).click({ button: 'middle' });
    await shows(page, [DOC, OTHER]);
    await stayed('one written in HTML');
    await only(page, DOC);
    await (await at(page, 'https://example.org/x')).click({ button: 'middle' });
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'openExternal'));
    assert.deepEqual(await browsed(page), ['https://example.org/x']);
    for (const [href, says] of [['foo:bar', /scheme Marxy does not open/], ['../../etc/x.md', /outside/]]) {
      await (await at(page, href)).click({ button: 'middle' });
      await page.waitForFunction((s) => [...document.querySelectorAll('.marxy-notice .marxy-notice-text')].some((el) => new RegExp(s).test(el.textContent)), says.source);
    }
    await (await at(page, '#marxy-fn-1')).click({ button: 'middle' });
    await stayed('the web, a refused scheme, a link out of the folder and a footnote');
    assert.deepEqual(await pathsShown(page), [DOC]);
    assert.deepEqual(await browsed(page), ['https://example.org/x']);
  });
});

test('where two columns do not fit, a middle click says so, as Mod+click does', async () => {
  await withApp(DOC, async (page, stayed) => {
    await (await at(page, 'other.md')).click({ button: 'middle' });
    await page.waitForSelector('.marxy-notice .marxy-notice-text');
    assert.match((await notices(page)).join('\n'), /to show two documents side by side/);
    assert.deepEqual(await pathsShown(page), [DOC]);
    await stayed('a narrow window');
  }, { width: 900, height: 900 });
});

test('no press on a link takes the window away: Shift, Mod and Alt with a click, and Enter with each', async () => {
  await withApp(DOC, async (page, stayed) => {
    for (const modifiers of [['Shift'], ['ControlOrMeta'], ['ControlOrMeta', 'Shift'], ['Alt']]) {
      for (const href of ['other.md', 'other.md#deep', 'foo:bar', 'https://example.org/html', '#below']) {
        await only(page, DOC);
        await (await at(page, href)).click({ modifiers });
        await stayed(`${modifiers.join('+')}+click on ${href}`);
      }
    }
    for (const key of ['Enter', 'Shift+Enter', 'ControlOrMeta+Enter', 'Alt+Enter']) {
      for (const href of ['other.md', 'foo:bar', '#below']) {
        await only(page, DOC);
        await (await at(page, href)).evaluate((a) => a.focus());
        await page.keyboard.press(key);
        await stayed(`${key} on ${href}`);
      }
    }
  });
});

test('nor in a note beside its line, a notebook, a Word document, a book or a reply', async () => {
  await withApp(DOC, async (page, stayed) => {
    const note = page.locator('.marxy-note-margin a[href="other.md?note"]');
    await note.click({ button: 'middle' });
    await shows(page, [DOC, OTHER]);
    await stayed('a note in the margin');
    await only(page, NOTEBOOK);
    await (await at(page, 'other.md#deep')).click({ button: 'middle' });
    await shows(page, [NOTEBOOK, OTHER]);
    await stayed('a notebook');
    await only(page, WORD);
    await page.locator('.marxy-office a[href="other.md"]').click({ button: 'middle' });
    await shows(page, [OTHER]);
    await stayed('a Word document');
    await only(page, BOOK);
    await page.locator('.marxy-book a[href^="#bk"]').first().click({ button: 'middle' });
    await stayed('a book');
    await only(page, SESSION);
    await page.locator('.marxy-transcript a[href]').first().click({ button: 'middle' });
    await stayed('a reply');
    assert.deepEqual(await pathsShown(page), [SESSION], 'a link in a reply is not followed');
  });
});

test('a link is dragged with its own address or not at all, never with the app’s', async () => {
  await withApp(DOC, async (page) => {
    const dragged = async (href) => (await at(page, href)).evaluate((a) => {
      const data = new DataTransfer();
      data.setData('text/uri-list', a.href);
      return a.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: data }));
    });
    assert.deepEqual([await dragged('https://example.org/x'), await dragged('other.md'), await dragged('#below')], [true, false, false]);
    // A drag of selected text that begins on a link is the text's.
    const text = await (await at(page, 'other.md')).evaluate((a) => {
      const data = new DataTransfer();
      data.setData('text/plain', 'A link');
      return a.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: data }));
    });
    assert.equal(text, true);
  });
});

const menu = async (page) => {
  await page.waitForSelector(MENU);
  return page.evaluate((sel) => ({
    head: document.querySelector(`${sel} .marxy-verb-menu-head`)?.textContent,
    rows: [...document.querySelectorAll(`${sel} [role="menuitem"] .marxy-verb-menu-title`)].map((el) => el.textContent),
  }), MENU);
};
const shut = async (page) => {
  await page.keyboard.press('Escape');
  await page.waitForFunction((sel) => !document.querySelector(sel), MENU);
};
const run = (page, title) => page.locator(`${MENU} [role="menuitem"]`, { has: page.locator('.marxy-verb-menu-title', { hasText: new RegExp(`^${title}$`) }) }).click();
const copied = (page) => page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').map((c) => new TextDecoder().decode(c.args[0][0].bytes)).at(-1));

/** A link's menu: `head` over `first`, *Copy address* and, for a file, the file's rows; the same by the menu key and Shift+F10. */
async function givesMenu(page, link, { head, first, address, file }) {
  await link.evaluate((a) => a.scrollIntoView({ block: 'center' }));
  await page.evaluate(() => addEventListener('contextmenu', (e) => { window.__dbg = [e.clientX, e.clientY, e.target.outerHTML.slice(0, 200), getSelection().toString()]; }, { capture: true, once: true }));
  await link.click({ button: 'right' });
  const by = await menu(page);
  console.log(address, JSON.stringify(await page.evaluate(() => window.__dbg)), JSON.stringify(await link.evaluate((a) => [a.getBoundingClientRect(), a.parentElement.getBoundingClientRect(), a.isConnected])), by.head);
  assert.deepEqual([by.head, by.rows[0], by.rows.includes('Copy address'), by.rows.includes('Open beside'), by.rows.at(-1)], [head, first, true, file, 'All actions…'], `${address}: ${by.rows}`);
  await run(page, 'Copy address');
  await page.waitForFunction((a) => window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').some((c) => new TextDecoder().decode(c.args[0][0].bytes) === a), address);
  assert.equal(await copied(page), address);
  for (const key of ['ContextMenu', 'Shift+F10']) {
    await link.evaluate((a) => a.focus());
    await page.keyboard.press(key);
    assert.deepEqual(await menu(page), by, `${key} on ${address}`);
    await shut(page);
  }
}

test('a link written in HTML, a footnote’s number, its way back and a note’s copy in the margin each give a link’s menu', async () => {
  await withApp(DOC, async (page, stayed) => {
    await page.waitForFunction((p) => window.__marxyHandle.index.entries().some((e) => e.path === p), OTHER);
    const file = { head: 'other.md', first: 'Go', file: true };
    await givesMenu(page, await at(page, 'other.md#deep'), { ...file, address: 'other.md#deep' });
    await givesMenu(page, await at(page, 'https://example.org/html'), { head: 'example.org', first: 'Open in the browser', address: 'https://example.org/html', file: false });
    await givesMenu(page, await at(page, '#marxy-fn-1'), { head: 'Note 1', first: 'Go', address: '#marxy-fn-1', file: false });
    await givesMenu(page, await at(page, '#marxy-fnref-1'), { head: 'Back to the text', first: 'Go', address: '#marxy-fnref-1', file: false });
    const copy = await page.waitForSelector('.marxy-note-margin a[href="other.md?note"]');
    await givesMenu(page, copy, { ...file, address: 'other.md?note' });
    assert.deepEqual(await pathsShown(page), [DOC], 'and nothing was followed');
    // Go and the browser's row follow it.
    await (await at(page, 'https://example.org/html')).click({ button: 'right' });
    await menu(page);
    await run(page, 'Open in the browser');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'openExternal'));
    assert.deepEqual(await browsed(page), ['https://example.org/html']);
    await copy.click({ button: 'right' });
    await menu(page);
    await run(page, 'Go');
    await shows(page, [OTHER]);
    await stayed('Go');
  });
});

test('a link in a notebook gives a link’s menu, in its text and in what a cell drew', async () => {
  await withApp(NOTEBOOK, async (page, stayed) => {
    await page.waitForFunction((p) => window.__marxyHandle.index.entries().some((e) => e.path === p), OTHER);
    await givesMenu(page, await at(page, 'other.md'), { head: 'other.md', first: 'Go', address: 'other.md', file: true });
    await givesMenu(page, await at(page, 'https://example.org/table'), { head: 'example.org', first: 'Open in the browser', address: 'https://example.org/table', file: false });
    await (await at(page, 'other.md#deep')).click({ button: 'right' });
    await menu(page);
    await run(page, 'Go');
    await shows(page, [OTHER]);
    await stayed('Go');
  });
});

test('the menu key asks about the link that has the focus, and about the cursor’s part once the cursor has moved on', async () => {
  await withApp(DOC, async (page) => {
    await page.click('article h2');
    await (await at(page, 'other.md')).evaluate((a) => a.focus());
    await page.keyboard.press('ContextMenu');
    assert.deepEqual([(await menu(page)).head, (await menu(page)).rows[0]], ['other.md', 'Go']);
    await shut(page);
    await page.keyboard.press('j');
    await page.keyboard.press('ContextMenu');
    const { rows } = await menu(page);
    assert.ok(!rows.includes('Copy address') && rows.includes('Edit'), String(rows));
    await shut(page);
    await page.keyboard.press('Enter');
    await page.waitForSelector(MENU);
    assert.deepEqual(await pathsShown(page), [DOC], 'nor does Enter follow it');
  });
});
