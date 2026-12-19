// A file the registry has no row for and whose bytes name no kind: the file card leads with a guess from the name, and says
// that is where it came from; a name several formats share says "one of" and lists them; bytes outrank the name. Playwright WebKit.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

// Bytes that are no text and match no signature.
const opaque = (n = 64) => Buffer.from(Array.from({ length: n }, (_, i) => (i % 5 === 0 ? 0 : 0x80 + (i % 40))));
const FILES = {
  '/r/design/logo.sketch': opaque(),
  '/r/vm/disk.vmdk': opaque(),
  '/r/mail/winmail.dat': opaque(),
  '/r/lab/weird.zzqq': opaque(),
  // A PNG signature under a name the table knows: the bytes win.
  '/r/lab/really-a-picture.sketch': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]),
  // Text under a name the table knows is read as text, never carded.
  '/r/lab/notes.dmp': Buffer.from('just some words\n'),
};

const open = async (page, path) => {
  await page.evaluate((p) => window.__marxyHandle.open(p), path);
  await page.waitForFunction((n) => document.querySelector('.marxy-fcard-name')?.textContent === n, path.slice(path.lastIndexOf('/') + 1));
};
const verdict = (page) => page.textContent('.marxy-fcard-verdict');

test('a name the table knows is a guess, said as one, with where it came from', async () => {
  await withFrame({ files: FILES, open: ['/r/design/logo.sketch'] }, async (page) => {
    await page.waitForSelector('.marxy-fcard');
    assert.equal(await verdict(page), 'Probably a Sketch design file · from its name');
    await page.click('.marxy-fcard-disclose summary');
    assert.match(await page.innerText('.marxy-fcard-disclose'), /usually means a Sketch design file, opened with Sketch/);
    await open(page, '/r/vm/disk.vmdk');
    assert.equal(await verdict(page), 'Probably a VMware virtual disk · from its name');
  });
});

test('a name several formats share says one of, and lists them', async () => {
  await withFrame({ files: FILES, open: ['/r/mail/winmail.dat'] }, async (page) => {
    await page.waitForSelector('.marxy-fcard');
    assert.equal(await verdict(page), 'One of several kinds · from its name, which several formats share');
    await page.click('.marxy-fcard-disclose summary');
    const why = await page.innerText('.marxy-fcard-disclose');
    assert.match(why, /\.dat, which more than one format uses/);
    assert.match(why, /Windows registry hive/);
    assert.match(why, /Video CD movie track/);
  });
});

test('a name nobody knows stays unknown, and the bytes outrank a known name', async () => {
  await withFrame({ files: FILES, open: ['/r/lab/weird.zzqq'] }, async (page) => {
    await page.waitForSelector('.marxy-fcard');
    assert.match(await verdict(page), /^Unknown kind/);
    await open(page, '/r/lab/really-a-picture.sketch');
    assert.doesNotMatch(await verdict(page), /Sketch|Probably/);
  });
});
