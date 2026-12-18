const R = 'file:///D:/Dev/marxy-wt/hunt-10/apps/desktop/test/support/';
const { bootTwoPanes } = await import(R + 'two-pane.mjs');
const { openBrowser } = await import(R + 'kit.mjs');
const md = '# One\n\nalpha\n\n## Two\n\nbeta\n\n## Three\n\ngamma\n';
const browser = await openBrowser();
const T = (p, ms = 10000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
try {
  await T(bootTwoPanes(page, { files: { '/r/A.md': md }, open: ['/r/A.md'] }), 30000);
  const out = await T(page.evaluate(async () => {
    const h = window.__marxyHandle; const pane = h.panes().focused;
    await pane.view.setMode('source');
    const { activeSourceEditor } = await import('/src/source/editor.ts');
    const v = activeSourceEditor(pane.parts.source).view;
    v.dispatch({ changes: { from: 0, insert: 'TYPED LINE 1\nTYPED LINE 2\nTYPED LINE 3\n' } });
    const store = pane.content.store();
    const snap = store.snapshot();
    const start = new TextDecoder().decode(snap.buffer.bytes).indexOf('## Three');
    const { goByte } = await import('/src/left/doc-shared.ts');
    const unfBefore = pane.view.sourceHasUnfoldedEdits();
    await goByte(h, '/r/A.md', start);
    await new Promise(r => setTimeout(r, 500));
    const v2 = activeSourceEditor(h.panes().focused.parts.source).view;
    const head = v2.state.selection.main.head;
    const line = v2.state.doc.lineAt(head);
    return { unfBefore, unfAfter: h.panes().focused.view.sourceHasUnfoldedEdits(), mode: h.panes().focused.view.mode, cursorLine: line.text, doc: v2.state.doc.toString() };
  }));
  console.log(JSON.stringify(out, null, 1));
} catch (e) { console.log('ERR', e.message); }
await browser.close();
