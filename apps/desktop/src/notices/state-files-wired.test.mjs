// The wiring: a state file the folder refuses, or one set aside, reaches the reader as a notice through the real launch,
// not only through the reporter. A refused write is said once however often it is tried again; one still refused when the
// window closes is said as it goes and again at the next launch. The real app over the memory shell, in WebKit.
import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { after, test as nodeTest } from 'node:test';
import { webkit } from 'playwright';
import { launchWebkit } from '../../../../scripts/playwright-webkit.mjs';
import { bootTwoPanes, closeHarness } from '../../test/support/two-pane.mjs';

const skip = !existsSync(webkit.executablePath()) && process.env.MARXY_BROWSER_TESTS_REQUIRED !== '1'
  ? 'Playwright WebKit is not installed here; MARXY_BROWSER_TESTS_REQUIRED=1 makes this a failure'
  : false;
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

// The core module the app's own boot points at the notice area: the same instance, through Vite's /@fs.
const root = fileURLToPath(new URL('../../../../', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const CORE_STATE = `/@fs${root.startsWith('/') ? '' : '/'}${root}/packages/core/src/position/state-file.ts`;

const prose = '# Title\n\nA paragraph of plain prose, long enough to be a document and no more than that.\n';
const files = { '/r/a.md': prose };

async function withPage(extra, fn) {
  const browser = await launchWebkit();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await bootTwoPanes(page, { files: { ...files, ...extra }, open: ['/r/a.md'], refusable: true });
    await fn(page);
  } finally {
    await browser.close();
  }
}

const notices = (page, pattern) =>
  page.evaluate(
    (source) =>
      [...document.querySelectorAll('.marxy-notice[data-notice-kind="error"]')]
        .map((n) => n.textContent.trim())
        .filter((t) => new RegExp(source).test(t)),
    pattern,
  );

// Writes the kept data folder's file through the app's own state-file module, with the folder refusing.
const tryWrite = (page, name) =>
  page.evaluate(
    async ({ name, core }) => {
      const mod = await import(core);
      return mod.writeStateFile(window.__marxyHandle.shell, `/data/${name}`, new Uint8Array([49]), name);
    },
    { name, core: CORE_STATE },
  );

test('a write the folder refuses is said once in the app, however often it is tried again', async () => {
  await withPage({}, async (page) => {
    await page.evaluate(() => { window.__refuse = true; });
    for (let i = 0; i < 3; i++) assert.equal(await tryWrite(page, 'wired.json'), false);
    const said = await notices(page, 'wired\\.json could not be saved');
    assert.equal(said.length, 1, said.join(' | '));
  });
});

test('a state file that did not parse is set aside and said in the app', async () => {
  await withPage({}, async (page) => {
    const said = await page.evaluate(async (core) => {
      const mod = await import(core);
      const bytes = new TextEncoder().encode('{{');
      await mod.setAsideAndRestart(window.__marxyHandle.shell, '/data/aside.json', bytes, null, 'aside.json');
      return [...document.querySelectorAll('.marxy-notice[data-notice-kind="error"]')].map((n) => n.textContent.trim());
    }, CORE_STATE);
    assert.equal(said.filter((t) => /aside\.json could not be read: the old file was kept/.test(t)).length, 1, said.join(' | '));
  });
});

test('a real choice refused by the folder is said at close, and again at the next launch', async () => {
  await withPage({}, async (page) => {
    await page.evaluate(async () => {
      window.__refuse = true;
      const { choosePart } = await import('/src/render/parts.ts');
      choosePart('/r/a.md', 'x\u00000', 'written');
      await window.__marxyHandle.shell.confirmClose();
    });
    assert.equal((await notices(page, 'readings\\.json could not be saved')).length, 1);
    const kept = await page.evaluate(() => localStorage.getItem('marxy:state-problems-at-close'));
    assert.match(kept ?? '', /readings\.json could not be saved/);
    // The next launch, in the same storage.
    await page.evaluate(async () => {
      const { sayPendingStateProblems } = await import('/src/notices/state-files.ts');
      sayPendingStateProblems();
    });
    assert.equal((await notices(page, 'When the window last closed: readings\\.json could not be saved')).length, 1);
    assert.equal(await page.evaluate(() => localStorage.getItem('marxy:state-problems-at-close')), null);
  });
});
