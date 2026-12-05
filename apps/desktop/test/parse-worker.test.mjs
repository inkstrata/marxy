// A large Markdown file is parsed in the parse worker, not on the page. The worker once never started in the browser
// build (a dependency's browser build reads `document` when imported), the page quietly parsed in slices instead, and
// nothing failed. The `parsed` mark says which way the parse was made; with no Worker the page parses in slices.
import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { after, test as nodeTest } from 'node:test';
import { webkit } from 'playwright';
import { launchWebkit } from '../../../scripts/playwright-webkit.mjs';
import { b64, harnessBase, closeHarness } from './support/two-pane.mjs';

const skip = !existsSync(webkit.executablePath()) && process.env.MARXY_BROWSER_TESTS_REQUIRED !== '1'
  ? 'Playwright WebKit is not installed here; MARXY_BROWSER_TESTS_REQUIRED=1 makes this a failure'
  : false;
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

/** Paragraphs with named character references (the decoder the worker once could not load), about 400 KB. */
const DOC = Buffer.from(Array.from({ length: 4000 }, (_, i) => `Paragraph ${i} with &amp; &copy; &hearts; and some words to fill the line out.`).join('\n\n') + '\n');

async function openLarge({ withWorker }) {
  const browser = await launchWebkit();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    // No Worker at all, as in an engine or a policy that refuses one.
    if (!withWorker) await page.addInitScript(() => { Object.defineProperty(window, 'Worker', { value: undefined }); });
    const base = await harnessBase();
    await page.goto(`${base}app.html`);
    await page.waitForFunction(() => typeof window.marxyApp?.start === 'function');
    return await page.evaluate(async (data) => {
      const raw = atob(data);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const { createMemoryShell } = await import('/src/shell/memory.ts');
      const shell = createMemoryShell({ '/docs/big.md': bytes });
      const { startApp } = await import('/src/app.ts');
      const handle = await startApp(shell, { argv: ['/docs/big.md'] });
      await handle.ready;
      await handle.contentComplete();
      const parsed = shell.calls.find((c) => c.method === 'mark' && c.args[0] === 'parsed');
      return { parsed: parsed?.args[2] ?? null, text: document.getElementById('doc').firstElementChild.textContent };
    }, b64(DOC));
  } finally {
    await browser.close();
  }
}

test('a large Markdown file is parsed in the worker, and its entities decode', async () => {
  const seen = await openLarge({ withWorker: true });
  assert.equal(seen.parsed, 'worker', `the parse was made in ${seen.parsed}`);
  assert.match(seen.text, /& © ♥/);
});

test('with no Worker, a large Markdown file is parsed on the page in slices, to the same text', async () => {
  const seen = await openLarge({ withWorker: false });
  assert.match(seen.parsed ?? '', /^slices=\d+$/, `the parse was made in ${seen.parsed}`);
  assert.match(seen.text, /& © ♥/);
});
