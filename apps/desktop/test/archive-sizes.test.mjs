// The Archive card's sizes: bytes by kind, the biggest folders, the biggest files as one ranked list with bars, and for a
// zip each file's packed size and ratio with what was stored as it was called out. Over zips built here (some entries
// deflated, some stored) and the demo's tar.gz, which keeps no packed sizes.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test as nodeTest } from 'node:test';
import { crc32, deflateRawSync } from 'node:zlib';
import { closeHarness } from './support/two-pane.mjs';
import { showCardPanel, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const demo = join(fileURLToPath(new URL('../../../', import.meta.url)), 'fixtures', 'demo', 'archives');

/** A zip of `[name, bytes, stored?]`: deflated unless stored, with the central directory a reader lists from. */
function zipOf(entries) {
  const locals = [];
  const central = [];
  let at = 0;
  for (const [name, data, stored] of entries) {
    const raw = Buffer.from(data);
    const packed = stored ? raw : deflateRawSync(raw);
    const n = Buffer.from(name);
    const crc = crc32(raw);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(stored ? 0 : 8, 8);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(packed.length, 18);
    head.writeUInt32LE(raw.length, 22);
    head.writeUInt16LE(n.length, 26);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(stored ? 0 : 8, 10);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(packed.length, 20);
    cd.writeUInt32LE(raw.length, 24);
    cd.writeUInt16LE(n.length, 28);
    cd.writeUInt32LE(at, 42);
    locals.push(head, n, packed);
    central.push(cd, n);
    at += 30 + n.length + packed.length;
  }
  const cdBytes = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cdBytes.length, 12);
  end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...locals, cdBytes, end]));
}

const noise = (n) => Buffer.from(Array.from({ length: n }, (_, i) => (i * 2654435761) >>> 24));
const ZIP = '/r/sizes.zip';
const BYTES = zipOf([
  ['pack/log/run.log', 'line of a log\n'.repeat(40_000)],
  ['pack/log/old.log', 'older line\n'.repeat(5_000)],
  ['pack/img/photo.jpg', noise(60_000), true],
  ['pack/src/main.rs', 'fn main() {}\n'.repeat(200)],
  ['pack/README.md', '# Pack\n'.repeat(300)],
]);

const ranks = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.marxy-drawer [data-marxy-card="contents"] .marxy-arch-rank')].map((list) => ({
      heading: list.previousElementSibling.textContent,
      rows: [...list.children].map((r) => [r.children[0].textContent, r.children[1].textContent, parseFloat(r.querySelector('.marxy-rank-bar i').style.width)]),
    })),
  );
const factsOf = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.marxy-drawer [data-marxy-card="contents"] .marxy-fact')].map((e) => [e.children[0].textContent, e.children[1].textContent])));

