// A file another program renames or moves keeps what Marxy knew about it: its line in Recent and its pin, its chosen kind, its
// trust, its reading place, its earlier copies, its margin notes and how the reader chose to read it are filed under the new name
// (files/moved.ts), through the memory shell, whether its page is in front or its tab is behind another.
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

/** Renames the open file on disk, as another program would: the file is at the new name, and the watch says the old one went there. */
const renameOnDisk = (page, from, to, bytes) =>
  page.evaluate(async ({ from, to, bytes }) => {
    const shell = window.__marxyHandle.shell;
    await shell.writeFileAtomic(to, new Uint8Array(bytes));
    shell.remove(from);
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

// "日本" as Shift_JIS, in a comment of a code file.
const sjis = Buffer.concat([Buffer.from('// '), Buffer.from([0x93, 0xfa, 0x96, 0x7b]), Buffer.from('\nexport const one = 1;\n')]);
const tabPaths = () => window.__marxyHandle.frame().tabs.model.tabs.map((t) => t.path);

/** Boots with a.md and b.ts as tabs, b.ts pinned, noted, read as Shift_JIS and put in Source, with `front` the one shown. */
async function bootNoted(page, front) {
  const [a, b] = ['/r/a.md', '/r/b.ts'];
  await bootApp(
    page,
    {
      [a]: b64(Buffer.from('# Front\n\nText.\n')),
      [b]: b64(sjis),
      '/data/notes.json': json({ version: 1, files: { [b]: [{ l0: 1, l1: 2, key: 'export const one = 1;', text: 'keep me' }] } }),
      '/data/readings.json': json({ version: 1, parts: {}, encodings: { [b]: 'shift_jis' }, source: [b] }),
    },
    [a],
    { mountPalette: true },
  );
  await page.evaluate(async (b) => {
    await window.__marxyHandle.open(b);
    window.__marxyHandle.palette.togglePin(b);
  }, b);
  await page.waitForFunction((b) => window.__marxyHandle.currentPath() === b, b);
  if (front === a) {
    await page.evaluate((a) => window.__marxyHandle.open(a), a);
    await page.waitForFunction((a) => window.__marxyHandle.currentPath() === a, a);
  }
  assert.deepEqual(await page.evaluate(tabPaths), [a, b]);
}

for (const front of ['/r/a.md', '/r/b.ts']) {
  const behind = front === '/r/a.md';
  test(`a file renamed while its tab is ${behind ? 'behind another' : 'in front'} takes its tab, its pin, its line in Recent, its notes, its encoding and its choice of Source`, async () => {
    const browser = await openBrowser();
    try {
      const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
      const [b, c] = ['/r/b.ts', '/r/c.ts'];
      await bootNoted(page, front);
      await page.evaluate((b) => window.__marxyHandle.shell.remove(b), b);
      await renameOnDisk(page, b, c, sjis);
      await eventually(page, (c) => window.__marxyHandle.frame().tabs.model.tabs.map((t) => t.path).join() === `/r/a.md,${c}`, c, 'the tab has the new name, in its place');
      await eventually(page, ({ b, c }) => {
        const s = window.__marxyHandle.palette.session;
        return s.pinned.join() === c && s.mru.includes(c) && !s.mru.includes(b);
      }, { b, c }, 'the pin and Recent follow');
      await eventually(page, async (c) => {
        const read = async (p) => JSON.parse(new TextDecoder().decode(await window.__marxyHandle.shell.peekFile(p)));
        const [notes, readings] = [await read('/data/notes.json'), await read('/data/readings.json')];
        return Object.keys(notes.files).join() === c && notes.files[c][0].text === 'keep me' && JSON.stringify(readings.encodings) === JSON.stringify({ [c]: 'shift_jis' }) && readings.source.join() === c;
      }, c, 'the notes and the choices are on disk under the new name only');
      if (behind) {
        assert.equal(await page.evaluate(() => window.__marxyHandle.currentPath()), front, 'the page in front stays');
        await page.click('.marxy-tab:not([aria-selected="true"])');
      }
      await eventually(page, (c) => {
        const pane = window.__marxyHandle.panes().focused;
        return pane.path() === c && pane.content.view.mode === 'source' && (pane.content.store()?.snapshot().buffer.text ?? '').startsWith('// 日本');
      }, c, 'the new name opens, in Source, in the encoding chosen');
    } finally {
      await browser.close();
    }
  });
}

test('a file read as its bytes is still read so after another program renames it', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    const [a, b] = ['/r/a.md', '/r/b.md'];
    await bootApp(page, { [a]: b64(longMd), '/r/z.md': b64(longMd), '/data/readings.json': json({ version: 1, parts: {}, bytes: [a] }) }, ['/r/z.md'], { mountPalette: true });
    await page.evaluate((a) => window.__marxyHandle.open(a), a);
    const asBytes = (path) => window.__marxyHandle.currentPath() === path && window.__marxyHandle.panes().focused.content.store() === null && document.querySelector('[data-marxy-viewer]') !== null;
    await page.waitForFunction(asBytes, a, { timeout: 8000 });
    await renameOnDisk(page, a, b, longMd);
    await page.waitForFunction(asBytes, b, { timeout: 8000 });
    await eventually(page, async (b) => JSON.parse(new TextDecoder().decode(await window.__marxyHandle.shell.peekFile('/data/readings.json'))).bytes?.join() === b, b, 'the choice is kept under the new name only');
  } finally {
    await browser.close();
  }
});

