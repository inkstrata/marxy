// Reading position, palette history, and config theme survive relaunch.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test as nodeTest } from 'node:test';
import { createServer } from './support/shared-vite.mjs';
import { createMemoryShell } from '../src/shell/memory.ts';
import { fileURLToPath } from 'node:url';
import {
  HISTORY_FILE_VERSION,
  emptyHistoryEnvelope,
  parseHistoryFile,
  serializeHistoryFile,
} from '../src/palette/history.ts';
import {
  POSITIONS_FILE_VERSION,
  parsePositionsFile,
} from '@marxy/core/src/position/storage.ts';
import { createReadingPersistence } from '../src/position/reading-persistence.ts';
import { frames, openBrowser, skip } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip }, fn);

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const longMd = readFileSync(join(repoRoot, 'fixtures', 'corpus', '01-long-technical.md'));
const quietToml = readFileSync(join(repoRoot, 'fixtures', 'themes', 'quiet', 'theme.toml'));
const quietCss = readFileSync(join(repoRoot, 'fixtures', 'themes', 'quiet', 'theme.css'));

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

function lineTolerance(bytes, offset) {
  const text = new TextDecoder().decode(bytes);
  const before = text.lastIndexOf('\n', offset);
  const start = before < 0 ? 0 : before + 1;
  const after = text.indexOf('\n', offset);
  const end = after < 0 ? text.length : after;
  return end - start;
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

nodeTest('memory shell hasFile does not record a call', () => {
  const shell = createMemoryShell({ '/a.md': new Uint8Array([1]) });
  assert.equal(shell.hasFile('/a.md'), true);
  assert.equal(shell.hasFile('/data/positions.json'), false);
  assert.deepEqual(shell.calls, []);
});

nodeTest('tauri shell exposes configPaths', () => {
  const src = readFileSync(join(repoRoot, 'apps', 'desktop', 'src', 'shell', 'tauri.ts'), 'utf8');
  assert.match(src, /configPaths:\s*\(\)\s*=>\s*invoke<\{ config: string; data: string \}>/);
});

nodeTest('history.json serialises the envelope at version 1', () => {
  const bytes = serializeHistoryFile({
    ...emptyHistoryEnvelope(),
    opens: [{ path: '/r/a.md', at: 1 }],
    pins: ['/r/a.md'],
    recentRoots: ['/r'],
  });
  const parsed = parseHistoryFile(bytes);
  assert.equal(parsed.quarantine, false);
  assert.equal(parsed.envelope.version, HISTORY_FILE_VERSION);
  assert.deepEqual(parsed.envelope.opens, [{ path: '/r/a.md', at: 1 }]);
  assert.deepEqual(parsed.envelope.pins, ['/r/a.md']);
  assert.deepEqual(parsed.envelope.recentRoots, ['/r']);
});

// A quit (or a close) before history.json is read, between first paint and the open's end or with no document, has nothing
// read to merge this launch's opens into: the file is left byte for byte, never rewritten from defaults.
for (const [name, version, withDocument] of [
  ['with a document', 1, true],
  ['with no document', 1, false],
  ['a newer version, with a document', 9, true],
  ['a newer version, with no document', 9, false],
]) {
  nodeTest(`a quit before history.json is read leaves its bytes as they were: ${name}`, async () => {
    const before = serializeHistoryFile({ version, opens: [{ path: '/r/a.md', at: 1 }, { path: '/r/b.md', at: 2 }], pins: ['/r/a.md'], recentRoots: ['/r'] });
    const shell = createMemoryShell({ '/data/history.json': before, '/r/x.md': new TextEncoder().encode('# x') });
    const persistence = createReadingPersistence(shell, () => undefined);
    if (withDocument) persistence.trackOpen('/r/x.md', async () => '/r');
    await persistence.flush();
    persistence.close();
    assert.equal(shell.calls.filter((c) => c.method === 'writeFileAtomic' && c.args[0] === '/data/history.json').length, 0);
    assert.deepEqual(await shell.peekFile('/data/history.json'), before);
  });
}

nodeTest('a newer version of history.json read at launch is left byte for byte by the quit', async () => {
  const before = serializeHistoryFile({ version: 9, opens: [{ path: '/r/a.md', at: 1 }], pins: ['/r/a.md'], recentRoots: ['/r'] });
  const shell = createMemoryShell({ '/data/history.json': before, '/r/x.md': new TextEncoder().encode('# x') });
  globalThis.window ??= { addEventListener() {}, removeEventListener() {} };
  const persistence = createReadingPersistence(shell, () => undefined);
  await persistence.ensureLoaded('/r');
  persistence.trackOpen('/r/x.md', async () => '/r');
  await persistence.flush();
  persistence.close();
  assert.deepEqual(await shell.peekFile('/data/history.json'), before);
});

test('a window close writes what quit writes: the pins and a part read another way survive a relaunch', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    const a = '/r/a.md';
    const b = '/r/b.md';
    const body = '# Title\n\nBody.\n';
    const files = { [a]: b64(Buffer.from(body)), [b]: b64(Buffer.from(body)) };
    const entries = [a, b].map((path) => ({ path, root: '/r', title: path, headings: [], mtimeMs: 1, size: 100, kind: 'markdown' }));
    await bootApp(page, files, [a], { mountPalette: true });
    await page.evaluate(async ({ a, b, entries }) => {
      const handle = window.__marxyHandle;
      handle.palette.setIndexEntries(entries);
      await handle.open(b);
      // Both reach their files only through a flush: a pin waits for one, a part's choice for 400 ms.
      handle.pinPaletteDocument(a);
      const { choosePart } = await import('/src/render/parts.ts');
      choosePart(a, 'part-1', 'table');
      handle.shell.emitCloseRequested();
    }, { a, b, entries });
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'confirmClose'));
    const kept = await page.evaluate(async () => {
      const read = async (p) => [...await window.__marxyHandle.shell.peekFile(p)];
      return { history: await read('/data/history.json'), readings: await read('/data/readings.json') };
    });
    assert.deepEqual(parseHistoryFile(new Uint8Array(kept.history)).envelope.pins, [a]);
    assert.deepEqual(JSON.parse(Buffer.from(kept.readings).toString('utf8')).parts, { [a]: { 'part-1': 'table' } });
    await page.close();

    const page2 = await browser.newPage({ viewport: { width: 960, height: 800 } });
    await bootApp(page2, {
      ...files,
      '/data/history.json': b64(Buffer.from(kept.history)),
      '/data/readings.json': b64(Buffer.from(kept.readings)),
    }, [b], { mountPalette: true });
    await page2.evaluate(async () => {
      window.__parts = await import('/src/render/parts.ts');
    });
    await page2.waitForFunction((a) => window.__marxyHandle.palette.session.pinned.includes(a), a);
    await page2.waitForFunction((a) => window.__parts.partChoice(a, 'part-1') === 'table', a);
  } finally {
    await browser.close();
  }
});

