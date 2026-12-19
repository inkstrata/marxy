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

/** Polls `fn` in the page until it answers true: an async function given to waitForFunction is a promise, and passes at once. */
async function eventually(page, fn, arg, what, ms = 8000) {
  const end = Date.now() + ms;
  for (;;) {
    if (await page.evaluate(fn, arg)) return;
    if (Date.now() > end) {
      const seen = await page.evaluate(async () => {
        const out = {};
        for (const f of ['kinds', 'trust', 'positions']) out[f] = new TextDecoder().decode(await window.__marxyHandle.shell.peekFile(`/data/${f}.json`).catch(() => new Uint8Array()));
        return out;
      });
      assert.fail(`never true: ${what}; state files: ${JSON.stringify(seen)}`);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
}

async function bootWithState(page, a) {
  await bootApp(
    page,
    {
      [a]: b64(longMd),
      '/data/trust.json': json({ version: 1, documents: { [a]: { html: true, at: 1 } } }),
      '/data/kinds.json': json({ version: 1, kinds: { [a.toLowerCase()]: 'code' } }),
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
  }, { from, to, bytes: [...bytes] });

/** What the three state files keep, as strings of keys, once the pause before positions.json is written has passed. */
const stateKeys = (page, want) =>
  eventually(
    page,
    async ({ files, want }) => {
      const read = async (p) => JSON.parse(new TextDecoder().decode(await window.__marxyHandle.shell.peekFile(p)));
      const [kinds, trust, positions] = await Promise.all(files.map(read));
      const keys = { kinds: Object.keys(kinds.kinds).join(), trust: Object.keys(trust.documents).join(), positions: Object.keys(positions.positions).join() };
      return keys.kinds === want.kinds && keys.trust === want.trust && keys.positions === want.positions && trust.documents[want.trust]?.html === true && kinds.kinds[want.kinds] === 'code';
    },
    { files: ['/data/kinds.json', '/data/trust.json', '/data/positions.json'], want },
    `the state files list only ${JSON.stringify(want)}`,
  );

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
    await renameOnDisk(page, a, b, longMd);
    await page.waitForFunction((b) => window.__marxyHandle.currentPath() === b, b, { timeout: 5000 });

    await eventually(page, ({ a, b }) => {
      const s = window.__marxyHandle.palette.session;
      return s.mru[0] === b && !s.mru.includes(a) && s.pinned.includes(b) && !s.pinned.includes(a);
    }, { a, b }, 'Recent and the pin follow');
    await eventually(page, async ({ a, b }) => {
      const { versionRecorder } = await import('/src/versions/recorder.ts');
      const store = versionRecorder().store;
      const listed = await store.list(b);
      return listed.kind === 'ok' && listed.versions.length === 1 && listed.versions[0].bytes === 'ok' && (await store.list(a)).kind === 'none';
    }, { a, b }, 'the earlier copy is listed under the new name only');
    // The kind (kinds.json keeps the folded spelling), the trust and the reading place: under the new name, and none left under the old.
    await stateKeys(page, { kinds: b.toLowerCase(), trust: b, positions: b });
  } finally {
    await browser.close();
  }
});

test('a file renamed only in the case keeps what it had, and two renames in a row each carry it on', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    const a = '/r/notes.md';
    await bootWithState(page, a);
    await page.evaluate((a) => window.__marxyHandle.palette.togglePin(a), a);
    await renameOnDisk(page, a, '/r/Notes.md', longMd);
    await page.waitForFunction(() => window.__marxyHandle.currentPath() === '/r/Notes.md', undefined, { timeout: 5000 });
    await renameOnDisk(page, '/r/Notes.md', '/r/final.md', longMd);
    await page.waitForFunction(() => window.__marxyHandle.currentPath() === '/r/final.md', undefined, { timeout: 5000 });
    await eventually(page, () => {
      const s = window.__marxyHandle.palette.session;
      return s.pinned.length === 1 && s.pinned[0] === '/r/final.md' && s.mru[0] === '/r/final.md' && !s.mru.includes('/r/notes.md') && !s.mru.includes('/r/Notes.md');
    }, undefined, 'one pin and one line in Recent, under the last name');
    await stateKeys(page, { kinds: '/r/final.md', trust: '/r/final.md', positions: '/r/final.md' });
  } finally {
    await browser.close();
  }
});

test('a picture renamed by another program keeps its line in Recent, its pin and its kind', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const [a, b] = ['/r/dot.png', '/r/moved.png'];
    await bootApp(page, { '/r/a.md': b64(longMd), [a]: b64(png), '/data/kinds.json': json({ version: 1, kinds: { [a]: 'data' } }) }, ['/r/a.md'], { mountPalette: true });
    await page.evaluate(async (a) => {
      await window.__marxyHandle.open(a);
      window.__marxyHandle.palette.togglePin(a);
    }, a);
    await page.waitForFunction((a) => window.__marxyHandle.panes().focused.path() === a && document.querySelector('[data-marxy-viewer]') !== null, a, { timeout: 8000 });
    await renameOnDisk(page, a, b, png);
    await page.waitForFunction((b) => window.__marxyHandle.panes().focused.path() === b, b, { timeout: 8000 });
    await eventually(page, ({ a, b }) => {
      const s = window.__marxyHandle.palette.session;
      return s.mru[0] === b && !s.mru.includes(a) && s.pinned.join() === b;
    }, { a, b }, 'Recent and the pin follow a picture');
    await eventually(page, async (b) => {
      const kinds = JSON.parse(new TextDecoder().decode(await window.__marxyHandle.shell.peekFile('/data/kinds.json'))).kinds;
      return Object.keys(kinds).join() === b && kinds[b] === 'data';
    }, b, 'the picture keeps its kind under the new name');
  } finally {
    await browser.close();
  }
});