test('a margin note being written when its file is renamed is kept on the file', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const [a, b] = ['/r/a.md', '/r/b.md'];
    const bytes = Buffer.from('# Front\n\nText.\n');
    await bootApp(page, { [a]: b64(bytes) }, [a], { mountPalette: true });
    await page.evaluate(async (a) => (await import('/src/notes/margin.ts')).beginNote(a, { l0: 2, l1: 3, key: 'Text.', text: '' }), a);
    await page.waitForSelector('.marxy-mnote-field');
    await page.fill('.marxy-mnote-field', 'half typed');
    await renameOnDisk(page, a, b, bytes);
    await page.waitForFunction((b) => window.__marxyHandle.currentPath() === b, b, { timeout: 8000 });
    await page.evaluate(async () => (await import('/src/notes/margin.ts')).flushNotesAtExit());
    await eventually(page, async (b) => {
      const files = JSON.parse(new TextDecoder().decode(await window.__marxyHandle.shell.peekFile('/data/notes.json'))).files;
      return Object.keys(files).join() === b && files[b].map((n) => n.text).join() === 'half typed';
    }, b, 'the note is on the new name');
  } finally {
    await browser.close();
  }
});

test('tabs whose documents have gone follow a rename: one older than those kept, a picture, a file read as bytes, and one put back at launch and never shown', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const [old, dot, raw, back] = ['/r/old.md', '/r/dot.png', '/r/raw.md', '/r/back.md'];
    const kept = ['/r/k1.md', '/r/k2.md', '/r/k3.md', '/r/k4.md'];
    const text = (name) => Buffer.from(`# ${name}\n\nText.\n`);
    const files = Object.fromEntries([old, raw, back, ...kept].map((path) => [path, b64(text(path))]));
    // The launch with no file named puts the saved row back: `back` is a tab no pane has shown.
    const layout = { version: 1, columns: [{ path: kept[0], mode: 'rendered' }], ratio: 0.5, focused: 0, tabs: [back, kept[0]] };
    await bootApp(
      page,
      {
        ...files,
        [dot]: b64(png),
        '/data/layout.json': json(layout),
        '/data/readings.json': json({ version: 1, parts: {}, bytes: [raw] }),
        '/data/notes.json': json({ version: 1, files: { [old]: [{ l0: 1, l1: 2, key: '# /r/old.md', text: 'keep me' }] } }),
      },
      [],
      { mountPalette: true },
    );
    await eventually(page, (back) => window.__marxyHandle.frame().tabs.model.tabs.some((t) => t.path === back), back, 'the saved row is back');
    for (const path of [old, dot, raw, ...kept]) {
      await page.evaluate((path) => window.__marxyHandle.open(path), path);
      await page.waitForFunction((path) => window.__marxyHandle.panes().focused.path() === path, path, { timeout: 8000 });
    }
    await page.evaluate((old) => window.__marxyHandle.palette.togglePin(old), old);
    const front = kept.at(-1);
    const bytesOf = { [old]: text(old), [dot]: png, [raw]: text(raw), [back]: text(back) };
    assert.deepEqual(
      await page.evaluate((paths) => paths.filter((path) => window.__marxyHandle.panes().stores.held(path) !== null), Object.keys(bytesOf)),
      [],
      'nothing holds any of the four',
    );
    const named = (path) => path.replace('/r/', '/r/new-');
    for (const [path, bytes] of Object.entries(bytesOf)) {
      await page.evaluate((path) => window.__marxyHandle.shell.remove(path), path);
      await renameOnDisk(page, path, named(path), bytes);
    }
    await eventually(page, (want) => {
      const have = window.__marxyHandle.frame().tabs.model.tabs.map((t) => t.path);
      return want.every((path) => have.includes(path)) && have.length === 8;
    }, Object.keys(bytesOf).map(named), 'each tab has the new name, and none was added');
    await eventually(page, ({ old, now }) => {
      const s = window.__marxyHandle.palette.session;
      return s.pinned.join() === now && s.mru.includes(now) && !s.mru.includes(old);
    }, { old, now: named(old) }, 'the pin and Recent follow');
    await eventually(page, async (now) => {
      const read = async (p) => JSON.parse(new TextDecoder().decode(await window.__marxyHandle.shell.peekFile(p)));
      const [notes, readings] = [await read('/data/notes.json'), await read('/data/readings.json')];
      return Object.keys(notes.files).join() === now.old && notes.files[now.old][0].text === 'keep me' && readings.bytes.join() === now.raw;
    }, { old: named(old), raw: named(raw) }, 'the note and the choice of bytes are under the new names only');
    assert.equal(await page.evaluate(() => window.__marxyHandle.currentPath()), front, 'the page in front stays');
    for (const path of Object.keys(bytesOf).map(named)) {
      await page.evaluate((path) => {
        const tabs = window.__marxyHandle.frame().tabs;
        return tabs.show(tabs.model.byPath(path).id);
      }, path);
      await page.waitForFunction((path) => window.__marxyHandle.panes().focused.path() === path, path, { timeout: 8000 });
      const page_ = await page.evaluate(() => document.querySelector('main')?.textContent ?? document.body.textContent);
      assert.doesNotMatch(page_, /Nothing is at this path/, `${path} opens`);
    }
  } finally {
    await browser.close();
  }
});

