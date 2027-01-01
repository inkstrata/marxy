// A database, a workbook, a font and a recording inside an archive: `o` on each opens a tab that is
// that kind's own page, read-only, its facts and rows read by the shell's readers from the archive's entry in memory
// (the memory shell's twin here), never the card and never a file on disk. The archive is the demo's held-kinds.zip,
// written by fixtures/demo/archives/make-held-kinds.mjs. WebKit.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { howText, rowOf, skip, withFrame } from './support/frame.mjs';
import { storedZip } from './support/stored-zip.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const demo = join(fileURLToPath(new URL('../../../', import.meta.url)), 'fixtures', 'demo', 'archives');
const ZIP = '/r/archives/held-kinds.zip';
const FILES = { '/r/README.md': '# Here\n', [ZIP]: readFileSync(join(demo, 'held-kinds.zip')) };

const calls = (page, method) => page.evaluate((m) => window.__marxyHandle.shell.calls.filter((c) => c.method === m).map((c) => c.args), method);
/** The call of `method` for entry `name`: the preview may have asked first, for whatever it showed on arrival. */
const callFor = async (page, method, name) => (await calls(page, method)).find((args) => args.some((a) => a?.name === name));
const selected = (page) => page.$eval('.marxy-arow[aria-selected="true"] .marxy-arch-name', (e) => e.textContent);

