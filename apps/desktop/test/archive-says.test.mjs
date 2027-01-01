// What an archive's page and card say of sizes: a total only when every part of it is said, bars no longer than their
// track, an empty tar listed as empty, a tar of folders with no words about files or scale, and a lone gzip's size only
// once all of it is read.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { gzipSync } from 'node:zlib';
import { closeHarness } from './support/two-pane.mjs';
import { showCardPanel, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

/** A zip of stored entries; `unsaid` writes the size the format keeps for "too long for this field", with nothing after it. */
function zipOf(entries) {
  const locals = [];
  const central = [];
  let at = 0;
  for (const { name, data, unsaid } of entries) {
    const raw = Buffer.from(data);
    const n = Buffer.from(name);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt32LE(raw.length, 18);
    head.writeUInt32LE(raw.length, 22);
    head.writeUInt16LE(n.length, 26);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt32LE(raw.length, 20);
    cd.writeUInt32LE(unsaid ? 0xffffffff : raw.length, 24);
    cd.writeUInt16LE(n.length, 28);
    cd.writeUInt32LE(at, 42);
    locals.push(head, n, raw);
    central.push(cd, n);
    at += 30 + n.length + raw.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...locals, dir, end]));
}

function tarOf(entries) {
  const parts = [];
  for (const [name, data] of entries) {
    const dir = name.endsWith('/');
    const h = Buffer.alloc(512);
    h.write(name, 0);
    h.write('0000644\0', 100);
    h.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124);
    h.write(`${(1_700_000_000).toString(8).padStart(11, '0')}\0`, 136);
    h.write(dir ? '5' : '0', 156);
    h.write('ustar\x0000', 257);
    h.fill(0x20, 148, 156);
    h.write(`${h.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0')}\0 `, 148);
    const body = Buffer.alloc(Math.ceil(data.length / 512) * 512);
    Buffer.from(data).copy(body);
    parts.push(h, body);
  }
  return new Uint8Array(Buffer.concat([...parts, Buffer.alloc(1024)]));
}

const lede = (page) => page.textContent('.marxy-arch-lede');
const factsOf = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.marxy-drawer [data-marxy-card="contents"] .marxy-fact')].map((e) => [e.children[0].textContent, e.children[1].textContent])));
const headings = (page) => page.$$eval('.marxy-drawer [data-marxy-card="contents"] .marxy-card-sub', (h) => h.map((e) => e.textContent));
const card = async (page) => {
  await showCardPanel(page, 'contents');
  await page.waitForSelector('.marxy-drawer [data-marxy-card="contents"] .marxy-fact');
};
const at = (name, bytes) => ({ files: { '/r/README.md': '# Here\n', [`/r/${name}`]: bytes }, open: [`/r/${name}`] });

test('an entry whose size is not said leaves no total, no ratio and no ranking of it', async () => {
  const bytes = zipOf([
    { name: 'a.txt', data: 'x'.repeat(5000) },
    { name: 'd/c.md', data: 'z'.repeat(3000) },
    { name: 'd/b.txt', data: 'y'.repeat(7000), unsaid: true },
  ]);
  await withFrame(at('part.zip', bytes), async (page) => {
    await page.waitForSelector('.marxy-arow');
    assert.match(await lede(page), /^A ZIP archive: 3 files in 1 folder\. 14\.9 KB in the file, at least 7\.8 KB unpacked\./);
    assert.match(await page.textContent('.marxy-arch-cap'), /^To scale by what each thing unpacks to\. 1 file whose size is not said is not drawn\.$/);
    const sizes = await page.$$eval('.marxy-arow', (rows) => rows.map((r) => [r.querySelector('.marxy-arch-name').textContent, r.querySelector('.marxy-arch-sz').textContent, r.querySelector('.marxy-arch-bar i').getBoundingClientRect().width]));
    assert.deepEqual(sizes, [['d/', 'at least 2.9 KB', 0], ['b.txt', 'not said', 0], ['c.md', '2.9 KB', 0], ['a.txt', '4.9 KB', 0]]);
    await card(page);
    assert.equal((await factsOf(page)).unpacked, 'at least 7.8 KB');
    assert.deepEqual(await headings(page), ['By kind, of the sizes said', 'Biggest folders, of the sizes said', 'Biggest files, of the sizes said']);
  });
});

test('the bar of the kinds folded together is no longer than its track', async () => {
  // All but the first of one size, and more kinds than are listed: the ones folded together hold more than any one.
  const begins = { pdf: '%PDF-1.4\n', zip: 'PK\x03\x04', sqlite: 'SQLite format 3\0', exe: 'MZ\x90\0', mp3: 'ID3\x03\0\0\0\0\0\0', ttf: '\0\x01\0\0\0\x10\0\x80' };
  const kinds = ['txt', 'js', 'csv', 'html', 'eml', 'log', 'diff', 'pdf', 'zip', 'sqlite', 'exe', 'mp3', 'ttf'];
  const bytes = zipOf(kinds.map((x, i) => ({ name: `f${i}.${x}`, data: Buffer.concat([Buffer.from(begins[x] ?? '', 'latin1'), Buffer.alloc(i === 0 ? 1000 : 900, 0x71)]) })));
  await withFrame(at('kinds.zip', bytes), async (page) => {
    await page.waitForSelector('.marxy-arow');
    await card(page);
    const bars = await page.$eval('.marxy-drawer [data-marxy-card="contents"] .marxy-arch-rank', (list) =>
      [...list.children].map((r) => [r.children[0].textContent, r.children[1].textContent, parseFloat(r.querySelector('.marxy-rank-bar i').style.width)]));
    assert.equal(bars.at(-1)[0], 'other kinds', JSON.stringify(bars));
    assert.ok(bars.every(([, , w]) => w <= 100), JSON.stringify(bars));
    assert.equal(bars.at(-1)[2], 100, JSON.stringify(bars));
    const size = (t) => parseFloat(t) * (/KB/.test(t) ? 1024 : 1);
    const top = bars.reduce((a, b) => (size(b[1]) > size(a[1]) ? b : a));
    assert.equal(top[2], 100, 'the longest bar is the row with the most bytes');
  });
});