test('a tab keeps its name when its file is moved aside and written afresh, and says nothing is there when the file is gone', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const paths = ['/r/old.md', '/r/gone.md', '/r/k1.md', '/r/k2.md', '/r/k3.md', '/r/k4.md'];
    const [old, gone] = paths;
    await bootApp(page, Object.fromEntries(paths.map((path) => [path, b64(Buffer.from('# Same\n\nThe same words.\n'))])), [old], { mountPalette: true });
    for (const path of paths.slice(1)) {
      await page.evaluate((path) => window.__marxyHandle.open(path), path);
      await page.waitForFunction((path) => window.__marxyHandle.currentPath() === path, path);
    }
    // `old` is there again under its own name; `gone` went, and a file with the very same bytes came.
    await page.evaluate(async ({ old, gone }) => {
      const { shell } = window.__marxyHandle;
      shell.emit([{ kind: 'renamed', path: old, to: `${old}~` }]);
      const bytes = await shell.peekFile(gone);
      shell.remove(gone);
      await shell.writeFileAtomic('/r/alike.md', bytes);
      shell.emit([{ kind: 'removed', path: gone }, { kind: 'created', path: '/r/alike.md' }]);
      await window.__marxyHandle.panes().renames.hear([]);
    }, { old, gone });
    assert.deepEqual(await page.evaluate(tabPaths), paths);
    await page.evaluate((gone) => {
      const tabs = window.__marxyHandle.frame().tabs;
      return tabs.show(tabs.model.byPath(gone).id);
    }, gone);
    await page.waitForFunction(() => document.body.textContent.includes('Nothing is at this path now.'), undefined, { timeout: 8000 });
  } finally {
    await browser.close();
  }
});

