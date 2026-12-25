// Typing in the open document while another open is still reading: whichever entry started the open (a file opened, Read as's
// reread of the same file, the follow of an outside rename), its landing finds text typed since it began and does not tear the page
// down over it. An open asks, inside the same open, as an open over unsaved edits asks (Dismiss keeps the typing; Save and open
// writes it first; the open's `onLanded` waits for the answer), and typing after the answer, during the read that follows it, is
// asked about again. The follow of a rename keeps the typing under the new name.
// The read is held by the test (the memory shell's `readFile` waits), the keys are real key presses in Source, which is opened
// before the read is held so the typing is the only thing that changes while it waits. WebKit.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const A = '/r/a.md';
const B = '/r/b.md';
const FILES = { [A]: '# Alpha\n\nFirst page.\n', [B]: '# Beta\n\nSecond page.\n' };
const WORD = 'zqxkeep';

/** The next `method` call of the shell for `path` (its first argument, or in its first argument's list) waits until `window.__release()`; later calls go through. */
const holdNext = (page, method, path) =>
  page.evaluate(([m, p]) => {
    const shell = window.__marxyHandle.shell;
    const real = shell[m].bind(shell);
    let release;
    const held = new Promise((r) => (release = r));
    window.__release = () => release();
    window.__held = false;
    let armed = true;
    shell[m] = async (q, ...rest) => {
      if (armed && (q === p || (Array.isArray(q) && q.includes(p)))) {
        armed = false;
        window.__held = true;
        await held;
      }
      return real(q, ...rest);
    };
  }, [method, path]);
const holdNextRead = (page, path) => holdNext(page, 'readFile', path);

/** Source open and the caret at the end of the first line, nothing typed. */
async function openSource(page, mod) {
  await page.keyboard.press(`${mod}+e`);
  await page.waitForFunction(() => document.querySelector('.cm-editor .cm-content'));
  await page.click('.cm-editor .cm-line >> nth=0');
  await page.keyboard.press('End');
}

/** The word typed at the caret and not folded into the store. */
async function typeWord(page) {
  await page.keyboard.type(WORD);
  await page.waitForFunction((w) => document.querySelector('.cm-editor .cm-content')?.textContent.includes(w), WORD);
}

const buttons = (page) => page.evaluate(() => [...document.querySelectorAll('#marxy-notices .marxy-notice button')].map((b) => b.textContent));
const click = (page, label) => page.evaluate((l) => [...document.querySelectorAll('#marxy-notices .marxy-notice button')].find((b) => b.textContent === l)?.click(), label);
const pathNow = (page) => page.evaluate(() => window.__marxyHandle.currentPath());
const sourceText = (page) => page.evaluate(() => document.querySelector('.cm-editor .cm-content')?.textContent ?? '');

/** Source open; then `start` with `hold` (the shell method and path) waiting, typing during it, the wait ended: the typing is in the editor and nothing replaced it. */
async function typedDuring(page, mod, hold, start) {
  await openSource(page, mod);
  await holdNext(page, hold[0], hold[1]);
  await page.evaluate(start);
  await page.waitForFunction(() => window.__held === true);
  await typeWord(page);
  await page.evaluate(() => window.__release());
}

/** As `typedDuring`, and the question is asked with the typing still in the editor. */
async function askedAfterTyping(page, mod, hold, start) {
  await typedDuring(page, mod, hold, start);
  await page.waitForFunction(() => [...document.querySelectorAll('#marxy-notices .marxy-notice button')].some((b) => b.textContent === 'Open without saving'));
  assert.deepEqual(await buttons(page), ['Save and open', 'Open without saving', 'Dismiss']);
  assert.ok((await sourceText(page)).includes(WORD), 'the typing is still in the editor');
}

/** What `open` reports to its caller, as `window.__landed` counts it. */
const OPEN_B = () => {
  window.__landed = 0;
  void window.__marxyHandle.open('/r/b.md', { onLanded: () => void window.__landed++ });
};
const landed = (page) => page.evaluate(() => window.__landed);

test('a file opened, typed over while it is read: the question is asked, Dismiss keeps the typing and the open never lands', async () => {
  await withApp({ files: FILES, open: [A], guard: true, full: false }, async (page, app) => {
    await askedAfterTyping(page, app.mod, ['readFile', B], OPEN_B);
    assert.equal(await pathNow(page), A);
    assert.equal(await landed(page), 0, 'the open has not landed while the question stands');
    await click(page, 'Dismiss');
    await app.idle();
    assert.equal(await pathNow(page), A, 'the open did not land');
    assert.equal(await landed(page), 0, 'Dismiss is not a landing');
    assert.ok((await sourceText(page)).includes(WORD), 'the typing survived the dismissal');
  });
});

test('a file opened, typed over while it is read: Save and open writes the typing, opens the file and lands the open once', async () => {
  await withApp({ files: FILES, open: [A], guard: true, full: false }, async (page, app) => {
    await askedAfterTyping(page, app.mod, ['readFile', B], OPEN_B);
    assert.equal(await landed(page), 0);
    await click(page, 'Save and open');
    await page.waitForFunction((p) => window.__marxyHandle.currentPath() === p, B);
    await page.waitForFunction(() => window.__landed > 0);
    await app.idle();
    assert.equal(await landed(page), 1, 'the answer lands the same open, once');
    assert.ok((await app.fileText(A)).includes(WORD), 'the typing was written to the file it was typed in');
  });
});