/** Puts the cursor on `name` and presses `o`; resolves once the tab is the entry's. */
async function openEntry(page, name) {
  await page.waitForSelector('.marxy-atree');
  await page.click(`.marxy-arow:has(.marxy-arch-name:text-is("${name}"))`);
  // The page marks the row once the cursor has moved, a frame after the click.
  await page.waitForSelector(`.marxy-arow[aria-selected="true"]:has(.marxy-arch-name:text-is("${name}"))`);
  assert.equal(await selected(page), name);
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press('o');
  await page.waitForFunction((n) => (window.__marxyHandle.panes().panes[0].path() ?? '').endsWith(`/${n}`), name);
  const path = await page.evaluate(() => window.__marxyHandle.panes().panes[0].path());
  assert.match(path, /^archive-entry:\d+\//);
  return path;
}

/** Read-only and said so, nothing of it written anywhere, and the reader asked of the archive, never of a path on disk. */
async function heldAndUnwritten(page, name, entryName) {
  await page.waitForFunction(
    (n) => [...document.querySelectorAll('.marxy-notice-text')].some((e) => e.textContent === `An entry of held-kinds.zip, opened into memory when you asked: ${n}. It is not on disk, and nothing here can be edited.`),
    entryName,
  );
  assert.deepEqual(await rowOf(page), ['held-kinds.zip', `${name}*`]);
  assert.equal(await page.$('.marxy-fcard'), null, 'not the card');
  for (const m of ['writeFileAtomic', 'writeFileNew']) assert.deepEqual((await calls(page, m)).filter(([p]) => !String(p).startsWith('/data/')), [], m);
  assert.deepEqual((await calls(page, 'readFile')).filter(([p]) => String(p).startsWith('archive-entry:') || String(p).endsWith(name)), []);
}

test('a database inside the archive opens as the table page, its rows read from the entry in memory, with nothing beside it', async () => {
  await withFrame({ files: FILES, open: [ZIP] }, async (page) => {
    await openEntry(page, 'gauges.sqlite');
    await page.waitForSelector('[data-marxy-viewer="sqlite"] .marxy-tbl-grid tbody tr');
    await heldAndUnwritten(page, 'gauges.sqlite', 'data/gauges.sqlite');
    const at = { index: 0, name: 'data/gauges.sqlite' };
    assert.deepEqual(await callFor(page, 'tablesOpen', at.name), [ZIP, false, at]);
    assert.ok((await calls(page, 'tablesRows')).every((args) => args[0] === ZIP && args[4]?.name === at.name));
    assert.match(await page.innerText('[data-marxy-viewer="sqlite"]'), /An entry of an archive, read from its bytes held in memory: it has no place on disk and nothing beside it/);
  });
});

test('a workbook inside the archive opens as the sheet page, its cells read from the entry in memory', async () => {
  await withFrame({ files: FILES, open: [ZIP] }, async (page) => {
    await openEntry(page, 'tide-log-2026.xlsx');
    await page.waitForSelector('[data-marxy-viewer="sheet"] .marxy-tbl-sheet tbody tr');
    await heldAndUnwritten(page, 'tide-log-2026.xlsx', 'sheets/tide-log-2026.xlsx');
    assert.deepEqual(await callFor(page, 'tablesOpen', 'sheets/tide-log-2026.xlsx'), [ZIP, false, { index: 1, name: 'sheets/tide-log-2026.xlsx' }]);
    assert.ok((await page.$$('[data-marxy-viewer="sheet"] .marxy-tbl-sheet tbody td')).length > 10);
  });
});

test('a font inside the archive opens as the font specimen, its facts and glyphs read from the entry in memory', async () => {
  await withFrame({ files: FILES, open: [ZIP] }, async (page) => {
    await openEntry(page, 'TidemarkSans-Regular.ttf');
    await page.waitForSelector('[data-marxy-viewer="font"] .marxy-font-spec');
    await heldAndUnwritten(page, 'TidemarkSans-Regular.ttf', 'fonts/TidemarkSans-Regular.ttf');
    await page.waitForFunction(() => document.querySelector('.marxy-font-name')?.textContent === 'Tidemark Sans Regular');
    assert.deepEqual(await callFor(page, 'fontFacts', 'fonts/TidemarkSans-Regular.ttf'), [ZIP, { index: 2, name: 'fonts/TidemarkSans-Regular.ttf' }]);
  });
});

test('a recording inside the archive opens as the media page: a player on a typed blob of the entry, and its waveform', async () => {
  await withFrame({ files: FILES, open: [ZIP] }, async (page) => {
    await page.waitForSelector('.marxy-atree');
    // This WebKit build plays no WAV: the player's error is hidden, as frame-media does, and every blob made is noted.
    await page.evaluate(() => {
      Object.defineProperty(HTMLMediaElement.prototype, 'error', { configurable: true, get: () => null });
      const make = URL.createObjectURL;
      window.__blobs = [];
      URL.createObjectURL = (b) => {
        const u = make(b);
        window.__blobs.push([u, b.type, b.size]);
        return u;
      };
    });
    await openEntry(page, 'bell-buoy.wav');
    await page.waitForSelector('[data-marxy-viewer="media"] audio.marxy-media-player');
    await page.waitForSelector('[data-marxy-viewer="media"] .marxy-media-wave canvas');
    await heldAndUnwritten(page, 'bell-buoy.wav', 'media/bell-buoy.wav');
    assert.equal(await page.textContent('[data-marxy-viewer="media"] .marxy-media-line'), 'WAV · PCM, 16-bit, mono, 22,050 Hz · 5.0 s');
    const src = await page.getAttribute('audio.marxy-media-player', 'src');
    const made = (await page.evaluate(() => window.__blobs)).find(([u]) => u === src);
    assert.deepEqual(made?.slice(1), ['audio/wav', 220672], 'the entry’s own bytes, typed for the player');
    const at = { index: 3, name: 'media/bell-buoy.wav' };
    assert.deepEqual(await callFor(page, 'mediaFacts', at.name), [ZIP, at]);
  });
});

test('a recording’s preview still being made when its page goes, and its entry is let go, ends quietly', async () => {
  await withFrame({ files: FILES, open: [ZIP] }, async (page) => {
    await page.waitForSelector('.marxy-atree');
    // Its facts are held back until the archive's page has gone, and with it the entry its preview was made from.
    await page.evaluate(() => {
      const { shell } = window.__marxyHandle;
      const facts = shell.mediaFacts;
      window.__asked = 0;
      shell.mediaFacts = async (...args) => {
        window.__asked++;
        await new Promise((go) => (window.__letFactsGo = go));
        return facts.apply(shell, args);
      };
    });
    await page.click('.marxy-arow:has(.marxy-arch-name:text-is("bell-buoy.wav"))');
    await page.waitForFunction(() => window.__asked === 1);
    await page.evaluate(() => window.__marxyHandle.open('/r/README.md'));
    await page.waitForFunction(() => document.querySelector('.marxy-article')?.textContent.includes('Here') && !document.querySelector('.marxy-atree'));
    await page.evaluate(async () => {
      window.__letFactsGo();
      await new Promise((r) => setTimeout(r, 300));
    });
    // `withFrame` fails on an error nobody caught.
  });
});

test('a tar.gz inside the archive with zeros after it, or in two parts, lists whole; one that is cut says so', async () => {
  const PACKED = '/r/archives/packed.zip';
  const entry = (name, body) => {
    const h = Buffer.alloc(512);
    h.write(name, 0);
    h.write('0000644\0', 100);
    h.write(`${body.length.toString(8).padStart(11, '0')}\0`, 124);
    h.write('00000000000\0', 136);
    h.write('        ', 148);
    h.write('0', 156);
    h.write('ustar\x0000', 257, 'latin1');
    h.write(`${h.reduce((n, b) => n + b, 0).toString(8).padStart(6, '0')}\0 `, 148);
    return Buffer.concat([h, body, Buffer.alloc((512 - (body.length % 512)) % 512)]);
  };
  const tar = Buffer.concat([entry('tide.txt', Buffer.from('High water\n')), entry('noise.bin', randomBytes(200_000)), entry('last.txt', Buffer.from('Low water\n')), Buffer.alloc(1024)]);
  const zip = storedZip([
    ['padded.tar.gz', Buffer.concat([gzipSync(tar), Buffer.alloc(4096)])],
    ['signed.tar.gz', Buffer.concat([gzipSync(tar), Buffer.from('and a line after it')])],
    ['parts.tar.gz', Buffer.concat([gzipSync(tar.subarray(0, 90_000)), gzipSync(tar.subarray(90_000))])],
    ['cut.tar.gz', gzipSync(tar).subarray(0, 150_000)],
  ]);
  await withFrame({ files: { '/r/README.md': '# Here\n', [PACKED]: zip }, open: [PACKED] }, async (page) => {
    for (const [name, last, damaged] of [['padded.tar.gz', 'last.txt', false], ['signed.tar.gz', 'last.txt', false], ['parts.tar.gz', 'last.txt', false], ['cut.tar.gz', 'noise.bin', true]]) {
      await openEntry(page, name);
      await page.waitForSelector(`.marxy-arow .marxy-arch-name:text-is("${last}")`);
      const said = await page.evaluate(() => document.querySelector('#marxy-main, .marxy-pane, body').innerText.includes('The listing stopped at a damaged part'));
      assert.equal(said, damaged, name);
      await page.evaluate((p) => window.__marxyHandle.open(p), PACKED);
      await page.waitForSelector('.marxy-arow .marxy-arch-name:text-is("cut.tar.gz")');
    }
  });
});

test('text in UTF-16 or Latin-1 inside the archive reads as it does on disk, in the preview and the tab', async () => {
  const WIDE = '/r/archives/wide.zip';
  const say = 'Naïve café: the tide turns at nine, à côté de l’écluse.';
  const zip = storedZip([
    ['wide.txt', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(`${say}\n`, 'utf16le')])],
    ['old.txt', Buffer.from(`${say.replace('’', "'")}\n`, 'latin1')],
  ]);
  await withFrame({ files: { '/r/README.md': '# Here\n', [WIDE]: zip }, open: [WIDE] }, async (page) => {
    await page.waitForSelector('.marxy-atree');
    for (const [name, words] of [['wide.txt', say], ['old.txt', say.replace('’', "'")]]) {
      await page.click(`.marxy-arow:has(.marxy-arch-name:text-is("${name}"))`);
      await page.waitForFunction((w) => document.querySelector('.marxy-embed-text')?.textContent.includes(w), words);
    }
    for (const [name, words, enc] of [['wide.txt', say, 'UTF-16 LE'], ['old.txt', say.replace('’', "'"), 'Windows-1252']]) {
      const path = await openEntry(page, name);
      await page.waitForFunction((w) => document.querySelector('.marxy-article')?.textContent.includes(w), words);
      assert.match(await howText(page), new RegExp(`Encoding\\s*${enc}`), path);
      assert.equal(await page.$('.marxy-encoding button:has-text("Read with encoding")'), null, 'no choice is offered for what has no name to keep one under');
      await page.evaluate((p) => window.__marxyHandle.open(p), WIDE);
      await page.waitForSelector('.marxy-atree');
    }
  });
});