test("a picture's own watch is enough for a tab never shown to follow", async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const [front, back, now, dot] = ['/r/a.md', '/r/back.md', '/r/now.md', '/p/dot.png'];
    const layout = { version: 1, columns: [{ path: front, mode: 'rendered' }], ratio: 0.5, focused: 0, tabs: [front, back] };
    await bootApp(page, { [front]: b64(longMd), [back]: b64(longMd), [dot]: b64(png), '/data/layout.json': json(layout) }, [], { mountPalette: true });
    await eventually(page, (want) => window.__marxyHandle.frame().tabs.model.tabs.map((t) => t.path).join() === want, [front, back].join(), 'the saved row is back');
    // The memory shell tells every watch everything: only the picture's folder watch is told here.
    await page.evaluate(async (dot) => {
      const { shell } = window.__marxyHandle;
      const watch = shell.watch.bind(shell);
      shell.watch = (root, onEvents, opts) => {
        if (root === '/p' && opts?.recursive !== true) window.__pictureHears = onEvents;
        return watch(root, onEvents, opts);
      };
      await window.__marxyHandle.open(dot);
    }, dot);
    await page.waitForFunction(() => typeof window.__pictureHears === 'function', undefined, { timeout: 8000 });
    await page.evaluate(({ back, now }) => {
      window.__marxyHandle.shell.remove(back);
      window.__pictureHears([{ kind: 'renamed', path: back, to: now }]);
    }, { back, now });
    await eventually(page, (want) => window.__marxyHandle.frame().tabs.model.tabs.map((t) => t.path).join() === want, [front, dot, now].join(), 'the tab has the new name');
  } finally {
    await browser.close();
  }
});

test('files renamed in one go each keep their note and their choice of Source: the page in front and two tabs left a moment ago', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const paths = ['/r/x.md', '/r/u.md', '/r/front.md'];
    const bytes = Buffer.from('# Page\n\nText.\n');
    const notes = Object.fromEntries(paths.map((path) => [path, [{ l0: 2, l1: 3, key: 'Text.', text: `on ${path}` }]]));
    await bootApp(page, { ...Object.fromEntries(paths.map((path) => [path, b64(bytes)])), '/data/notes.json': json({ version: 1, files: notes }), '/data/readings.json': json({ version: 1, parts: {}, source: paths }) }, [paths[0]], { mountPalette: true });
    for (const path of paths.slice(1)) {
      await page.evaluate((path) => window.__marxyHandle.open(path), path);
      await page.waitForFunction((path) => window.__marxyHandle.currentPath() === path, path);
    }
    const named = (path) => path.replace('/r/', '/r/new-');
    await page.evaluate(async ({ pairs, bytes }) => {
      const { shell } = window.__marxyHandle;
      for (const [from, to] of pairs) {
        shell.remove(from);
        await shell.writeFileAtomic(to, new Uint8Array(bytes));
      }
      shell.emit(pairs.map(([path, to]) => ({ kind: 'renamed', path, to })));
    }, { pairs: paths.map((path) => [path, named(path)]), bytes: [...bytes] });
    await page.waitForFunction((path) => window.__marxyHandle.currentPath() === path, named('/r/front.md'), { timeout: 8000 });
    await eventually(page, async (want) => {
      const files = JSON.parse(new TextDecoder().decode(await window.__marxyHandle.shell.peekFile('/data/notes.json'))).files;
      return JSON.stringify(Object.entries(files).map(([path, list]) => [path, list.map((n) => n.text).join()]).sort()) === want;
    }, JSON.stringify(paths.map((path) => [named(path), `on ${path}`]).sort()), 'every note is on its own file under the new name');
    // What a move lands on loses its choices, so a rename carried twice as two moves would drop the ones it has just brought.
    await eventually(page, async (want) => {
      const { source } = JSON.parse(new TextDecoder().decode(await window.__marxyHandle.shell.peekFile('/data/readings.json')));
      return JSON.stringify([...(source ?? [])].sort()) === want;
    }, JSON.stringify(paths.map(named).sort()), 'every choice of Source is under the new name');
    assert.deepEqual(await page.evaluate(tabPaths), paths.map(named));
  } finally {
    await browser.close();
  }
});

