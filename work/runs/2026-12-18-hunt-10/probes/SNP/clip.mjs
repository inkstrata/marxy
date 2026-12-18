const R = 'file:///D:/Dev/marxy-wt/hunt-10/apps/desktop/test/support/';
const { bootTwoPanes } = await import(R + 'two-pane.mjs');
const { openBrowser } = await import(R + 'kit.mjs');
const doc = '# One\n\nalpha\n\n## Two\n\nbeta\n\n```js\nold()\n```\n';
const browser = await openBrowser();
const T = (p, ms = 20000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
try {
  await T(bootTwoPanes(page, { files: { '/r/A.md': doc }, open: ['/r/A.md'] }), 40000);
  const out = await T(page.evaluate(async () => {
    const h = window.__marxyHandle; const pane = h.panes().focused;
    await pane.view.setMode('source');
    const { activeSourceEditor } = await import('/src/source/editor.ts');
    const v = activeSourceEditor(pane.parts.source).view;
    v.dispatch({ changes: { from: v.state.doc.length, insert: '\ntyped paragraph\n' } });
    const clip = await import('/src/frame/branches/clip.ts');
    const body = document.createElement('div'); document.body.append(body);
    const foot = document.createElement('div');
    let redraw = () => {};
    clip.mount(body, { handle: h, foot, onPage: (f) => { redraw = f; f(); return () => {}; } });
    const rows = [...body.querySelectorAll('button, [role=button], .marxy-row, li, div')].filter((n) => /Copy the text as written|Copy it as Markdown/.test(n.textContent) && n.children.length < 4);
    const res = { unf: pane.view.sourceHasUnfoldedEdits(), labels: [...body.querySelectorAll('*')].map((n) => n.childElementCount === 0 ? n.textContent : '').filter((t) => /Copy|byte|Source|bytes/.test(t)).slice(0, 14) };
    const target = [...body.querySelectorAll('*')].filter((n) => n.childElementCount === 0 && n.textContent === 'Copy the text as written').at(0);
    target?.closest('button,[role=button],[tabindex],li,div')?.click(); target?.click();
    await new Promise((r) => setTimeout(r, 600));
    const call = h.shell.calls.filter((c) => c.method === 'clipboardWriteItem').at(-1);
    res.copied = call ? new TextDecoder().decode(call.args[0].find((r) => r.type === 'public.utf8-plain-text').bytes) : null;
    res.editor = v.state.doc.toString();
    return res;
  }));
  console.log(JSON.stringify(out));
} catch (e) { console.log('ERR', e.message); }
await browser.close();
