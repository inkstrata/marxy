const R = 'file:///D:/Dev/marxy-wt/hunt-10/apps/desktop/test/support/';
const { bootTwoPanes } = await import(R + 'two-pane.mjs');
const { openBrowser } = await import(R + 'kit.mjs');
const doc = Array.from({ length: 60 }, (_, i) => `row ${i + 1}`).join('\n') + '\n';
const browser = await openBrowser();
const T = (p, ms = 20000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
try {
  await T(bootTwoPanes(page, { files: { '/r/A.txt': doc }, open: ['/r/A.txt'] }), 40000);
  const read = () => page.evaluate(() => [...document.querySelectorAll('.marxy-fact')].map((n) => n.textContent.trim().replace(/\s+/g, ' ')).filter((t) => /^(line|section)/i.test(t)));
  await T(page.evaluate(async () => { const h = window.__marxyHandle; await h.panes().focused.view.setMode('source'); h.frame().showPanel({ card: 'facts' }); }));
  await new Promise((r) => setTimeout(r, 1000));
  console.log('before', JSON.stringify(await read()));
  await T(page.evaluate(async () => {
    const h = window.__marxyHandle; const { activeSourceEditor } = await import('/src/source/editor.ts');
    const v = activeSourceEditor(h.panes().focused.parts.source).view;
    v.dispatch({ changes: { from: 0, insert: Array.from({ length: 20 }, (_, i) => `typed ${i}`).join('\n') + '\n' } });
    v.dispatch({ selection: { anchor: v.state.doc.line(25).from }, scrollIntoView: true });
  }));
  await new Promise((r) => setTimeout(r, 1500));
  console.log('after', JSON.stringify(await read()), JSON.stringify(await page.evaluate(() => { const h = window.__marxyHandle; return { pos: h.panes().focused.view.position(), unf: h.panes().focused.view.sourceHasUnfoldedEdits() }; })));
} catch (e) { console.log('ERR', e.message); }
await browser.close();