test('a tab left a moment ago follows its file to another folder of the project, with a change not yet saved', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const [clean, changed, front] = ['/r/clean.md', '/r/changed.md', '/r/front.md'];
    const bytes = Buffer.from('# Bee\n');
    await bootApp(page, { [clean]: b64(bytes), [changed]: b64(bytes), [front]: b64(longMd) }, [clean], { mountPalette: true });
    await page.evaluate((path) => window.__marxyHandle.open(path), changed);
    await page.waitForFunction((path) => window.__marxyHandle.currentPath() === path, changed);
    await page.evaluate(async (path) => {
      const { storeToStage } = await import('/src/left/held.ts');
      const store = await storeToStage(window.__marxyHandle, path);
      await store.apply({ range: { file: path, start: 2, end: 5 }, replacement: 'Wasp', label: 'replace' });
      await window.__marxyHandle.open('/r/front.md');
    }, changed);
    await page.waitForFunction((path) => window.__marxyHandle.currentPath() === path, front);
    const named = (path) => path.replace('/r/', '/r/sub/');
    // The folder's own watch hears each file go; only the project's hears where to.
    await page.evaluate(async ({ pairs, bytes }) => {
      const { shell } = window.__marxyHandle;
      // A write makes no folder, so the one the files go to is there first.
      shell.plant('/r/sub/here.md', new Uint8Array(bytes));
      for (const [from, to] of pairs) {
        shell.remove(from);
        shell.plant(to, new Uint8Array(bytes));
      }
      shell.emit(pairs.map(([path]) => ({ kind: 'removed', path })));
      await window.__marxyHandle.panes().renames.hear(pairs.map(([path, to]) => ({ kind: 'renamed', path, to })));
    }, { pairs: [clean, changed].map((path) => [path, named(path)]), bytes: [...bytes] });
    assert.deepEqual((await page.evaluate(tabPaths)).sort(), [front, named(changed), named(clean)].sort());
    for (const [path, text] of [[named(clean), '# Bee\n'], [named(changed), '# Wasp\n']]) {
      await page.evaluate((path) => window.__marxyHandle.open(path), path);
      await page.waitForFunction(({ path, text }) => window.__marxyHandle.currentPath() === path && window.__marxyHandle.panes().focused.content.store()?.snapshot().buffer.text === text, { path, text }, { timeout: 8000 });
    }
  } finally {
    await browser.close();
  }
});

