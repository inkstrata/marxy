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
const zip = () => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0, 0, 0]), Buffer.alloc(120, 7)]);
const FILES = {
  // A zip, which is what a Sketch file is.
  '/r/design/logo.sketch': zip(),
  // A zip under a name that is no zip's: the name and the bytes disagree.
  '/r/vm/zipped.vmdk': zip(),
  '/r/keys/deck.key': zip(),
  '/r/maps/city.gpkg': Buffer.concat([Buffer.from('SQLite format 3\0', 'latin1'), Buffer.alloc(100, 0)]),
  // A DER private key under a name the registry treats as a secret and the table also knows as Keynote.
  '/r/keys/server.key': Buffer.from([0x30, 0x82, 0x04, 0xa4, 0x02, 0x01, 0x00, 0x02, 0x82, 0x01, 0x01, 0x00, 0xb3, 0x81, 0xff, ...Array(30).fill(0xfe)]),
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

test('a zip named like a disk image is a disagreement, not a guess; a key name is a key, not Keynote', async () => {
  await withFrame({ files: FILES, open: ['/r/vm/zipped.vmdk'] }, async (page) => {
    await page.waitForSelector('.marxy-fcard');
    assert.equal(await verdict(page), 'Zip archive · its name says .vmdk, its bytes say zip archive');
    await open(page, '/r/keys/server.key');
    assert.equal(await verdict(page), 'Probably a private key · from its name');
    await page.click('.marxy-fcard-disclose summary');
    assert.doesNotMatch(await page.innerText('.marxy-fcard'), /Keynote/);
  });
});

test('text under a name the table knows is read as text, with no card', async () => {
  await withFrame({ files: FILES, open: ['/r/lab/notes.dmp'] }, async (page) => {
    await page.waitForFunction(() => document.querySelector('.marxy-tabbar .marxy-tab[aria-selected="true"]')?.textContent?.includes('notes.dmp'));
    assert.equal(await page.$('.marxy-fcard'), null);
  });
});

test('a Keynote deck under .key and a SQLite file under .gpkg are guessed from the name', async () => {
  await withFrame({ files: FILES, open: ['/r/keys/deck.key'] }, async (page) => {
    await page.waitForSelector('.marxy-fcard');
    assert.equal(await verdict(page), 'Probably a Keynote presentation · from its name');
    await open(page, '/r/maps/city.gpkg');
    assert.equal(await verdict(page), 'Probably a GeoPackage · from its name');
  });
});
