import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { after, test as nodeTest } from 'node:test';
import { webkit } from 'playwright';
import { launchWebkit } from '../../../scripts/playwright-webkit.mjs';
import { bootTwoPanes, closeHarness } from './support/two-pane.mjs';
const skip = false;
const test = (name, fn) => nodeTest(name, { skip }, fn);
after(() => closeHarness());
const A = '/d/a.md';
const BODY = '# Title\n\nline one\n\nline two\n\nline three\n';
test('prev disk after own save', async () => {
  const browser = await launchWebkit();
  try {
    const page = await browser.newPage({ viewport: { width: 1470, height: 700 } });
    await bootTwoPanes(page, { files: { [A]: BODY }, open: [A], guard: true });
    await page.waitForSelector('#doc h1');
    await page.evaluate(() => window.__outside('/d/a.md', '# Title\n\nline one\n\nline TWO\n\nline three\n'));
    await page.waitForFunction(`window.__marxyHandle.panes().panes[0].content.store().snapshot().previousDisk !== null`);
    const r = await page.evaluate(async () => {
      const store = window.__marxyHandle.panes().panes[0].content.store();
      const s = store.snapshot();
      const own = async (t) => { const c = store.snapshot(); await store.apply({ range: { file: c.path, start: c.buffer.bytes.length, end: c.buffer.bytes.length }, replacement: new TextEncoder().encode(t), label: 'x', baseVersion: c.version }); return store.save(); };
      const saved = await own('FIRST OWN\n'); const saved2 = await own('SECOND OWN\n');
      const { buildAppContext } = await import('/src/selection/bind.ts');
      const ctx = buildAppContext(window.__marxyHandle);
      const cmd = window.__marxyHandle.commands().find((c) => c.id === 'compare.since-reload');
      const listed = cmd.when(ctx);
      await cmd.run(ctx);
      await new Promise((r) => setTimeout(r, 800));
      const doc = window.__marxyHandle.panes().panes[0].content.store().snapshot();
      return { saved: JSON.stringify([saved, saved2]), listed, dirty: store.snapshot().dirty, doc: new TextDecoder().decode(doc.buffer.bytes) };
    });
    console.log(JSON.stringify(r, null, 1));
  } finally { await browser.close(); }
});
