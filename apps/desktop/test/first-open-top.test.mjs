// A file opened for the first time starts at its top, not at the offset the previous document was left at, whether
// it is opened by a command or by a link; a file with a kept place (reopened, or reached by a link to a heading)
// still lands there; so does a session transcript, which is drawn by its own view. The memory shell, the page scrolling
// as the window, run on WebKit and on Chromium (the Windows window's engine; the bug shows in Chromium only).
import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, test as nodeTest } from 'node:test';
import { chromium, webkit } from 'playwright';
import { createServer } from './support/shared-vite.mjs';
import { launchOptions, launchWebkit } from '../../../scripts/playwright-webkit.mjs';
import { fileURLToPath } from 'node:url';

const skip = !existsSync(webkit.executablePath()) && process.env.MARXY_BROWSER_TESTS_REQUIRED !== '1'
  ? 'Playwright WebKit is not installed here; MARXY_BROWSER_TESTS_REQUIRED=1 makes this a failure'
  : false;
async function launchChromium() {
  try {
    return await chromium.launch(launchOptions({ channel: 'msedge' }));
  } catch {
    return chromium.launch(launchOptions());
  }
}
const noChromium = !existsSync(chromium.executablePath()) && process.env.MARXY_BROWSER_TESTS_REQUIRED !== '1' ? 'neither a system Edge nor Playwright Chromium is here' : false;
const engines = [['WebKit', launchWebkit, skip], ['Chromium', launchChromium, noChromium]];
const test = (name, fn) => {
  for (const [engine, launch, why] of engines) nodeTest(`${name} (${engine})`, { skip: why, timeout: 120_000 }, () => fn(launch));
};

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
let serverPromise;
let closeServer = () => {};
after(() => closeServer());

async function base() {
  serverPromise ??= (async () => {
    const root = join(repoRoot, 'apps', 'desktop');
    const server = await createServer({
      root,
      configFile: join(root, 'vite.config.ts'),
      logLevel: 'silent',
      server: { port: 0, strictPort: false, host: '127.0.0.1' },
    });
    await server.listen();
    closeServer = () => server.close();
    return `http://127.0.0.1:${server.config.server.port}/`;
  })();
  return serverPromise;
}

const line = (o) => JSON.stringify(o);
/** A session long enough to scroll: 60 exchanges, each a prompt, a reply with a tool call, and its result. */
const LONG = Array.from({ length: 60 }, (_, i) => [
  line({ type: 'user', message: { role: 'user', content: `Prompt number ${i + 1}: what does step ${i + 1} do?` } }),
  line({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: `Step ${i + 1} reads the file.\n\nIt then writes **${i + 1}** lines of output and stops.` }, { type: 'tool_use', id: `t${i}`, name: 'Bash', input: { command: `run --step ${i + 1}` } }] } }),
  line({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `t${i}`, content: `ok ${i + 1}\ndone` }] } }),
].join('\n')).join('\n') + '\n';
const body = (n) => Array.from({ length: 200 }, (_, i) => `Paragraph ${n}-${i} lorem ipsum dolor sit amet.\n`).join('\n');
const plain = (tag) => Array.from({ length: 3000 }, (_, i) => `line ${tag} ${i + 1} some text to fill the row`).join('\n') + '\n';
const FILES = {
  '/r/a.md': `# A\n\n${body('a')}\n[to b](b.md)\n\n[to deep](c.md#deep)\n`,
  '/r/b.md': `# B\n\n${body('b')}`,
  '/r/c.md': `# C\n\n${body('c')}\n## Deep\n\nThe deep place.\n\n${body('c2')}`,
  '/r/d.md': `# D\n\n${body('d')}`,
  '/t/p.txt': plain('p'),
  '/t/q.txt': plain('q'),
  '/t/r.txt': plain('r'),
  '/s/long.jsonl': LONG,
  '/config': '[[kind]]\nglob = "/s/**"\nis = "transcript"\nread = true\n',
};

async function boot(page) {
  await page.addInitScript(() => { globalThis.process = { env: {} }; });
  await page.goto(`${await base()}test/palette-boot.html`);
  await page.waitForFunction(() => typeof window.marxyPaletteBoot?.start === 'function', undefined, { timeout: 15_000 });
  await page.evaluate(async ({ files }) => {
    const enc = new TextEncoder();
    const b64 = {};
    for (const [p, t] of Object.entries(files)) b64[p] = btoa(String.fromCharCode(...enc.encode(t)));
    const { handle } = await window.marxyPaletteBoot.start(b64, ['/r/a.md']);
    window.__h = handle;
  }, { files: FILES });
  await page.waitForFunction(() => window.__h.panes().focused.path() === '/r/a.md' && document.querySelector('article')?.childElementCount > 0);
  await settled(page);
}

/** Waits until the page stops changing: its height, its scroll and its block count the same for 30 frames. */
const settled = (page) =>
  page.evaluate(async () => {
    const sig = () => `${document.documentElement.scrollHeight}/${window.scrollY}/${document.querySelectorAll('article *').length}`;
    let last = sig();
    let same = 0;
    for (let frames = 0; same < 30 && frames < 600; frames++) {
      await new Promise((r) => requestAnimationFrame(r));
      const now = sig();
      same = now === last ? same + 1 : 0;
      last = now;
    }
  });
