// The column page's small pictures, over the scoped memory shell (the one that serves only what the reader opened or was
// told of): a folder of images in a place holding no open document draws them; an image over 64 megapixels is never
// loaded; one this system cannot draw shows its extension; each is a bitmap no bigger than its box; in a folder of 2,000
// only the rows near the view load; nothing loads once the page is gone.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { b64, harnessBase, shippedSkeleton } from './support/two-pane.mjs';
import { elapsed, openBrowser, skip } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const demo = join(fileURLToPath(new URL('../../../', import.meta.url)), 'fixtures', 'demo', 'images');
const bytes = (name) => ({ b64: readFileSync(join(demo, name)).toString('base64') });
const ICON = bytes('tidemark-icon.png');
/** A PNG's header alone, saying 30,000 by 30,000 pixels: a few bytes on disk, gigabytes if decoded. */
const BOMB = (() => {
  const ihdr = Buffer.alloc(25);
  ihdr.writeUInt32BE(13, 0);
  ihdr.write('IHDR', 4, 'ascii');
  ihdr.writeUInt32BE(30000, 8);
  ihdr.writeUInt32BE(30000, 12);
  ihdr[16] = 8;
  ihdr[17] = 2;
  return { b64: Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ihdr, Buffer.from([0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130])]).toString('base64') };
})();

async function withPage(fn) {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
    const base = await harnessBase();
    const { style, body } = shippedSkeleton();
    await page.route(`${base}app.html`, async (route) => {
      const response = await route.fetch();
      const html = (await response.text())
        .replace('</head>', `<style>${style}</style></head>`)
        .replace(/<body[^>]*>/, '<body data-marxy-mode="rendered" data-marxy-variant="dark">')
        .replace('<article id="doc" class="marxy-article"></article>', body);
      await route.fulfill({ response, body: html });
    });
    await page.goto(`${base}app.html`);
    await page.waitForFunction(() => typeof window.marxyApp?.start === 'function');
    await fn(page);
  } finally {
    await browser.close();
  }
}

/** Starts the app over a scoped memory shell: `/r` is a repository, `docs/x.md` is open, and the pictures are elsewhere in it. */
async function start(page, files) {
  const all = { '/r/.git/HEAD': b64('ref: refs/heads/main\n'), '/r/docs/x.md': b64('# X\n'), ...Object.fromEntries(Object.entries(files).map(([p, f]) => [p, f.b64])) };
  await page.evaluate(
    async ({ all, computer }) => {
      const raw = {};
      for (const [path, e] of Object.entries(all)) raw[path] = Uint8Array.from(atob(e), (c) => c.charCodeAt(0));
      const { createMemoryShell } = await import('/src/shell/memory.ts');
      const shell = createMemoryShell(raw, { scoped: true });
      shell.setComputer(computer);
      const { startApp } = await import('/src/app.ts');
      const handle = await startApp(shell, { argv: ['/r/docs/x.md'] });
      await handle.ready;
      window.__marxyHandle = handle;
      window.__loads = { url: 0, facts: 0, paths: [] };
      const sh = handle.shell;
      const url = sh.fileUrl.bind(sh);
      const facts = sh.imageFacts.bind(sh);
      sh.fileUrl = (p) => (window.__loads.url++, window.__loads.paths.push(p), url(p));
      sh.imageFacts = (p) => (window.__loads.facts++, facts(p));
    },
    { all, computer: computers.macLaptop },
  );
}

const col = (dir) => `[data-marxy-ex-col="${dir}"]`;
const openColumns = async (page, dir) => {
  await page.evaluate((d) => window.__marxyHandle.open(`marxy:files:${d}`), dir);
  await page.waitForSelector(`${col(dir)}[data-marxy-ex-state="ready"] [role="option"]`);
};
const pics = (page, dir) =>
  page.$$eval(`${col(dir)} [role="option"]`, (rows) =>
    rows.map((r) => {
      const box = r.querySelector('.marxy-ex-pic');
      return { name: r.querySelector('.marxy-l-nm').textContent, pic: !box ? '' : box.querySelector('canvas, img') ? 'picture' : (box.querySelector('.marxy-ex-ext')?.textContent ?? 'empty') };
    }),
  );

test('a place folder that holds no open document draws its pictures: the shell is told of it first', async () => {
  await withPage(async (page) => {
    page.setDefaultTimeout(20_000);
    await start(page, { '/r/shots/one.png': ICON, '/r/shots/two.png': ICON, '/r/shots/three.png': ICON, '/r/shots/notes.md': { b64: b64('# n\n') } });
    assert.equal(await page.evaluate(() => window.__marxyHandle.shell.imageFacts('/r/shots/one.png')), null, 'nothing is served before the page is there');
    await openColumns(page, '/r/shots');
    await page.waitForFunction(() => document.querySelectorAll('[data-marxy-ex-col="/r/shots"] .marxy-ex-pic canvas').length === 3);
    assert.equal(((await pics(page, '/r/shots')).find((r) => r.name === 'notes.md')).pic, '', 'a file that is no image keeps its icon');
  });
});

