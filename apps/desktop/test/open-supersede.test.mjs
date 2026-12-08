// An open that the reader has already asked past is given up, a repeat open of the settled clean file reads nothing,
// and a file rewritten while its open was still making the page is read again once the watch is up.
// startApp and the memory shell, in WebKit. The shell's read is wrapped in the page so that "the newer request arrives
// while the older one is being read" and "the file is rewritten after it was read" are exact moments, not races.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip, until, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const bigText = () => {
  let t = '# Big\n\n';
  for (let i = 0; t.length < 700_000; i++) t += `- item ${i} with *em* and [l](https://example.test/${i})  \n  second line\n\n`;
  return t;
};
const BIG = bigText();
const FILES = {
  '/r/home.md': '# Home\n\nStart here.\n',
  '/r/big.md': BIG,
  '/r/small.md': '# Small\n\nA short one.\n',
  '/r/note.md': '# Note\n\nThe same file, asked for again.\n',
  '/r/edit.md': '# Version one\n\nThe first text.\n',
};

const heading = (page) => page.evaluate(() => document.querySelector('.marxy-article h1')?.textContent ?? null);
const readsOf = (page, path) => page.evaluate((p) => window.__marxyHandle.shell.calls.filter((c) => c.method === 'readFile' && c.args[0] === p).length, path);
const fileReadMarks = (page) => page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'mark' && c.args[0] === 'file_read').map((c) => String(c.args[2])));

test('an open asked past while it is read stops, and the page shows the newer file', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await page.evaluate(() => {
      const h = window.__marxyHandle;
      const read = h.shell.readFile.bind(h.shell);
      let asked = false;
      h.shell.readFile = async (path) => {
        const bytes = await read(path);
        if (path === '/r/big.md' && !asked) {
          asked = true;
          window.__second = h.open('/r/small.md');
        }
        return bytes;
      };
    });
    await page.evaluate(async () => {
      await window.__marxyHandle.open('/r/big.md');
      await window.__second;
    });
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Small');
    const marks = await fileReadMarks(page);
    assert.ok(!marks.some((m) => m.includes(`bytes=${Buffer.byteLength(BIG)}`)), `the big file was parsed and shown anyway: ${marks.join(' ')}`);
    assert.deepEqual((await app.sees()).notices, [], 'no failure is shown for the open that was given up');
    // The file that was given up opens in full when it is asked for next.
    await page.evaluate(() => window.__marxyHandle.open('/r/big.md'));
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Big');
  });
});

test('an open still waiting behind another is dropped when a newer one is asked for', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page) => {
    await page.evaluate(async () => {
      const h = window.__marxyHandle;
      await Promise.all([h.open('/r/big.md'), h.open('/r/small.md')]);
    });
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Small');
    assert.equal(await readsOf(page, '/r/big.md'), 0, 'the file the reader never saw is not read');
  });
});

test('the file already open, settled and clean, is not read again when asked for again', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.open('/r/note.md'));
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Note');
    const reads = await readsOf(page, '/r/note.md');
    const marks = (await fileReadMarks(page)).length;
    await page.evaluate(() => window.__marxyHandle.open('/r/note.md'));
    assert.equal(await readsOf(page, '/r/note.md'), reads, 'no second read');
    assert.equal((await fileReadMarks(page)).length, marks, 'no second open was made');
    assert.equal(await heading(page), 'Note');
    // Asked to read it again (a choice that changes how it is read), it is read again.
    await page.evaluate(() => window.__marxyHandle.open('/r/note.md', { reread: true }));
    assert.equal(await readsOf(page, '/r/note.md'), reads + 1, 'read again when asked to');
  });
});

test('a file rewritten while its open was making the page shows the new text once the watch is up', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page) => {
    await page.evaluate(() => {
      const h = window.__marxyHandle;
      const read = h.shell.readFile.bind(h.shell);
      let rewritten = false;
      h.shell.readFile = async (path) => {
        const bytes = await read(path);
        if (path === '/r/edit.md' && !rewritten) {
          rewritten = true;
          h.shell.plant('/r/edit.md', new TextEncoder().encode('# Version two\n\nThe second text, a little longer than the first.\n'));
        }
        return bytes;
      };
    });
    await page.evaluate(() => window.__marxyHandle.open('/r/edit.md'));
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Version two', undefined, { timeout: 15_000 });
  });
});
