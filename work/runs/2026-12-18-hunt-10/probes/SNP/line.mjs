const R = 'file:///D:/Dev/marxy-wt/hunt-10/apps/desktop/test/support/';
const { bootTwoPanes } = await import(R + 'two-pane.mjs');
const { openBrowser } = await import(R + 'kit.mjs');
const doc = Array.from({ length: 10 }, (_, i) => `row ${i + 1}`).join('\n') + '\n';
const browser = await openBrowser();
const T = (p, ms = 15000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
try {
  await T(bootTwoPanes(page, { files: { '/r/A.txt': doc }, open: ['/r/A.txt'] }), 40000);
  const out = await T(page.evaluate(async () => {
    const h = window.__marxyHandle; const pane = h.panes().focused;
    await pane.view.setMode('source');
    const { activeSourceEditor } = await import('/src/source/editor.ts');
    const v = activeSourceEditor(pane.parts.source).view;
    v.dispatch({ changes: { from: 0, insert: 'typed a\ntyped b\ntyped c\nrow 0\n' } });
    const rows = await import('/src/line/scopes-rows.ts');
    const go = await import('/src/line/go.ts');
    const res = {};
    res.editorLines = v.state.doc.lines;
    // the row the Line offers for ":13" (a line the editor has, the store has not)
    const scopes = Object.keys(rows);
    res.exports = scopes;
    const ok5 = await go.landAtLine(5, null);
    const v2 = activeSourceEditor(h.panes().focused.parts.source).view;
    res.after5 = { ok5, mode: h.panes().focused.view.mode, line: v2.state.doc.lineAt(v2.state.selection.main.head).text, unf: h.panes().focused.view.sourceHasUnfoldedEdits() };
    return res;
  }));
  console.log(JSON.stringify(out));
} catch (e) { console.log('ERR', e.message); }
await browser.close();
