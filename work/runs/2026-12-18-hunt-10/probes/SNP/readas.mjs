const R = 'file:///D:/Dev/marxy-wt/hunt-10/apps/desktop/test/support/';
const { bootTwoPanes } = await import(R + 'two-pane.mjs');
const { openBrowser } = await import(R + 'kit.mjs');
const browser = await openBrowser();
const T = (p, ms = 15000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
try {
  await T(bootTwoPanes(page, { files: { '/r/A.txt': 'aaa\nbbb\n' }, open: ['/r/A.txt'] }), 40000);
  const out = await T(page.evaluate(async () => {
    const h = window.__marxyHandle; const pane = h.panes().focused;
    await pane.view.setMode('source');
    const { activeSourceEditor } = await import('/src/source/editor.ts');
    const v = activeSourceEditor(pane.parts.source).view;
    v.dispatch({ changes: { from: 0, insert: 'TYPED\n' } });
    const { readAs } = await import('/src/read-as/ladder.ts');
    const { buildAppContext } = await import('/src/selection/bind.ts');
    const before = { unf: pane.view.sourceHasUnfoldedEdits() };
    await Promise.race([readAs('/r/A.txt', 'bytes', buildAppContext(h)), new Promise(r => setTimeout(r, 5000))]);
    await new Promise(r => setTimeout(r, 1000));
    const p2 = h.panes().focused;
    let ed = null; try { ed = activeSourceEditor(p2.parts.source).view.state.doc.toString(); } catch {}
    const rc = await import('/src/read-as/bytes-choice.ts').catch(() => null); return { chosen: rc && rc.bytesChosen ? rc.bytesChosen('/r/A.txt') : 'no-module', before, mode: p2.view.mode, kind: p2.kind(), viewer: p2.view.viewer()?.kind ?? null, editor: ed, storeText: new TextDecoder().decode(p2.content.store()?.snapshot().buffer.bytes ?? new Uint8Array()), dirty: p2.content.store()?.snapshot().dirty, unf: p2.view.sourceHasUnfoldedEdits(), notices: [...document.querySelectorAll('.marxy-notice')].map(n => n.textContent.trim().slice(0,150)), dialogs: [...document.querySelectorAll('dialog,[role=dialog]')].map(n=>n.textContent.trim().slice(0,150)) };
  }));
  console.log(JSON.stringify(out));
} catch (e) { console.log('ERR', e.message); }
await browser.close();