test('first launch without store files records only the document and config reads', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 760 } });
    const path = '/docs/README.md';
    await bootApp(page, { [path]: b64(Buffer.from('# widgetlib\n\nHello.\n')) }, [path]);
    // trust.json is read on a timer after first paint (app.ts), so `ready` can resolve before it:
    // wait for that read rather than racing it, then hold the whole log to the expected three.
    await page.waitForFunction(() =>
      window.__marxyHandle.shell.calls.some((c) => c.method === 'readFile' && c.args[0] === '/data/trust.json'),
    );
    const reads = await page.evaluate(() =>
      window.__marxyHandle.shell.calls
        .filter((c) => c.method === 'readFile' && !String(c.args[0]).startsWith('/data/index-'))
        .map((c) => c.args[0])
        // collection.toml is the reader's file, read for the index's deny list, not a store file.
        .filter((p) => p !== '/collection.toml')
        // `.git` and `.git/HEAD` are the probes that tell checkouts of one repository apart.
        .filter((p) => !/\/\.git(\/HEAD)?$/.test(String(p))),
    );
    // config.toml is read once (the pre-paint read, whose bytes also give the kind rules) and kinds.json
    // once, both before the launch's kind is decided; neither is read again. config.toml comes first: the frame waits
    // for it beside frame.json, so the chrome is drawn in the configured theme (Fixed in passing).
    // readings.json is asked for beside frame.json and never waited for (render/readings-file.ts): once, in any order.
    // notes.json (margin notes) is read once at launch beside frame.json, and look.toml (the look) once beside
    // config.toml; neither is waited for, so their place among the reads is not fixed.
    const unordered = ['/data/kinds.json', '/data/readings.json', '/data/notes.json', '/look.toml'];
    assert.deepEqual(reads.filter((p) => !unordered.includes(p)), ['/config', path, '/data/trust.json']);
    assert.equal(reads.filter((p) => p === '/data/readings.json').length, 1);
    assert.equal(reads.filter((p) => p === '/data/kinds.json').length, 1);
    for (const f of ['/data/notes.json', '/look.toml']) assert.ok(reads.filter((p) => p === f).length <= 1, `${f} is read once at most`);
  } finally {
    await browser.close();
  }
});

