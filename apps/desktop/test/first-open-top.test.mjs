// A file opened for the first time starts at its top, not at the offset the previous document was left at, whether
// it is opened by a command or by a link; a file with a kept place (reopened, or reached by a link to a heading)
// still lands there. WebKit, the memory shell, the page scrolling as the window.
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
// The Windows window is a Chromium: the same case runs on it and on WebKit.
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

const body = (n) => Array.from({ length: 200 }, (_, i) => `Paragraph ${n}-${i} lorem ipsum dolor sit amet.\n`).join('\n');
const FILES = {
  '/r/a.md': `# A

${body('a')}
[to b](b.md)

[to deep](c.md#deep)
`,
  '/r/b.md': `# B\n\n${body('b')}`,
  '/r/c.md': `# C\n\n${body('c')}\n## Deep\n\nThe deep place.\n\n${body('c2')}`,
  '/r/d.md': `# D\n\n${body('d')}`,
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
  await page.waitForTimeout(800);
}

const open = async (page, path) => {
  await page.evaluate((p) => window.__h.open(p), path);
  await page.waitForTimeout(900);
};
const y = (page) => page.evaluate(() => window.scrollY);
const scrollTo = async (page, top) => {
  await page.evaluate((t) => window.scrollTo(0, t), top);
  await page.waitForTimeout(500);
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
    // The page is mounted in chunks: wait until the foot's link is there, then bring it into view.
    await page.waitForFunction(() => [...document.querySelectorAll('article a')].some((a) => a.textContent === 'to b'));
    await page.waitForTimeout(1000);
    await page.evaluate(() => {
      const a = [...document.querySelectorAll('article a')].find((x) => x.textContent === 'to b');
      window.scrollTo(0, a.getBoundingClientRect().top + window.scrollY - 300);
    });
    await page.waitForTimeout(500);
    assert.ok((await y(page)) > 3000);
    await page.click('article a:has-text("to b")');
    await page.waitForTimeout(1200);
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
    await page.evaluate(() => {
      const a = [...document.querySelectorAll('article a')].find((x) => x.textContent === 'to deep');
      window.scrollTo(0, a.getBoundingClientRect().top + window.scrollY - 300);
    });
    await page.waitForTimeout(500);
    const left = await y(page);
    await page.click('article a:has-text("to deep")');
    await page.waitForTimeout(1500);
    const deep = await page.evaluate(() => {
      const h = [...document.querySelectorAll('article h2')].find((e) => e.textContent === 'Deep');
      return { top: h ? h.getBoundingClientRect().top : null, y: window.scrollY };
    });
    assert.ok(deep.top !== null && deep.top >= 0 && deep.top < 400 && deep.y > 1000, JSON.stringify(deep));
    // Back to the file left, at the place it was left.
    await page.keyboard.press('Alt+ArrowLeft');
    await page.waitForTimeout(1200);
    assert.ok(Math.abs((await y(page)) - left) < 400, `back at ${await y(page)}, left ${left}`);
  } finally {
    await browser.close();
  }
});