test('a file opened, typed over while it is read: Open without saving opens the file and lands the open once', async () => {
  await withApp({ files: FILES, open: [A], guard: true, full: false }, async (page, app) => {
    await askedAfterTyping(page, app.mod, ['readFile', B], OPEN_B);
    await click(page, 'Open without saving');
    await page.waitForFunction((p) => window.__marxyHandle.currentPath() === p, B);
    await page.waitForFunction(() => window.__landed > 0);
    await app.idle();
    assert.equal(await landed(page), 1);
    assert.ok(!(await app.fileText(A)).includes(WORD), 'nothing was written to the file it was typed in');
  });
});

const LATE = 'wvlate';

/** After the question, `answer` with the next read of `path` held; more typing during that read; the read let go: the question is asked again with both typings kept. */
async function typedAfterAnswer(page, path, answer) {
  await holdNextRead(page, path);
  await click(page, answer);
  await page.waitForFunction(() => window.__held === true);
  await page.keyboard.type(LATE);
  await page.waitForFunction((w) => document.querySelector('.cm-editor .cm-content')?.textContent.includes(w), LATE);
  await page.evaluate(() => window.__release());
  await page.waitForFunction(() => [...document.querySelectorAll('#marxy-notices .marxy-notice button')].some((b) => b.textContent === 'Open without saving'));
  assert.equal(await pathNow(page), A, 'the open did not land over the late typing');
  assert.ok((await sourceText(page)).includes(LATE), 'the typing after the answer is still in the editor');
}

test('Open without saving, then typed over again while the file is read: the question is asked again and Dismiss keeps the typing', async () => {
  await withApp({ files: FILES, open: [A], guard: true, full: false }, async (page, app) => {
    await askedAfterTyping(page, app.mod, ['readFile', B], OPEN_B);
    await typedAfterAnswer(page, B, 'Open without saving');
    assert.equal(await landed(page), 0, 'the open has not landed while the second question stands');
    await click(page, 'Dismiss');
    await app.idle();
    assert.equal(await pathNow(page), A, 'the open did not land');
    assert.equal(await landed(page), 0);
    assert.ok((await sourceText(page)).includes(LATE), 'the late typing survived');
  });
});

test('Save and open, then typed over again while the file is read: the question is asked again, and Open without saving lands the open once', async () => {
  await withApp({ files: FILES, open: [A], guard: true, full: false }, async (page, app) => {
    await askedAfterTyping(page, app.mod, ['readFile', B], OPEN_B);
    await typedAfterAnswer(page, B, 'Save and open');
    assert.ok((await app.fileText(A)).includes(WORD), 'the first typing was written');
    assert.ok(!(await app.fileText(A)).includes(LATE), 'the late typing was not written unasked');
    await click(page, 'Open without saving');
    await page.waitForFunction((p) => window.__marxyHandle.currentPath() === p, B);
    await page.waitForFunction(() => window.__landed > 0);
    await app.idle();
    assert.equal(await landed(page), 1, 'one open, landed once');
  });
});

test('Read as\'s reread of the open file, typed over while it is read: the question is asked and Dismiss keeps the typing', async () => {
  await withApp({ files: FILES, open: [A], guard: true, full: false }, async (page, app) => {
    // A reread asks past the settled, clean page and reads the file again: the entry finds nothing unsaved.
    await askedAfterTyping(page, app.mod, ['readFile', A], () => void window.__marxyHandle.open('/r/a.md', { reread: true }));
    await click(page, 'Dismiss');
    await app.idle();
    assert.equal(await pathNow(page), A);
    assert.ok((await sourceText(page)).includes(WORD), 'the typing survived the reread');
  });
});

test('a file shown by a viewer, typed over while it is detected: the question is asked and Dismiss keeps the typing', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64').toString('latin1');
  await withApp({ files: { ...FILES, '/r/dot.png': png }, open: [A], guard: true, full: false }, async (page, app) => {
    await askedAfterTyping(page, app.mod, ['detectFiles', '/r/dot.png'], () => void window.__marxyHandle.open('/r/dot.png'));
    assert.equal(await pathNow(page), A);
    await click(page, 'Dismiss');
    await app.idle();
    assert.equal(await pathNow(page), A, 'the viewer did not replace the page');
    assert.ok((await sourceText(page)).includes(WORD), 'the typing survived the dismissal');
  });
});

test('the follow of an outside rename, typed over while the new path is read: nothing is asked, the typing is kept under the new name', async () => {
  await withApp({ files: FILES, open: [A], guard: true, full: false }, async (page, app) => {
    const renamed = '/r/a-renamed.md';
    await page.evaluate(async ([to]) => {
      await window.__marxyHandle.shell.writeFileAtomic(to, new TextEncoder().encode('# Alpha\n\nFirst page.\n'));
    }, [renamed]);
    await typedDuring(page, app.mod, ['readFile', renamed], () => {
      window.__marxyHandle.shell.remove('/r/a.md');
      window.__marxyHandle.shell.emit([{ kind: 'renamed', path: '/r/a.md', to: '/r/a-renamed.md' }]);
    });
    await page.waitForFunction((p) => window.__marxyHandle.currentPath() === p, renamed);
    await app.idle();
    assert.deepEqual(await buttons(page), [], 'a rename keeps the typing, it does not ask');
    assert.ok((await sourceText(page)).includes(WORD), 'the typing is still in the editor');
    // The document is the renamed file now, still unsaved: a save writes it there and not under the old name.
    await page.keyboard.press(`${app.mod}+s`);
    await page.waitForFunction(async ([p, w]) => (await window.__marxyHandle.shell.readFile(p).then((b) => new TextDecoder().decode(b))).includes(w), [renamed, WORD]);
    assert.equal(await page.evaluate((p) => window.__marxyHandle.shell.exists(p), A), false, 'the old name was not written again');
  });
});
