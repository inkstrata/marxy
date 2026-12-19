// A file another program renames or moves keeps what Marxy knew about it: its line in Recent and its pin, its chosen kind, its
// trust, its reading place and its earlier copies are filed under the new name (files/moved.ts), through the memory shell.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test as nodeTest } from 'node:test';
import { createServer } from './support/shared-vite.mjs';
import { fileURLToPath } from 'node:url';
import { openBrowser, skip } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 60_000 }, fn);

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const longMd = readFileSync(join(repoRoot, 'fixtures', 'corpus', '01-long-technical.md'));

let harnessPromise;
let closeHarness = () => {};
async function harnessBase() {
  if (!harnessPromise) {
    harnessPromise = (async () => {
      const desktopRoot = join(repoRoot, 'apps', 'desktop');
      const server = await createServer({
        root: desktopRoot,
        configFile: join(desktopRoot, 'vite.config.ts'),
        logLevel: 'silent',
        server: { port: 0, strictPort: false, host: '127.0.0.1' },
      });
      await server.listen();
      closeHarness = () => server.close();
      const port = server.config.server.port;
      return `http://127.0.0.1:${port}/`;
    })();
  }
  return harnessPromise;
}
after(() => closeHarness());

function b64(bytes) {
  return Buffer.from(bytes).toString('base64');
}

async function bootApp(page, files, argv, { mountPalette = false } = {}) {
  const base = await harnessBase();
  const pagePath = mountPalette ? 'test/palette-boot.html' : 'app.html';
  const target = `${base}${pagePath}`;
  if (mountPalette) {
    await page.addInitScript(() => {
      globalThis.process = { env: {} };
    });
  }
  if (!page.url().startsWith(target)) await page.goto(target);
  if (mountPalette) {
    await page.waitForFunction(() => typeof window.marxyPaletteBoot?.start === 'function', undefined, {
      timeout: 15_000,
    });
    await page.evaluate(
      async ({ files, argv }) => {
        const { handle } = await window.marxyPaletteBoot.start(files, argv);
        window.__marxyHandle = handle;
      },
      { files, argv },
    );
    return;
  }
  await page.waitForFunction(() => typeof window.marxyApp?.start === 'function');
  await page.evaluate(
    async ({ files, argv }) => {
      const handle = await window.marxyApp.start(files, argv);
      await handle.ready;
      window.__marxyHandle = handle;
    },
    { files, argv },
  );
}

const doc = (t) => Buffer.from(`# ${t}\n\nbody ${t}\nmore\n`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const withApp = async (files, argv, fn) => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    await bootApp(page, files, argv, { mountPalette: true });
    await page.waitForFunction(() => window.__marxyHandle.currentPath() !== null, undefined, { timeout: 8000 });
    await sleep(800);
    await fn(page);
  } finally { await browser.close(); }
};
const rename = (page, from, to) => page.evaluate(async ({ from, to }) => {
  const shell = window.__marxyHandle.shell;
  const bytes = await shell.peekFile(from);
  await shell.writeFileAtomic(to, bytes);
  shell.remove(from);
  shell.emit([{ kind: 'renamed', path: from, to }]);
}, { from, to });

test('FMN-04 verify: background tab renamed (two runs)', async () => {
  for (const run of [1, 2]) {
    await withApp({ '/r/a.md': b64(doc('AAA')), '/r/b.md': b64(doc('BBB')), '/r/x.md': b64(doc('XXX')) }, ['/r/a.md'], async (page) => {
      await page.evaluate(async () => { const h = window.__marxyHandle; await h.open('/r/b.md'); h.palette.togglePin('/r/b.md'); await h.open('/r/x.md'); await h.open('/r/a.md'); });
      await sleep(800);
      await rename(page, '/r/b.md', '/r/c.md');
      await sleep(2500);
      const mid = await page.evaluate(() => ({ cur: window.__marxyHandle.currentPath(), tabs: [...document.querySelectorAll('.marxy-tab')].map((t) => t.getAttribute('title')), pinned: window.__marxyHandle.palette.session.pinned, mru: window.__marxyHandle.palette.session.mru }));
      await page.evaluate(() => window.__marxyHandle.open('/r/b.md'));
      await sleep(2000);
      const end = await page.evaluate(() => ({ cur: window.__marxyHandle.currentPath(), text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 200) }));
      console.log('FMN04 run' + run + ' MID ' + JSON.stringify(mid) + ' END ' + JSON.stringify(end));
    });
  }
});

test('FMN-05 verify: notes after a rename, and after the rename back', async () => {
  await withApp({ '/r/a.md': b64(doc('AAA')) }, ['/r/a.md'], async (page) => {
    await page.evaluate(async () => { const m = await import('/src/notes/store.ts'); await m.notesLoaded(); m.setNotes('/r/a.md', [{ l0: 2, l1: 3, key: 'body AAA', text: 'my note' }]); });
    await sleep(800);
    await rename(page, '/r/a.md', '/r/c.md');
    await page.waitForFunction(() => window.__marxyHandle.currentPath() === '/r/c.md', undefined, { timeout: 6000 });
    await sleep(1500);
    const out = await page.evaluate(async () => { const m = await import('/src/notes/store.ts'); return { a: m.notesFor('/r/a.md').length, c: m.notesFor('/r/c.md').length, drawer: document.body.innerText.includes('my note') }; });
    console.log('FMN05 ' + JSON.stringify(out));
  });
});

test('FMN-01 verify: encoding choice after a rename', async () => {
  const sjis = Buffer.from([0x82, 0xb1, 0x82, 0xf1, 0x82, 0xc9, 0x82, 0xbf, 0x82, 0xcd, 0x0a, 0x82, 0xb1, 0x82, 0xf1, 0x0a]);
  await withApp({ '/r/a.md': b64(sjis), '/data/readings.json': b64(Buffer.from(JSON.stringify({ version: 1, parts: {}, encodings: { '/r/a.md': 'shift_jis' }, source: ['/r/a.md'] }))) }, ['/r/a.md'], async (page) => {
    const before = await page.evaluate(async () => { const m = await import('/src/document/encoding.ts'); return { choices: m.encodingChoicesNow?.(), text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 160) }; });
    await rename(page, '/r/a.md', '/r/b.md');
    await page.waitForFunction(() => window.__marxyHandle.currentPath() === '/r/b.md', undefined, { timeout: 6000 });
    await sleep(2000);
    const after = await page.evaluate(async () => { const m = await import('/src/document/encoding.ts'); return { choices: m.encodingChoicesNow?.(), text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 160), file: new TextDecoder().decode(await window.__marxyHandle.shell.peekFile('/data/readings.json')) }; });
    console.log('FMN01 before ' + JSON.stringify(before) + '\nFMN01 after ' + JSON.stringify(after));
  });
});
