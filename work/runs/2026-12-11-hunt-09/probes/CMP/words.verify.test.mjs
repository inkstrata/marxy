import { after, test as nodeTest } from 'node:test';
import { launchWebkit } from '../../../scripts/playwright-webkit.mjs';
import { bootTwoPanes, closeHarness } from './support/two-pane.mjs';
const test = (name, fn) => nodeTest(name, fn);
after(() => closeHarness());
const A = '/d/a.md';
const words = (n) => Array.from({ length: n }, (_, i) => `abcd${String.fromCharCode(97 + (i % 26))}`).join(' ');
test('words', async () => {
  const browser = await launchWebkit();
  try {
    for (const n of [100, 160, 170, 190]) {
      const page = await browser.newPage({ viewport: { width: 1470, height: 700 } });
      const body = `# T\n\n${words(n)}\n`;
      await bootTwoPanes(page, { files: { [A]: body }, open: [A], guard: true });
      await page.waitForSelector('#doc h1');
      const r = await page.evaluate(async (w) => {
        const store = window.__marxyHandle.panes().panes[0].content.store();
        const s = store.snapshot();
        const at = new TextDecoder().decode(s.buffer.bytes).indexOf('abcdf ');
        await store.apply({ range: { file: s.path, start: at, end: at + 5 }, replacement: new TextEncoder().encode('CHANGED'), label: 'x', baseVersion: s.version });
        const { buildAppContext } = await import('/src/selection/bind.ts');
        const ctx = buildAppContext(window.__marxyHandle);
        await window.__marxyHandle.commands().find((c) => c.id === 'compare.unsaved').run(ctx);
        await new Promise((r) => setTimeout(r, 1500));
        return { del: document.querySelectorAll('.marxy-diff-del-word').length, add: document.querySelectorAll('.marxy-diff-add-word').length, chars: w };
      }, n);
      console.log(`words=${n} chars=${body.length}`, JSON.stringify(r));
      await page.close();
    }
  } finally { await browser.close(); }
});