test('a file changed by a replace that no page has shown takes its change to the new name', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const [a, b, c] = ['/r/a.md', '/r/b.md', '/r/c.md'];
    const bytes = Buffer.from('# Bee\n');
    await bootApp(page, { [a]: b64(longMd), [b]: b64(bytes) }, [a], { mountPalette: true });
    await page.evaluate(async (b) => {
      const { storeToStage } = await import('/src/left/held.ts');
      const store = await storeToStage(window.__marxyHandle, b);
      await store.apply({ range: { file: b, start: 2, end: 5 }, replacement: 'Wasp', label: 'replace' });
    }, b);
    await eventually(page, (b) => window.__marxyHandle.frame().tabs.model.tabs.some((t) => t.path === b), b, 'the changed file is a tab');
    await page.evaluate((b) => window.__marxyHandle.shell.remove(b), b);
    await renameOnDisk(page, b, c, bytes);
    await eventually(page, ({ a, c }) => {
      const { stores } = window.__marxyHandle.panes();
      return window.__marxyHandle.frame().tabs.model.tabs.map((t) => t.path).join() === [a, c].join() && stores.held('/r/b.md') === null && stores.held(c)?.snapshot().dirty === true;
    }, { a, c }, 'the tab and the change are at the new name');
    await page.evaluate((c) => window.__marxyHandle.open(c), c);
    await page.waitForFunction((c) => window.__marxyHandle.currentPath() === c && window.__marxyHandle.panes().focused.content.store()?.snapshot().buffer.text === '# Wasp\n', c, { timeout: 8000 });
  } finally {
    await browser.close();
  }
});

test('a file opened under another spelling of its path is the one file, and what was kept under each spelling is put together', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const [front, real, lower, upper] = ['C:/r/front.md', 'C:/r/Notes.md', 'c:/r/notes.md', 'C:/R/NOTES.md'];
    const note = (text, l0) => ({ l0, l1: l0 + 1, key: 'Text.', text });
    await bootApp(
      page,
      {
        [front]: b64(longMd),
        [real]: b64(Buffer.from('# Notes\n\nText.\n')),
        '/data/notes.json': json({ version: 1, files: { [lower]: [note('one', 3)], [real]: [note('two', 1)] } }),
        '/data/trust.json': json({ version: 1, documents: { [upper]: { html: true, at: 1 } } }),
      },
      [front],
      { mountPalette: true },
    );
    await page.evaluate(({ real, lower }) => {
      const { palette } = window.__marxyHandle;
      palette.togglePin(real);
      palette.togglePin(lower);
    }, { real, lower });
    for (const asked of [lower, upper, real]) {
      await page.evaluate((path) => window.__marxyHandle.open(path), asked);
      await page.waitForFunction((real) => window.__marxyHandle.currentPath() === real, real, { timeout: 8000 });
    }
    assert.deepEqual((await page.evaluate(tabPaths)).filter((path) => path !== front), [real], 'one tab');
    await eventually(page, ({ real, front }) => {
      const s = window.__marxyHandle.palette.session;
      return s.pinned.join() === real && s.mru.filter((path) => path !== front).join() === real;
    }, { real, front }, 'one line in Recent and one pin');
    await eventually(page, async (real) => {
      const read = async (p) => JSON.parse(new TextDecoder().decode(await window.__marxyHandle.shell.peekFile(p)));
      const [notes, trust] = [await read('/data/notes.json'), await read('/data/trust.json')];
      return Object.keys(notes.files).join() === real && notes.files[real].map((n) => n.text).join() === 'two,one' && Object.keys(trust.documents).join() === real;
    }, real, 'both notes, in the order of their lines, and the trust are under the name on disk');
  } finally {
    await browser.close();
  }
});

test('the open file asked for again under another spelling stays as it is, with what was typed in it and nothing asked', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    const real = 'C:/r/Notes.md';
    await bootApp(page, { [real]: b64(Buffer.from('# Bee\n')) }, [real], { mountPalette: true });
    const seen = await page.evaluate(async (real) => {
      const handle = window.__marxyHandle;
      const store = handle.panes().focused.content.store();
      await store.apply({ range: { file: real, start: 2, end: 5 }, replacement: 'Wasp', label: 'typed' });
      await handle.open('c:/r/notes.md');
      const now = handle.panes().focused.content.store();
      return { path: handle.currentPath(), same: now === store, text: now.snapshot().buffer.text, dirty: now.snapshot().dirty, asked: document.body.textContent.includes('Open without saving') };
    }, real);
    assert.deepEqual(seen, { path: real, same: true, text: '# Wasp\n', dirty: true, asked: false });
  } finally {
    await browser.close();
  }
});