test('an image over 64 megapixels is never loaded, one this system cannot draw shows its extension, and each picture is a bitmap held at its box', async () => {
  await withPage(async (page) => {
    page.setDefaultTimeout(20_000);
    await start(page, {
      '/r/shots/vast.png': BOMB,
      '/r/shots/one.png': ICON,
      '/r/shots/photo.jpg': bytes('harbour-at-low-water.jpg'),
      '/r/shots/phone.heic': bytes('IMG_0417.heic'),
      '/r/shots/sketch.svg': bytes('sketch.svg'),
    });
    await openColumns(page, '/r/shots');
    const drawn = (name, what) => page.waitForFunction(({ name, what }) => [...document.querySelectorAll('[data-marxy-ex-col="/r/shots"] [role="option"]')].some((r) => r.querySelector('.marxy-l-nm').textContent === name && r.querySelector(`.marxy-ex-pic ${what}`)), { name, what });
    await drawn('one.png', 'canvas');
    await drawn('photo.jpg', 'canvas');
    await drawn('sketch.svg', 'img');
    await page.waitForFunction(() => [...document.querySelectorAll('[data-marxy-ex-col="/r/shots"] [role="option"]')].some((r) => r.querySelector('.marxy-l-nm').textContent === 'vast.png' && r.querySelector('.marxy-ex-ext')));
    const seen = Object.fromEntries((await pics(page, '/r/shots')).map((r) => [r.name, r.pic]));
    assert.equal(seen['vast.png'], 'PNG', 'over 64 megapixels shows its extension');
    assert.equal(await page.evaluate(() => window.__loads.paths.includes('/r/shots/vast.png')), false, 'its bytes are never asked for');
    assert.equal(seen['phone.heic'], 'HEIC', 'an image this system cannot draw shows its extension');
    assert.equal(seen['photo.jpg'], 'picture');
    assert.equal(seen['sketch.svg'], 'picture');
    const sizes = await page.$$eval('.marxy-ex-pic canvas', (cs) => cs.map((c) => [c.width, c.height]));
    assert.ok(sizes.length > 0 && sizes.every(([w, h]) => w <= 44 && h <= 44), `bitmaps no bigger than the box: ${JSON.stringify(sizes)}`);
    const painted = await page.$eval('[data-marxy-ex-col="/r/shots"] [role="option"]:has-text("photo.jpg") canvas', (c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
      return n;
    });
    assert.ok(painted > 0, 'the photo is drawn into its picture');
    assert.deepEqual(await page.$eval('.marxy-ex-pic', (b) => [b.offsetWidth, b.offsetHeight]), [22, 22]);
  });
});

test('a folder of 2,000 photos lists at once and loads only the pictures near the view, and none once the page is gone', async () => {
  const big = {};
  for (let i = 1; i <= 2000; i++) big[`/r/big/photo-${String(i).padStart(4, '0')}.png`] = ICON;
  await withPage(async (page) => {
    page.setDefaultTimeout(30_000);
    await start(page, big);
    await openColumns(page, '/r/big');
    await page.waitForFunction(() => document.querySelector('[data-marxy-ex-col="/r/big"] .marxy-ex-pic canvas'));
    await elapsed(page, 500);
    const first = await page.evaluate(() => ({ ...window.__loads }));
    assert.ok(first.url > 0 && first.url < 80, `pictures loaded on opening: ${JSON.stringify(first)}`);
    await page.evaluate(() => {
      const s = document.querySelector('[data-marxy-ex-col="/r/big"] .marxy-ex-body');
      s.scrollTop = s.scrollHeight;
    });
    // The last row drawn is the last photo only once the jump itself is drawn: until then it is the foot of the first window.
    await page.waitForFunction(() => {
      const rows = [...document.querySelectorAll('[data-marxy-ex-col="/r/big"] [role="option"]')];
      return rows.at(-1)?.querySelector('.marxy-l-nm').textContent === 'photo-2000.png' && rows.at(-1).querySelector('.marxy-ex-pic canvas') !== null;
    });
    const last = await page.evaluate(() => ({ ...window.__loads }));
    assert.ok(last.url > first.url && last.url < 200, `after the jump to the foot: ${JSON.stringify(last)}`);
    // Scrolled on and the page left at once: nothing more is asked for or drawn.
    await page.evaluate(() => {
      const s = document.querySelector('[data-marxy-ex-col="/r/big"] .marxy-ex-body');
      s.scrollTop = s.scrollHeight / 2;
      return window.__marxyHandle.open('/r/docs/x.md');
    });
    await page.waitForFunction(() => !document.querySelector('[data-marxy-ex-col="/r/big"]'));
    const gone = await page.evaluate(() => window.__loads.url);
    await elapsed(page, 800);
    assert.equal(await page.evaluate(() => window.__loads.url), gone, 'no picture is loaded after the page is gone');
  });
});
