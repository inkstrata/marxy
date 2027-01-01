// What the file card, the Reading card and the Facts card say of a file they have no page for, or draw beside a page:
// one verdict line with its source, the reasons behind Why?, the first bytes in their one row, and "not text" said only of
// a file that is not text. The files are the demo's and a few constructed heads. Playwright WebKit.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { cardText, panelHero, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const demo = join(fileURLToPath(new URL('../../../', import.meta.url)), 'fixtures', 'demo');
const FILES = {
  '/r/README.md': '# Here\n\nA page.\n',
  '/r/cache/index.tmk': readFileSync(join(demo, 'cache', 'index.tmk')),
  // WebAssembly's header under a name nothing reads: the bytes name the kind.
  '/r/lab/module.xyz': Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x07, 0x01, 0x60, 0x02, 0x7f, 0x7f, 0x01, 0x7f]),
  '/r/lab/module.wasm': Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x07, 0x01, 0x60, 0x02, 0x7f, 0x7f, 0x01, 0x7f]),
  // A zip under a picture's name, and a WebP under another picture's name.
  '/r/lab/notes.png': Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0, 0, 0]), Buffer.alloc(120, 7)]),
  '/r/lab/report.pdf': Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0, 0, 0]), Buffer.alloc(120, 7)]),
  '/r/lab/fake.jpg': Buffer.concat([Buffer.from('MZ\x90\x00\x03\x00\x00\x00', 'latin1'), Buffer.alloc(200, 1)]),
  '/r/lab/photo.png': readFileSync(join(demo, 'images', 'ferry.webp')),
  '/r/fonts/TidemarkSans-Regular.ttf': readFileSync(join(demo, 'fonts', 'TidemarkSans-Regular.ttf')),
  '/r/images/ferry.webp': readFileSync(join(demo, 'images', 'ferry.webp')),
  // Files whose name says a kind the app reads, and whose bytes it cannot read as one.
  '/r/lab/letter.rtf': 'just plain words, not rtf\n',
  '/r/lab/site.crt': '-----BEGIN CERTIFICATE-----\nnot base64 at all !!\n-----END CERTIFICATE-----\n',
  '/r/lab/site.der': Buffer.from([7, 0, 1, 2, 3, 4, 0, 0, 9]),
  '/r/downloads/IMG_2231': readFileSync(join(demo, 'downloads', 'IMG_2231')),
};

const open = async (page, path) => {
  await page.evaluate((p) => window.__marxyHandle.open(p), path);
  await page.waitForFunction((n) => document.querySelector('.marxy-fcard-name, .marxy-drawer .marxy-l-subject')?.textContent === n, path.slice(path.lastIndexOf('/') + 1));
};
/** As `open`, for a file that must end as a card: the panel beside it may name the file before the card is drawn. */
const openCard = async (page, path) => {
  await page.evaluate((p) => window.__marxyHandle.open(p), path);
  await page.waitForFunction((n) => document.querySelector('.marxy-fcard-name')?.textContent === n, path.slice(path.lastIndexOf('/') + 1));
};
const verdict = (page) => page.textContent('.marxy-fcard-verdict');
const shut = (page) => page.$eval('.marxy-fcard-disclose', (d) => !d.open);

test('a file nothing names: Unknown kind and what decided, the reasons behind Why?, the encoding row gone', async () => {
  await withFrame({ files: FILES, open: ['/r/cache/index.tmk'] }, async (page) => {
    await page.waitForSelector('.marxy-fcard');
    assert.equal(await verdict(page), 'Unknown kind · not text, and nothing in its name or first bytes says more');
    assert.equal(await page.textContent('.marxy-fcard-say'), 'Marxy has no reading for it.');
    assert.ok(await shut(page), 'the reasons start folded');
    const rows = await page.$$eval('.marxy-fcard-facts .marxy-fact', (r) => r.map((e) => e.children[0].textContent));
    assert.deepEqual(rows.slice(0, 2), ['size', 'first bytes'], 'no kind, why or encoding row');
    assert.ok(!rows.includes('encoding') && !rows.includes('why') && !rows.includes('kind'));
    const text = await page.innerText('.marxy-fcard');
    assert.doesNotMatch(text, /outside printable|NUL|match no format/, 'no counts before Why?');
    assert.equal((text.match(/54 4D 4B 31/g) ?? []).length, 1, 'the hex is said once');
    await page.click('.marxy-fcard-disclose summary');
    const why = await page.innerText('.marxy-fcard-disclose');
    assert.match(why, /Its first bytes match no format Marxy knows\./);
    assert.match(why, /It is not text: its first 4 KB hold bytes that text never does\./);
    assert.match(why, /Marxy only reads it\. The bytes beside it are exactly what is on disk\.$/);
  });
});