test('scroll position survives quit and relaunch on the long corpus doc', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    const path = '/r/long.md';
    const files = { [path]: b64(longMd) };
    await bootApp(page, files, [path]);

    const positionWrites = () => window.__marxyHandle.shell.calls.filter((c) => c.method === 'writeFileAtomic' && c.args[0] === '/data/positions.json').length;
    const written = await page.evaluate(positionWrites);
    await page.evaluate(async () => {
      const scroller = document.documentElement;
      for (let i = 0; i < 40; i++) {
        scroller.scrollTop += 400;
        await new Promise((r) => requestAnimationFrame(r));
      }
    });
    // The place is written after its own lull (the debounce); the quit flush would write it anyway.
    await page.waitForFunction((written) => window.__marxyHandle.shell.calls.filter((c) => c.method === 'writeFileAtomic' && c.args[0] === '/data/positions.json').length > written, written);
    await page.evaluate(() => window.__marxyHandle.shell.quit(0));

    const launch1 = await page.evaluate(() => window.__marxyHandle.sourceHarness());
    assert.ok(launch1 && launch1.byteOffset > 0);
    const stored = await page.evaluate(async () => {
      try {
        const bytes = await window.__marxyHandle.shell.readFile('/data/positions.json');
        return new TextDecoder().decode(bytes);
      } catch {
        return null;
      }
    });
    assert.ok(stored && stored.includes(String(launch1.byteOffset)), `positions.json missing offset: ${stored?.slice(0, 200)}`);

    const positionsBytes = await page.evaluate(async () => [
      ...await window.__marxyHandle.shell.readFile('/data/positions.json'),
    ]);
    const relaunchFiles = {
      ...files,
      '/data/positions.json': b64(Buffer.from(positionsBytes)),
    };
    await page.close();
    const page2 = await browser.newPage({ viewport: { width: 960, height: 800 } });
    await bootApp(page2, relaunchFiles, [path]);
    // `ready` is first text; the stored place is put back after the page is typeset (document/open.ts), so wait for it.
    await page2.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'mark' && c.args[0] === 'position_restored'));

    const launch2 = await page2.evaluate(() => window.__marxyHandle.sourceHarness());
    const tol = lineTolerance(longMd, launch1.byteOffset);
    assert.ok(
      Math.abs(launch2.byteOffset - launch1.byteOffset) <= tol,
      `offset ${launch1.byteOffset} vs ${launch2.byteOffset}, line width ${tol}`,
    );
  } finally {
    await browser.close();
  }
});

test('palette empty query lists pinned document before MRU after relaunch', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    const a = '/r/a.md';
    const b = '/r/b.md';
    const body = '# Title\n\nBody.\n';
    const files = { [a]: b64(Buffer.from(body)), [b]: b64(Buffer.from(body)) };
    await bootApp(page, files, [a], { mountPalette: true });

    await page.evaluate(
      async ({ a, b }) => {
        const entry = (path, title) => ({
          path,
          root: '/r',
          title,
          headings: [],
          mtimeMs: 1,
          size: 100,
          kind: 'markdown',
        });
        const handle = window.__marxyHandle;
        handle.palette.setIndexEntries([entry(a, 'A'), entry(b, 'B')]);
        await handle.open(a);
        await handle.open(b);
        handle.pinPaletteDocument(a);
        await handle.shell.quit(0);
      },
      { a, b },
    );

    const historyBytes = await page.evaluate(async () => [
      ...await window.__marxyHandle.shell.readFile('/data/history.json'),
    ]);
    const historySnap = b64(Buffer.from(historyBytes));
    await page.close();
    const page2 = await browser.newPage({ viewport: { width: 960, height: 800 } });
    await bootApp(page2, { ...files, '/data/history.json': historySnap }, [b], { mountPalette: true });
    const order = await page2.evaluate(async ({ a, b }) => {
      const entry = (path, title) => ({
        path,
        root: '/r',
        title,
        headings: [],
        mtimeMs: 1,
        size: 100,
        kind: 'markdown',
      });
      const handle = window.__marxyHandle;
      handle.palette.setIndexEntries([entry(a, 'A'), entry(b, 'B')]);
      const { emptyQueryPaths } = await import('/src/palette/session.ts');
      return emptyQueryPaths(handle.palette.session);
    }, { a, b });
    assert.deepEqual(order.slice(0, 2), [a, b]);
  } finally {
    await browser.close();
  }
});

