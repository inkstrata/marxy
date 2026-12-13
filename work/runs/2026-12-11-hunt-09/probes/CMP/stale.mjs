export default async ({ boot, plantText, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const lines = Array.from({ length: 30 }, (_, i) => `line ${i}\n`).join('');
  await plantText(page, '/demo/s.txt', lines);
  await open(page, '/demo/s.txt');
  await page.waitForTimeout(500);
  const out = await page.evaluate(async (mode) => {
    const h = window.__marxyHandle;
    const store = h.document();
    const edit = async (at, text) => {
      const s = store.snapshot();
      return store.apply({ range: { file: s.path, start: at, end: at }, replacement: new TextEncoder().encode(text), label: 'x', baseVersion: s.version });
    };
    await edit(0, 'A\n');
    const page = await import('/src/changes/page.ts');
    const st = await import('/src/changes/state.ts');
    await page.openChangesPage(h, store);
    const res = [];
    // edits with no waits between them, as fast as the store takes them
    for (let i = 0; i < 6; i++) { await edit(0, `E${i}\n`); }
    await new Promise((r) => setTimeout(r, 1500));
    const want = page.changesPageText(h.document().snapshot().path.split('/').pop(), st.changesOfStore(store));
    const pane = h.panes().panes.find((p) => p.path() !== store.snapshot().path && p.content.store());
    const got = pane ? new TextDecoder().decode(pane.content.store().snapshot().buffer.bytes) : null;
    return { same: got === want, got, want, panes: h.panes().panes.map((p) => p.path()) };
  });
  console.log(JSON.stringify(out, null, 1).slice(0, 1800));
};
