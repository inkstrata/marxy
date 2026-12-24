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
test('notes follow rename?', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    await bootApp(page, { '/r/a.md': b64(doc('AAA')) }, ['/r/a.md'], { mountPalette: true });
    await page.waitForFunction(() => document.body.innerText.includes('AAA'), undefined, { timeout: 8000 });
    await page.evaluate(async () => {
      const m = await import('/src/notes/store.ts');
      await m.notesLoaded();
      m.setNotes('/r/a.md', [{ l0: 2, l1: 3, key: 'body AAA', text: 'my note' }]);
    });
    await new Promise((r) => setTimeout(r, 800));
    await page.evaluate(async () => {
      const shell = window.__marxyHandle.shell;
      await shell.writeFileAtomic('/r/c.md', new TextEncoder().encode('# AAA\n\nbody AAA\nmore\n'));
      shell.remove('/r/a.md');
      shell.emit([{ kind: 'renamed', path: '/r/a.md', to: '/r/c.md' }]);
    });
    await page.waitForFunction(() => window.__marxyHandle.currentPath() === '/r/c.md', undefined, { timeout: 6000 });
    await new Promise((r) => setTimeout(r, 2000));
    const out = await page.evaluate(async () => {
      const m = await import('/src/notes/store.ts');
      return { old: m.notesFor('/r/a.md').length, now: m.notesFor('/r/c.md').length, file: new TextDecoder().decode(await window.__marxyHandle.shell.peekFile('/data/notes.json').catch(() => new Uint8Array())) };
    });
    console.log('NOTES ' + JSON.stringify(out));
  } finally { await browser.close(); }
});