test('positions.json and history.json match design envelopes', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
    const path = '/r/doc.md';
    const files = { [path]: b64(Buffer.from('# Doc\n\nParagraph.\n')) };
    await bootApp(page, files, [path], { mountPalette: true });
    await page.evaluate(() => { document.documentElement.scrollTop = 120; });
    await frames(page, 4);
    await page.evaluate(async () => {
      window.__marxyHandle.palette.setIndexEntries([
        { path: '/r/doc.md', root: '/r', title: 'Doc', headings: [], mtimeMs: 1, size: 1, kind: 'markdown' },
      ]);
      await window.__marxyHandle.open('/r/doc.md');
      await window.__marxyHandle.shell.quit(0);
    });

    const snapshot = await page.evaluate(async () => {
      const positions = await window.__marxyHandle.shell.readFile('/data/positions.json');
      const history = await window.__marxyHandle.shell.readFile('/data/history.json');
      return {
        positions: Array.from(positions),
        history: Array.from(history),
      };
    });
    const positions = parsePositionsFile(new Uint8Array(snapshot.positions));
    assert.equal(positions.kind, 'ok');
    if (positions.kind === 'ok') assert.equal(positions.envelope.version, POSITIONS_FILE_VERSION);
    const history = parseHistoryFile(new Uint8Array(snapshot.history));
    assert.equal(history.quarantine, false);
    assert.equal(history.envelope.version, HISTORY_FILE_VERSION);
    assert.ok(Array.isArray(history.envelope.opens));
    assert.ok(Array.isArray(history.envelope.pins));
    assert.ok(Array.isArray(history.envelope.recentRoots));
  } finally {
    await browser.close();
  }
});

test('config.toml is read once before first_text, and its theme applies after it', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 760 } });
    const config = new TextEncoder().encode('theme = "/t/quiet"\n');
    const path = '/r/readme.md';
    await bootApp(
      page,
      {
        '/config': b64(config),
        [path]: b64(longMd),
        '/t/quiet/theme.toml': b64(quietToml),
        '/t/quiet/theme.css': b64(quietCss),
      },
      [path],
    );

    const result = await page.evaluate(() => {
      const firstText = window.__marxyHandle.shell.calls.findIndex((c) => c.method === 'mark' && c.args[0] === 'first_text');
      const configIdx = window.__marxyHandle.shell.calls.findIndex((c) => c.method === 'configPaths');
      const readConfig = window.__marxyHandle.shell.calls.findIndex(
        (c) => c.method === 'readFile' && c.args[0] === '/config',
      );
      const style = document.getElementById('marxy-theme');
      const bg = style ? getComputedStyle(document.documentElement).getPropertyValue('--marxy-color-bg').trim() : '';
      return {
        quietBg: bg,
        firstText,
        configIdx,
        readConfig,
        hasTheme: Boolean(style?.textContent),
      };
    });
    assert.equal(result.hasTheme, true);
    assert.equal(result.quietBg, '#121210');
    assert.ok(result.firstText >= 0);
    // the variant and size come from config.toml before the first text, so the file is read
    // once, before first_text, and the theme directory is taken from those bytes.
    assert.ok(result.configIdx >= 0 && result.configIdx < result.firstText, 'configPaths before first_text');
    assert.ok(result.readConfig >= 0 && result.readConfig < result.firstText, 'config read before first_text');
  } finally {
    await browser.close();
  }
});

test('no persistence read or write precedes first_text in the shell call record', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
    const path = '/r/x.md';
    await bootApp(page, { [path]: b64(Buffer.from('# X\n\nText.\n')) }, [path]);
    const order = await page.evaluate(() => {
      const calls = window.__marxyHandle.shell.calls;
      const marks = calls.filter((c) => c.method === 'mark');
      const firstTextIdx = marks.findIndex((c) => c.args[0] === 'first_text');
      const markPositions = calls
        .map((c, i) => (c.method === 'mark' && c.args[0] === 'first_text' ? i : -1))
        .filter((i) => i >= 0);
      const firstTextCall = markPositions[0] ?? -1;
      // The first configPaths is the pre-paint read of config.toml's variant and size.
      const firstConfigPaths = calls.findIndex((c) => c.method === 'configPaths');
      const persistence = calls
        .map((c, i) => ({ i, c }))
        .filter(({ c, i }) => {
          if (c.method === 'configPaths') return i !== firstConfigPaths;
          if (c.method === 'readFile' && String(c.args[0]).includes('positions.json')) return true;
          if (c.method === 'readFile' && String(c.args[0]).includes('history.json')) return true;
          if (c.method === 'writeFileAtomic' && String(c.args[0]).includes('positions.json')) return true;
          if (c.method === 'writeFileAtomic' && String(c.args[0]).includes('history.json')) return true;
          return false;
        });
      return { firstTextCall, persistence, methods: calls.map((c) => c.method) };
    });
    assert.ok(order.firstTextCall >= 0);
    for (const { i } of order.persistence) {
      assert.ok(i > order.firstTextCall, `persistence call at ${i} before first_text at ${order.firstTextCall}`);
    }
  } finally {
    await browser.close();
  }
});
