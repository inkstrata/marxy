const R = 'file:///D:/Dev/marxy-wt/hunt-10/apps/desktop/test/support/';
const { bootTwoPanes } = await import(R + 'two-pane.mjs');
const { openBrowser } = await import(R + 'kit.mjs');
const files = {
  '/r/CHANGELOG.md': '# Changelog\n\n## 1.0.0\n\n- first\n',
  '/r/s.session': 'sam@eris ~ % git status\nclean\nian@eris ~ % ls\na b\n',
};
const browser = await openBrowser();
const T = (p, ms = 15000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
for (const [file, typed, cmd] of [
  ['/r/CHANGELOG.md', '## 2.0.0\n\n- typed new release\n\n', 'changelog.copy-release-notes'],
  ['/r/s.session', 'sam@eris ~ % echo typed\ntyped out\n', 'terminal.copy-commands'],
]) {
  const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
  try {
    await T(bootTwoPanes(page, { files, open: [file] }), 40000);
    const out = await T(page.evaluate(async ([file, typed, cmd]) => {
      const h = window.__marxyHandle; const pane = h.panes().focused;
      await pane.view.setMode('source');
      const { activeSourceEditor } = await import('/src/source/editor.ts');
      const v = activeSourceEditor(pane.parts.source).view;
      const at = file.endsWith('md') ? v.state.doc.toString().indexOf('## 1.0.0') : 0;
      v.dispatch({ changes: { from: at, insert: typed } });
      const { buildAppContext } = await import('/src/selection/bind.ts');
      const c = h.commands().find((c) => c.id === cmd);
      const ctx = buildAppContext(h);
      const offered = c.when(ctx);
      if (offered) await c.run(ctx);
      await new Promise(r => setTimeout(r, 500));
      const call = h.shell.calls.filter((c) => c.method === 'clipboardWriteItem').at(-1);
      return { mode: pane.view.mode, unf: pane.view.sourceHasUnfoldedEdits(), offered, copied: call ? new TextDecoder().decode(call.args[0].find((r) => r.type === 'public.utf8-plain-text').bytes) : null, editor: v.state.doc.toString() };
    }, [file, typed, cmd]));
    console.log(cmd, JSON.stringify(out));
  } catch (e) { console.log(cmd, 'ERR', e.message); }
}
await browser.close();
