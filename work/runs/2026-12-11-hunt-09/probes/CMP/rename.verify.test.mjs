import { after, test as nodeTest } from 'node:test';
import { launchWebkit } from '../../../scripts/playwright-webkit.mjs';
import { bootTwoPanes, closeHarness } from './support/two-pane.mjs';
after(() => closeHarness());
nodeTest('rename', async () => {
  const browser = await launchWebkit();
  try {
    const page = await browser.newPage({ viewport: { width: 1470, height: 700 } });
    await bootTwoPanes(page, { files: { '/d/a.md': '# T\n\nx\n' }, open: ['/d/a.md'], guard: true });
    await page.waitForSelector('#doc h1');
    const r = await page.evaluate(async () => {
      const store = window.__marxyHandle.panes().panes[0].content.store();
      const s = store.snapshot();
      await store.apply({ range: { file: s.path, start: 0, end: 0 }, replacement: new TextEncoder().encode('new\n'), label: 'x', baseVersion: s.version });
      const st = await import('/src/changes/state.ts');
      const first = st.changesOfStore(store).patch.split('\n').slice(0, 2);
      let err = null;
      try { await store.rename('/d/renamed.md'); } catch (e) { err = String(e); }
      const second = st.changesOfStore(store).patch.split('\n').slice(0, 2);
      await store.apply({ range: { file: store.snapshot().path, start: 0, end: 0 }, replacement: new TextEncoder().encode('more\n'), label: 'z', baseVersion: store.snapshot().version }); const third = st.changesOfStore(store).patch.split('\n').slice(0, 2);
      return { third, first, second, path: store.snapshot().path, err };
    });
    console.log('RESULT', JSON.stringify(r));
  } finally { await browser.close(); }
});