test('a file whose bytes name it: the kind from its first bytes, said so', async () => {
  await withFrame({ files: FILES, open: ['/r/lab/module.xyz'] }, async (page) => {
    await page.waitForSelector('.marxy-fcard');
    assert.equal(await verdict(page), 'WebAssembly · from its first bytes');
    assert.match(await cardText(page, 'reading'), /Shown as its bytes · no reading\s*from its first bytes/);
    assert.doesNotMatch(await cardText(page, 'reading'), /and its name/);
  });
});

test('a known signature names the kind and the source, whatever the name', async () => {
  await withFrame({ files: FILES, open: ['/r/lab/module.wasm'] }, async (page) => {
    await page.waitForSelector('.marxy-fcard');
    assert.equal(await verdict(page), 'WebAssembly · from its first bytes');
  });
});

test('a file the app cannot read is still named: what its name says it is, never an unknown kind from its name', async () => {
  await withFrame({ files: FILES, open: ['/r/README.md'] }, async (page) => {
    await openCard(page, '/r/lab/letter.rtf');
    assert.equal(await verdict(page), 'RTF document · from its name');
    assert.match(await page.textContent('.marxy-fcard-say'), /^Its bytes do not start with/);
    assert.doesNotMatch(await page.textContent('.marxy-fcard-why'), /It is not text/, 'it is text');
    assert.equal((await panelHero(page)).small, 'Shown as its bytes. Its name says it is RTF.');
    await openCard(page, '/r/lab/site.crt');
    assert.equal(await verdict(page), 'Certificate · from its name');
    assert.equal(await page.textContent('.marxy-fcard-kicker'), 'A certificate the app cannot read');
    await openCard(page, '/r/lab/site.der');
    assert.equal(await verdict(page), 'Certificate · from its name');
    assert.equal(await page.textContent('.marxy-fcard-say'), 'Its bytes are not a certificate.');
  });
});

test('a name that says one kind over bytes that say another: both are said, and the name is not called right', async () => {
  await withFrame({ files: FILES, open: ['/r/lab/notes.png'] }, async (page) => {
    await page.waitForSelector('.marxy-fcard');
    assert.equal(await verdict(page), 'Zip archive · its name says .png, its bytes say zip archive');
    await page.click('.marxy-fcard-disclose summary');
    assert.doesNotMatch(await page.innerText('.marxy-fcard-disclose'), /name agrees/);
  });
  await withFrame({ files: FILES, open: ['/r/lab/report.pdf'] }, async (page) => {
    await page.waitForSelector('.marxy-fcard, .marxy-pdf-stage');
    assert.equal(await verdict(page), 'Zip archive · its name says .pdf, its bytes say zip archive');
  });
  await withFrame({ files: FILES, open: ['/r/lab/fake.jpg'] }, async (page) => {
    await page.waitForSelector('.marxy-fcard');
    assert.equal(await verdict(page), 'Windows program · its name says .jpg, its bytes say Windows program');
    assert.notEqual(await page.textContent('.marxy-fcard-kicker'), 'No reading', 'a reading exists: the kicker is the card’s own');
  });
  await withFrame({ files: FILES, open: ['/r/lab/photo.png'] }, async (page) => {
    await page.waitForFunction(() => document.querySelector('[data-marxy-viewer]')?.getAttribute('data-marxy-viewer') === 'image');
    assert.match(await cardText(page, 'reading'), /Shown as an image · WebP\s*its name says \.png, its bytes say WebP/);
    assert.doesNotMatch(await cardText(page, 'reading'), /from its name/);
  });
});

test('the Reading card names what decided: the bytes, or the bytes when the name is silent', async () => {
  await withFrame({ files: FILES, open: ['/r/images/ferry.webp'] }, async (page) => {
    await page.waitForFunction(() => document.querySelector('[data-marxy-viewer]')?.getAttribute('data-marxy-viewer') === 'image');
    assert.match(await cardText(page, 'reading'), /Shown as an image · WebP\s*from its first bytes · /);
    await open(page, '/r/downloads/IMG_2231');
    await page.waitForFunction(() => document.querySelector('.marxy-guess')?.textContent === 'image · guessed');
    assert.match(await cardText(page, 'reading'), /from its first bytes \(its name did not say\)/);
  });
});

test('the Facts card says first bytes, and "not text" of nothing the app reads', async () => {
  await withFrame({ files: FILES, open: ['/r/fonts/TidemarkSans-Regular.ttf'] }, async (page) => {
    await page.waitForFunction(() => document.querySelector('[data-marxy-viewer]')?.getAttribute('data-marxy-viewer') === 'font');
    const facts = await cardText(page, 'facts');
    assert.match(facts, /first bytes\s+00 01 00 00/);
    assert.doesNotMatch(facts, /not text/);
  });
});