test('where case tells files apart, two files whose names differ only in case keep a tab, a line in Recent and a pin each', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const [a, b] = ['/r/README.md', '/r/readme.md'];
    await bootApp(page, { [a]: b64(Buffer.from('# Upper\n')), [b]: b64(Buffer.from('# Lower\n')) }, [a], { mountPalette: true });
    await page.evaluate(({ a, b }) => {
      window.__marxyHandle.palette.togglePin(a);
      window.__marxyHandle.palette.togglePin(b);
      return window.__marxyHandle.open(b);
    }, { a, b });
    await page.waitForFunction((b) => window.__marxyHandle.currentPath() === b, b, { timeout: 8000 });
    const seen = await page.evaluate(() => {
      const s = window.__marxyHandle.palette.session;
      return { mru: [...s.mru].sort(), pinned: [...s.pinned].sort(), tabs: window.__marxyHandle.frame().tabs.model.tabs.map((t) => t.path).sort() };
    });
    assert.deepEqual(seen, { mru: [a, b], pinned: [a, b], tabs: [a, b] });
  } finally {
    await browser.close();
  }
});

test('a Windows file renamed only in the case is followed by its page', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    const [a, b] = ['C:/r/notes.md', 'C:/r/Notes.md'];
    await bootApp(page, { [a]: b64(longMd) }, [a], { mountPalette: true });
    await page.evaluate((a) => {
      window.__marxyHandle.palette.togglePin(a);
      window.__marxyHandle.shell.remove(a);
    }, a);
    await renameOnDisk(page, a, b, longMd);
    await page.waitForFunction((b) => window.__marxyHandle.currentPath() === b, b, { timeout: 8000 });
    await eventually(page, (b) => {
      const s = window.__marxyHandle.palette.session;
      return s.pinned.join() === b && s.mru.join() === b;
    }, b, 'the pin and Recent have the new name only');
  } finally {
    await browser.close();
  }
});

test('a folder of the project renamed by another program takes the pin, the line in Recent, the note and the trust of a file with no tab', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    const [front, a, b] = ['/r/front.md', '/r/old/a.md', '/r/new/a.md'];
    const bytes = Buffer.from('# Bee\n');
    await bootApp(
      page,
      {
        [front]: b64(longMd),
        [a]: b64(bytes),
        '/data/notes.json': json({ version: 1, files: { [a]: [{ l0: 1, l1: 2, key: '# Bee', text: 'keep me' }] } }),
        '/data/trust.json': json({ version: 1, documents: { [a]: { html: true, at: 1 } } }),
      },
      [front],
      { mountPalette: true },
    );
    await page.evaluate(async ({ a, b, bytes }) => {
      const { shell, palette, panes } = window.__marxyHandle;
      palette.togglePin(a);
      shell.plant(b, new Uint8Array(bytes));
      shell.remove(a);
      await panes().renames.hear([{ kind: 'renamed', path: a, to: b }]);
    }, { a, b, bytes: [...bytes] });
    await eventually(page, (b) => window.__marxyHandle.palette.session.pinned.join() === b, b, 'the pin follows');
    await eventually(page, async (b) => {
      const read = async (p) => JSON.parse(new TextDecoder().decode(await window.__marxyHandle.shell.peekFile(p)));
      return Object.keys((await read('/data/notes.json')).files).join() === b && Object.keys((await read('/data/trust.json')).documents).join() === b;
    }, b, 'the note and the trust follow');
    assert.deepEqual(await page.evaluate(tabPaths), [front], 'and no tab is opened for it');
  } finally {
    await browser.close();
  }
});