test('RTF with raw bytes under a Word name, and a picture written as numbers, are the document and the picture in the preview and the tab', async () => {
  const bin = Buffer.concat([Buffer.from('{\\rtf1\\ansi Before {\\pict\\pngblip\\bin4 ', 'latin1'), Buffer.from([0, 0x7d, 0, 0x7b]), Buffer.from('} after\\par}', 'latin1')]);
  const MIXED = '/r/archives/mixed.zip';
  // The memory shell decodes no PPM: the page of a picture is there as its card.
  const zip = storedZip([['p3.ppm', 'P3 2 2 255\n255 0 0  0 255 0\n0 0 255  9 9 9\n'], ['scan.doc', bin]]);
  await withFrame({ files: { '/r/README.md': '# Here\n', [MIXED]: zip }, open: [MIXED] }, async (page) => {
    await page.waitForSelector('.marxy-atree');
    for (const [name, drawn] of [['p3.ppm', '.marxy-fcard-verdict:has-text("PPM image")'], ['scan.doc', '.marxy-office .marxy-article > p']]) {
      await page.click(`.marxy-arow:has(.marxy-arch-name:text-is("${name}"))`);
      await page.waitForSelector(`.marxy-embed ${drawn}`);
      assert.equal(await page.$('.marxy-embed pre'), null, `${name} as its characters`);
    }
    await openEntry(page, 'scan.doc');
    await page.waitForSelector('.marxy-office .marxy-article > p');
    assert.match((await page.textContent('.marxy-office .marxy-article > p')).replace(/\s+/g, ' '), /^Before Picture, not drawn: PNG, 4 bytes after$/);
  });
});
