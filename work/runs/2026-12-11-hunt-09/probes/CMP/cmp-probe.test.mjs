import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());
const LINES = Array.from({ length: 30 }, (_, i) => `line ${i}\n`).join('');
test('stale page', async () => {
  await withFrame({ files: { '/r/s.txt': LINES }, open: ['/r/s.txt'] }, async (page) => {
    const out = await page.evaluate(async () => {
      const h = window.__marxyHandle;
      const store = h.document();
      const edit = async (at, text) => {
        const s = store.snapshot();
        return store.apply({ range: { file: s.path, start: at, end: at }, replacement: new TextEncoder().encode(text), label: 'x', baseVersion: s.version });
      };
      await edit(0, 'A\n');
      const pg = await import('/src/changes/page.ts');
      const st = await import('/src/changes/state.ts');
      await pg.openChangesPage(h, store);
      for (let i = 0; i < 6; i++) await edit(0, `E${i}\n`);
      await new Promise((r) => setTimeout(r, 1500));
      const want = pg.changesPageText('s.txt', st.changesOfStore(store));
      const pane = h.panes().panes.find((p) => p.path() !== store.snapshot().path);
      const got = pane ? new TextDecoder().decode(pane.content.store().snapshot().buffer.bytes) : null;
      return { same: got === want, got, want, panes: h.panes().panes.map((p) => p.path()) };
    });
    console.log(JSON.stringify(out, null, 1).slice(0, 2000));
  });
});
