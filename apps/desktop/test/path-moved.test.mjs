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

const json = (value) => b64(Buffer.from(JSON.stringify(value)));

/** The state file at `path` as the shell holds it now, parsed. */
const stateOf = (page, path) =>
  page.evaluate(async (p) => JSON.parse(new TextDecoder().decode(await window.__marxyHandle.shell.peekFile(p))), path);

async function bootWithState(page, a) {
  await bootApp(
    page,
    {
      [a]: b64(longMd),
      '/data/trust.json': json({ version: 1, documents: { [a]: { html: true, at: 1 } } }),
      '/data/kinds.json': json({ version: 1, kinds: { [a]: 'code' } }),
      '/data/positions.json': json({ version: 1, positions: { [a]: { byteOffset: 400, fraction: 0.1, mode: 'rendered', at: 1 } } }),
    },
    [a],
    { mountPalette: true },
  );
}

/** Renames the open file on disk, as another program would: the new name is written, and the watch says the old one went there. */
const renameOnDisk = (page, from, to, bytes) =>
  page.evaluate(async ({ from, to, bytes }) => {
    const shell = window.__marxyHandle.shell;
    await shell.writeFileAtomic(to, new Uint8Array(bytes));
    shell.emit([{ kind: 'renamed', path: from, to }]);
  }, { from, to, bytes: [...longMd] });

test('a file renamed by another program keeps its place in Recent, its pin, its kind, its trust, its reading place and its earlier copies', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    const a = '/r/a.md';
    const b = '/r/Renamed.md';
    await bootWithState(page, a);
    await page.evaluate(async ({ a, bytes }) => {
      const handle = window.__marxyHandle;
      handle.palette.togglePin(a);
      const { versionRecorder } = await import('/src/versions/recorder.ts');
      const kept = await versionRecorder().store.keep(a, new Uint8Array(bytes), 'before save');
      if (kept.result !== 'kept') throw new Error(`keep: ${JSON.stringify(kept.result)}`);
    }, { a, bytes: [...longMd] });
    await renameOnDisk(page, a, b);
    await page.waitForFunction((b) => window.__marxyHandle.currentPath() === b, b, { timeout: 5000 });

    // Recent and the pin.
    await page.waitForFunction(
      ({ a, b }) => {
        const s = window.__marxyHandle.palette.session;
        return s.mru[0] === b && !s.mru.includes(a) && s.pinned.includes(b) && !s.pinned.includes(a);
      },
      { a, b },
      { timeout: 5000 },
    );
    // Earlier copies: listed under the new name, with the bytes kept, and none left under the old.
    const copies = await page.evaluate(async ({ a, b }) => {
      const { versionRecorder } = await import('/src/versions/recorder.ts');
      const store = versionRecorder().store;
      const listed = await store.list(b);
      return { kind: listed.kind, n: listed.versions?.length, bytes: listed.versions?.[0]?.bytes, old: (await store.list(a)).kind };
    }, { a, b });
    assert.deepEqual(copies, { kind: 'ok', n: 1, bytes: 'ok', old: 'none' });
    // The kind, the trust and the reading place are in their files under the new name (the last waits out its short pause).
    await page.waitForFunction(async ({ a, b }) => {
      const read = async (p) => JSON.parse(new TextDecoder().decode(await window.__marxyHandle.shell.peekFile(p)));
      const [kinds, trust, positions] = await Promise.all([read('/data/kinds.json'), read('/data/trust.json'), read('/data/positions.json')]);
      return kinds.kinds[b.toLowerCase()] === 'code' && !(a in kinds.kinds) && trust.documents[b]?.html === true && !(a in trust.documents) && positions.positions[b]?.byteOffset === 400 && !(a in positions.positions);
    }, { a, b }, { timeout: 8000 });
    assert.equal(await page.evaluate((b) => window.__marxyHandle.document().snapshot().path === b, b), true);
  } finally {
    await browser.close();
  }
});

test('a file renamed only in the case keeps what it had, and two files renamed one after the other each keep their own', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    const a = '/r/notes.md';
    await bootWithState(page, a);
    await page.evaluate((a) => window.__marxyHandle.palette.togglePin(a), a);
    await renameOnDisk(page, a, '/r/Notes.md');
    await page.waitForFunction(() => window.__marxyHandle.currentPath() === '/r/Notes.md', undefined, { timeout: 5000 });
    await renameOnDisk(page, '/r/Notes.md', '/r/final.md');
    await page.waitForFunction(() => window.__marxyHandle.currentPath() === '/r/final.md', undefined, { timeout: 5000 });
    await page.waitForFunction(() => {
      const s = window.__marxyHandle.palette.session;
      return s.pinned.length === 1 && s.pinned[0] === '/r/final.md' && s.mru[0] === '/r/final.md' && !s.mru.includes('/r/notes.md');
    }, undefined, { timeout: 5000 });
    await page.waitForFunction(async () => {
      const read = async (p) => JSON.parse(new TextDecoder().decode(await window.__marxyHandle.shell.peekFile(p)));
      const [trust, positions] = await Promise.all([read('/data/trust.json'), read('/data/positions.json')]);
      return Object.keys(trust.documents).join() === '/r/final.md' && positions.positions['/r/final.md']?.byteOffset === 400 && Object.keys(positions.positions).length === 1;
    }, undefined, { timeout: 8000 });
  } finally {
    await browser.close();
  }
});