const open = async (page, path) => {
  await page.evaluate((p) => window.__h.open(p), path);
  await page.waitForFunction((p) => window.__h.panes().focused.path() === p && document.querySelector('article')?.childElementCount > 0, path);
  await settled(page);
};
const y = (page) => page.evaluate(() => window.scrollY);
const scrollTo = async (page, top) => {
  await page.evaluate((t) => window.scrollTo(0, t), top);
  await settled(page);
};
/** Scrolls so that the link with this text sits 300 px down the window, and returns where the page is. */
const scrollToLink = async (page, text) => {
  await page.waitForFunction((t) => [...document.querySelectorAll('article a')].some((a) => a.textContent === t), text);
  await settled(page);
  const top = await page.evaluate((t) => {
    const a = [...document.querySelectorAll('article a')].find((x) => x.textContent === t);
    return a.getBoundingClientRect().top + window.scrollY - 300;
  }, text);
  await scrollTo(page, top);
  return y(page);
};

test('a file opened for the first time starts at its top', async (launch) => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    await boot(page);
    await scrollTo(page, 3000);
    assert.ok((await y(page)) >= 2900);
    await open(page, '/r/d.md');
    assert.equal(await y(page), 0);
  } finally {
    await browser.close();
  }
});

test('a link to a file never opened lands at its top', async (launch) => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    await boot(page);
    assert.ok((await scrollToLink(page, 'to b')) > 3000);
    await page.click('article a:has-text("to b")');
    await page.waitForFunction(() => window.__h.panes().focused.path() === '/r/b.md' && document.querySelector('article h1')?.textContent === 'B');
    await settled(page);
    assert.equal(await y(page), 0);
  } finally {
    await browser.close();
  }
});

test('a reopened file and a link to a heading still land on their place', async (launch) => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    await boot(page);
    await scrollTo(page, 2500);
    const kept = await y(page);
    await open(page, '/r/d.md');
    assert.equal(await y(page), 0);
    await open(page, '/r/a.md');
    assert.ok(Math.abs((await y(page)) - kept) < 60, `reopened at ${await y(page)}, kept ${kept}`);
    // A link to a heading of a file never opened, clicked from further down the file.
    const left = await scrollToLink(page, 'to deep');
    await page.click('article a:has-text("to deep")');
    await page.waitForFunction(() => window.__h.panes().focused.path() === '/r/c.md' && document.querySelector('article h2') !== null);
    await settled(page);
    const deep = await page.evaluate(() => {
      const h = [...document.querySelectorAll('article h2')].find((e) => e.textContent === 'Deep');
      return { top: h ? h.getBoundingClientRect().top : null, y: window.scrollY };
    });
    assert.ok(deep.top !== null && deep.top >= 0 && deep.top < 400 && deep.y > 1000, JSON.stringify(deep));
    // Back to the file left, at the place it was left.
    await page.keyboard.press('Alt+ArrowLeft');
    await page.waitForFunction(() => window.__h.panes().focused.path() === '/r/a.md');
    await settled(page);
    assert.ok(Math.abs((await y(page)) - left) < 400, `back at ${await y(page)}, left ${left}`);
  } finally {
    await browser.close();
  }
});

test('a session transcript opened for the first time starts at its top', async (launch) => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    await boot(page);
    await scrollTo(page, 3000);
    await page.evaluate((p) => window.__h.open(p), '/s/long.jsonl');
    await page.waitForFunction(() => window.__h.panes().focused.path() === '/s/long.jsonl' && document.querySelector('article [data-marxy-derived]') !== null);
    await settled(page);
    assert.equal(await y(page), 0);
  } finally {
    await browser.close();
  }
});

const focusedIs = (page, path) =>
  page.waitForFunction((p) => window.__h.panes().focused.path() === p && document.querySelector('article')?.childElementCount > 0, path);
const near = (got, want, what) => assert.ok(Math.abs(got - want) < 120, `${what}: at ${got}, kept ${want}`);

test('Forward lands on the place a plain text file was left at, and Back after it on the place of the file it left', async (launch) => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    await boot(page);
    await open(page, '/t/p.txt');
    await scrollTo(page, 2500);
    const keptP = await y(page);
    await open(page, '/t/q.txt');
    await scrollTo(page, 1500);
    const keptQ = await y(page);
    assert.ok(keptP > 2000 && keptQ > 1000 && keptQ < 2000, `scrolled to ${keptP}, ${keptQ}`);
    await page.keyboard.press('Alt+ArrowLeft');
    await focusedIs(page, '/t/p.txt');
    await settled(page);
    near(await y(page), keptP, 'Back');
    await page.keyboard.press('Alt+ArrowRight');
    await focusedIs(page, '/t/q.txt');
    await settled(page);
    near(await y(page), keptQ, 'Forward');
    await page.keyboard.press('Alt+ArrowLeft');
    await focusedIs(page, '/t/p.txt');
    await settled(page);
    near(await y(page), keptP, 'Back after Forward');
  } finally {
    await browser.close();
  }
});

test('a closed plain text tab reopened with Mod+Shift+T lands on the place it was closed at', async (launch) => {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
    await boot(page);
    await open(page, '/t/p.txt');
    await scrollTo(page, 2500);
    const kept = await y(page);
    assert.ok(kept > 2000, `scrolled to ${kept}`);
    await open(page, '/t/q.txt');
    await page.keyboard.press('Alt+w');
    await focusedIs(page, '/t/p.txt');
    await settled(page);
    await open(page, '/t/r.txt');
    await page.keyboard.press('Alt+w');
    await focusedIs(page, '/t/p.txt');
    await settled(page);
    await page.keyboard.press('Alt+w');
    await focusedIs(page, '/r/a.md');
    await settled(page);
    await page.keyboard.press('Control+Shift+t');
    await focusedIs(page, '/t/p.txt');
    await settled(page);
    near(await y(page), kept, 'Reopen');
  } finally {
    await browser.close();
  }
});
