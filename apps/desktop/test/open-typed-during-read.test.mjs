// Typing in the open document while another open is still reading: whichever entry started the open (a file opened, Read as's
// reread of the same file, the follow of an outside rename), its landing finds text typed since it began and asks as an open over
// unsaved edits asks, instead of tearing the page down over it. Dismiss keeps the typing; Save and open writes it first.
// The read is held by the test (the memory shell's `readFile` waits), the keys are real key presses in Source. WebKit.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const A = '/r/a.md';
const B = '/r/b.md';
const FILES = { [A]: '# Alpha\n\nFirst page.\n', [B]: '# Beta\n\nSecond page.\n' };
const WORD = 'zqxkeep';

/** The next read of `path` waits until `window.__release()`; later reads go through. */
const holdNextRead = (page, path) =>
  page.evaluate((p) => {
    const shell = window.__marxyHandle.shell;
    const read = shell.readFile.bind(shell);
    let release;
    const held = new Promise((r) => (release = r));
    window.__release = () => release();
    window.__held = false;
    let armed = true;
    shell.readFile = async (q, ...rest) => {
      if (armed && q === p) {
        armed = false;
        window.__held = true;
        await held;
      }
      return read(q, ...rest);
    };
  }, path);

/** Source open, the caret at the end of the first line, the word typed there and not folded. */
async function typeInSource(page, mod) {
  await page.keyboard.press(`${mod}+e`);
  await page.waitForFunction(() => document.querySelector('.cm-editor .cm-content'));
  await page.click('.cm-editor .cm-line >> nth=0');
  await page.keyboard.press('End');
  await page.keyboard.type(WORD);
  await page.waitForFunction((w) => document.querySelector('.cm-editor .cm-content')?.textContent.includes(w), WORD);
}

const buttons = (page) => page.evaluate(() => [...document.querySelectorAll('#marxy-notices .marxy-notice button')].map((b) => b.textContent));
const click = (page, label) => page.evaluate((l) => [...document.querySelectorAll('#marxy-notices .marxy-notice button')].find((b) => b.textContent === l)?.click(), label);
const pathNow = (page) => page.evaluate(() => window.__marxyHandle.currentPath());
const sourceText = (page) => page.evaluate(() => document.querySelector('.cm-editor .cm-content')?.textContent ?? '');

/** Starts `start` with the read of `held` waiting, types during it, lets the read finish and finds the question asked, the typing in place. */
async function typedDuring(page, mod, held, start) {
  await holdNextRead(page, held);
  await page.evaluate(start);
  await page.waitForFunction(() => window.__held === true);
  await typeInSource(page, mod);
  await page.evaluate(() => window.__release());
  await page.waitForFunction(() => [...document.querySelectorAll('#marxy-notices .marxy-notice button')].some((b) => b.textContent === 'Open without saving'));
  assert.deepEqual(await buttons(page), ['Save and open', 'Open without saving', 'Dismiss']);
  assert.ok((await sourceText(page)).includes(WORD), 'the typing is still in the editor');
}

test('a file opened, typed over while it is read: the question is asked and Dismiss keeps the typing', async () => {
  await withApp({ files: FILES, open: [A], guard: true, full: false }, async (page, app) => {
    await typedDuring(page, app.mod, B, () => void window.__marxyHandle.open('/r/b.md'));
    assert.equal(await pathNow(page), A);
    await click(page, 'Dismiss');
    await app.idle();
    assert.equal(await pathNow(page), A, 'the open did not land');
    assert.ok((await sourceText(page)).includes(WORD), 'the typing survived the dismissal');
  });
});

test('a file opened, typed over while it is read: Save and open writes the typing and then opens the file', async () => {
  await withApp({ files: FILES, open: [A], guard: true, full: false }, async (page, app) => {
    await typedDuring(page, app.mod, B, () => void window.__marxyHandle.open('/r/b.md'));
    await click(page, 'Save and open');
    await page.waitForFunction((p) => window.__marxyHandle.currentPath() === p, B);
    assert.ok((await app.fileText(A)).includes(WORD), 'the typing was written to the file it was typed in');
  });
});

test('Read as\'s reread of the open file, typed over while it is read: the question is asked and Dismiss keeps the typing', async () => {
  await withApp({ files: FILES, open: [A], guard: true, full: false }, async (page, app) => {
    // A reread asks past the settled, clean page and reads the file again: the entry finds nothing unsaved.
    await typedDuring(page, app.mod, A, () => void window.__marxyHandle.open('/r/a.md', { reread: true }));
    await click(page, 'Dismiss');
    await app.idle();
    assert.equal(await pathNow(page), A);
    assert.ok((await sourceText(page)).includes(WORD), 'the typing survived the reread');
  });
});

test('the follow of an outside rename, typed over while the new path is read: the question is asked and Dismiss keeps the typing', async () => {
  await withApp({ files: FILES, open: [A], guard: true, full: false }, async (page, app) => {
    const renamed = '/r/a-renamed.md';
    await page.evaluate(async ([to]) => {
      const shell = window.__marxyHandle.shell;
      await shell.writeFileAtomic(to, new TextEncoder().encode('# Alpha\n\nFirst page.\n'));
    }, [renamed]);
    await typedDuring(page, app.mod, renamed, () => {
      window.__marxyHandle.shell.emit([{ kind: 'renamed', path: '/r/a.md', to: '/r/a-renamed.md' }]);
    });
    await click(page, 'Dismiss');
    await app.idle();
    assert.ok((await sourceText(page)).includes(WORD), 'the typing survived the follow');
  });
});