test('a zip says its bytes by kind, its biggest folders and files with packed sizes, and what packed no smaller', async () => {
  await withFrame({ files: { '/r/README.md': '# Here\n', [ZIP]: BYTES }, open: [ZIP] }, async (page) => {
    await page.waitForSelector('.marxy-arow');
    await showCardPanel(page, 'contents');
    await page.waitForSelector('.marxy-drawer [data-marxy-card="contents"] .marxy-arch-rank');
    const [kinds, folders, files] = await ranks(page);
    assert.deepEqual([kinds.heading, folders.heading, files.heading], ['By kind', 'Biggest folders', 'Biggest files']);
    // Bytes by kind, largest first, each with its file count; the bar of the largest is full.
    assert.equal(kinds.rows[0][0], 'Logs');
    assert.match(kinds.rows[0][1], /^[\d.]+ (KB|MB) · \d+$/);
    assert.equal(kinds.rows[0][2], 100);
    assert.ok(kinds.rows.every(([, , w]) => w > 0 && w <= 100));
    // Folders hold their own files' bytes: the logs' folder is the biggest.
    assert.deepEqual(folders.rows.map((r) => r[0]), ['pack/', 'pack/log/', 'pack/img/', 'pack/src/']);
    // Files, ranked by size: the log packs to a sliver, the jpeg did not shrink.
    assert.deepEqual(files.rows.map((r) => r[0]), ['run.log', 'photo.jpg', 'old.log', 'main.rs', 'README.md']);
    assert.match(files.rows[0][1], /^546\.9 KB · .* packed · [\d,]+ : 1$/);
    assert.equal(files.rows[1][1], '58.6 KB · not smaller packed');
    // The bars are drawn to the width of the row they sit in: the largest fills its track, the next is in proportion, and the archive list's own bars are as they were.
    const bars = await page.evaluate(() =>
      [...document.querySelectorAll('.marxy-drawer [data-marxy-card="contents"] .marxy-arch-rank:last-of-type .marxy-arch-ranked')].map((r) => {
        const track = r.querySelector('.marxy-rank-bar').getBoundingClientRect();
        return [r.querySelector('.marxy-rank-bar i').getBoundingClientRect().width, track.width, r.getBoundingClientRect().width];
      }),
    );
    assert.ok(Math.abs(bars[0][0] - bars[0][1]) < 1.5, `the largest bar fills its track: ${bars[0]}`);
    assert.ok(bars[0][1] > bars[0][2] * 0.9, `the track spans the row: ${bars[0]}`);
    assert.ok(Math.abs(bars[1][0] / bars[0][0] - 58.6 / 546.9) < 0.03, `the second is in proportion: ${bars[1][0] / bars[0][0]}`);
    const listBar = await page.evaluate(() => {
      const b = document.querySelector('.marxy-atree .marxy-arch-bar');
      return b ? [b.getBoundingClientRect().width, getComputedStyle(b).backgroundColor, parseFloat(getComputedStyle(b).fontSize) * 3.5] : null;
    });
    assert.ok(listBar && Math.abs(listBar[0] - listBar[2]) < 1, `the list's bar stays 3.5em: ${listBar}`);
    const facts = await factsOf(page);
    assert.match(facts.packed, /KB$/);
    assert.equal(facts['not smaller packed'], '1 file, 58.6 KB');
    // A click on a ranked file goes to its row.
    await page.click('.marxy-drawer [data-marxy-card="contents"] .marxy-arch-rank:last-of-type button:has-text("photo.jpg")');
    await page.waitForFunction(() => document.querySelector('.marxy-arow[aria-selected="true"] .marxy-arch-name')?.textContent === 'photo.jpg');
  });
});

test('a tar.gz keeps no packed sizes, so it says none and says nothing of what packed no smaller', async () => {
  const TAR = '/r/notes-backup.tar.gz';
  await withFrame({ files: { '/r/README.md': '# Here\n', [TAR]: readFileSync(join(demo, 'notes-backup.tar.gz')) }, open: [TAR] }, async (page) => {
    await page.waitForSelector('.marxy-arow');
    await showCardPanel(page, 'contents');
    await page.waitForSelector('.marxy-drawer [data-marxy-card="contents"] .marxy-arch-rank');
    const facts = await factsOf(page);
    assert.equal(facts.packed, undefined);
    assert.equal(facts['not smaller packed'], undefined);
    const [, , files] = await ranks(page);
    assert.ok(files.rows.every((r) => !/packed|stored/.test(r[1])), JSON.stringify(files.rows));
  });
});

test('an archive of 20,000 entries keeps ten rows in each list, whatever its size', async () => {
  const many = [];
  for (let i = 0; i < 20_000; i++) many.push([`big/d${i % 50}/part-${i}.${i % 2 ? 'txt' : 'md'}`, `line ${i}\n`.repeat(1 + (i % 7)), true]);
  const BIG = '/r/many.zip';
  await withFrame({ files: { '/r/README.md': '# Here\n', [BIG]: zipOf(many) }, open: [BIG] }, async (page) => {
    await page.waitForSelector('.marxy-arow');
    await showCardPanel(page, 'contents');
    await page.waitForSelector('.marxy-drawer [data-marxy-card="contents"] .marxy-arch-rank');
    const lists = await ranks(page);
    assert.deepEqual(lists.map((l) => l.rows.length), [lists[0].rows.length, 10, 10]);
    assert.ok(lists[0].rows.length <= 9);
    const total = await page.evaluate(() => document.querySelectorAll('.marxy-drawer [data-marxy-card="contents"] .marxy-arch-ranked').length);
    assert.ok(total <= 29, `${total} ranked rows drawn`);
  });
});