test('an empty tar is listed as empty, and a tar of folders says folders and draws no scale', async () => {
  await withFrame(at('empty.tar', new Uint8Array(10_240)), async (page) => {
    await page.waitForSelector('.marxy-arch-lede');
    assert.equal(await lede(page), 'A tar archive with nothing in it: it holds no entries. 10 KB in the file.');
    await card(page);
    assert.equal((await factsOf(page)).unpacked, 'nothing');
  });
  await withFrame(at('folders.tar', tarOf([['d/', ''], ['d/e/', '']])), async (page) => {
    await page.waitForSelector('.marxy-arow');
    assert.equal(await lede(page), 'A tar archive: 2 folders, no files. 2 KB in the file.');
    assert.equal(await page.textContent('.marxy-arch-name'), 'e/', 'the folder with nothing in it is a row');
    assert.equal(await page.$('.marxy-arch-plan'), null);
    assert.equal(await page.$('.marxy-arch-cap'), null);
    await card(page);
    assert.equal((await factsOf(page)).unpacked, 'nothing: it holds folders and no files');
  });
});

test('a cut tar says it is cut in the app’s words, and gives no total', async () => {
  const whole = tarOf([['a.txt', 'x'.repeat(4000)], ['b.txt', 'y'.repeat(9000)]]);
  await withFrame(at('cut.tar', whole.subarray(0, 7000)), async (page) => {
    await page.waitForSelector('.marxy-arow');
    assert.match(await lede(page), /^A tar archive: 2 files\. 6\.8 KB in the file, at least 12\.7 KB unpacked\.$/);
    assert.equal(await page.textContent('.marxy-arch-note'), 'The listing stopped at a damaged part: the archive ends before its last entry does.');
    // Nothing is drawn or written as a share of a whole that is not known.
    assert.equal(await page.textContent('.marxy-arch-cap'), 'To scale by what each thing unpacks to. The largest of what is listed is b.txt.');
    assert.deepEqual(await page.$$eval('.marxy-arch-bar i', (bars) => bars.map((b) => b.getBoundingClientRect().width)), [0, 0]);
    await card(page);
    assert.deepEqual(await headings(page), ['By kind, of what is listed', 'Biggest files, of what is listed']);
    assert.match(await page.textContent('.marxy-drawer [data-marxy-card="contents"] .marxy-arch-rank'), /at least 12\.7 KB/);
  });
});

test('a lone gzip says its size once all of it is read, and none when it is damaged or longer than an entry opens with', async () => {
  const joined = Buffer.concat([gzipSync('one line\n'.repeat(100)), gzipSync('five.')]);
  await withFrame(at('joined.txt.gz', new Uint8Array(joined)), async (page) => {
    // Both its members, and not the five bytes its last one ends by saying.
    await page.waitForFunction(() => /, 905 bytes unpacked\./.test(document.querySelector('.marxy-arch-lede')?.textContent ?? ''));
  });
  const text = gzipSync('one line\n'.repeat(100));
  await withFrame(at('whole.txt.gz', new Uint8Array(text)), async (page) => {
    await page.waitForFunction(() => /, 900 bytes unpacked\./.test(document.querySelector('.marxy-arch-lede')?.textContent ?? ''));
    await card(page);
    assert.match((await factsOf(page)).unpacked, /^900 bytes · \d+ : 1 on \d+ bytes$/);
  });
  const junk = Buffer.concat([text.subarray(0, 10), Buffer.alloc(60, 9)]);
  await withFrame(at('junk.txt.gz', new Uint8Array(junk)), async (page) => {
    await page.waitForSelector('.marxy-arch-pbody .marxy-embed-note');
    assert.match(await page.textContent('.marxy-arch-pbody .marxy-embed-note'), /damaged/);
    assert.match(await lede(page), /70 bytes in the file, its unpacked size not said\./);
    await card(page);
    assert.equal((await factsOf(page)).unpacked, 'not said');
  });
  const long = gzipSync('one line of a long log\n'.repeat(20_000));
  await withFrame(at('long.log.gz', new Uint8Array(long)), async (page) => {
    await page.waitForSelector('.marxy-arch-pbody .marxy-embed-note');
    assert.equal(await page.textContent('.marxy-arch-pbody .marxy-embed-note'), 'The first 256 KB of it, whose size is not said: o opens all of it in a tab when it is 16 MB or less.');
    assert.match(await lede(page), /its unpacked size not said\./);
  });
});
