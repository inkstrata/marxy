const R = 'file:///D:/Dev/marxy-wt/hunt-10/apps/desktop/test/support/';
const { bootTwoPanes } = await import(R + 'two-pane.mjs');
const { openBrowser } = await import(R + 'kit.mjs');
const browser = await openBrowser();
const T = (p, ms = 20000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
const files = { '/r/s.session': 'sam@eris ~ % git status\nclean\nian@eris ~ % ls\na b\n', '/r/B.txt': 'one\ntwo\nthree\n' , '/r/C.md':'# H\n\nbody\n'};
async function run(name, file, fn) {
  const page = await browser.newPage({ viewport: { width: 1470, height: 900 } });
  try {
    await T(bootTwoPanes(page, { files, open: [file] }), 40000);
    console.log(name, JSON.stringify(await T(page.evaluate(fn))));
  } catch (e) { console.log(name, 'ERR', e.message); }
  await page.close();
}
const pre = `const h = window.__marxyHandle; const pane = h.panes().focused; await pane.view.setMode('source');
const { activeSourceEditor } = await import('/src/source/editor.ts'); const v = activeSourceEditor(pane.parts.source).view;`;
const mk = (body) => new Function('return (async()=>{' + pre + body + '})()');
const AF = Object.getPrototypeOf(async function(){}).constructor;
const f = (body) => new AF(pre + body);
await run('SNP-02 copy-output', '/r/s.session', f(`
 v.dispatch({changes:{from:0,insert:'sam@eris ~ % echo typed\\nTYPEDOUT\\n'}});
 const { buildAppContext } = await import('/src/selection/bind.ts');
 const c = h.commands().find(c=>c.id==='terminal.copy-output'); const ctx=buildAppContext(h);
 const offered=c.when(ctx); if(offered) await c.run(ctx); await new Promise(r=>setTimeout(r,400));
 const call = h.shell.calls.filter(c=>c.method==='clipboardWriteItem').at(-1);
 return {offered, unf:pane.view.sourceHasUnfoldedEdits(), copied: call&&new TextDecoder().decode(call.args[0].find(r=>r.type==='public.utf8-plain-text').bytes)};`));
await run('SNP-03 go :5 and :14', '/r/B.txt', f(`
 v.dispatch({changes:{from:0,insert:'t1\\nt2\\nt3\\nt4\\nt5\\n'}});
 const go = await import('/src/line/go.ts');
 const ok14 = await go.landAtLine(14, null);
 const ok2 = await go.landAtLine(2, null);
 const v2 = activeSourceEditor(h.panes().focused.parts.source).view;
 return {editorLines:v2.state.doc.lines, ok14, ok2, caretLine:v2.state.doc.lineAt(v2.state.selection.main.head).text, unf:h.panes().focused.view.sourceHasUnfoldedEdits()};`));
await run('SNP-04 readAs bytes', '/r/B.txt', f(`
 v.dispatch({changes:{from:0,insert:'TYPED\\n'}});
 const { readAs } = await import('/src/read-as/ladder.ts'); const { buildAppContext } = await import('/src/selection/bind.ts');
 await Promise.race([readAs('/r/B.txt','bytes',buildAppContext(h)), new Promise(r=>setTimeout(r,4000))]); await new Promise(r=>setTimeout(r,800));
 const m = await import('/src/read-as/bytes-choice.ts');
 return {chosen:m.bytesChosen('/r/B.txt'), mode:h.panes().focused.view.mode, unf:h.panes().focused.view.sourceHasUnfoldedEdits(), notices:[...document.querySelectorAll('.marxy-notice')].map(n=>n.textContent.trim().slice(0,100))};`));
await run('SNP-05 clip section', '/r/C.md', f(`
 v.dispatch({changes:{from:v.state.doc.length,insert:'\\nTYPEDPARA\\n'}});
 const clip = await import('/src/frame/branches/clip.ts'); const body=document.createElement('div'); document.body.append(body);
 clip.mount(body,{handle:h,foot:document.createElement('div'),onPage:(fn)=>{fn();return()=>{};}});
 const leaf=[...body.querySelectorAll('*')].filter(n=>n.childElementCount===0).map(n=>n.textContent);
 const t=[...body.querySelectorAll('*')].find(n=>n.childElementCount===0&&n.textContent==='Copy the text as written'); t.click(); t.closest('button,[role=button],li,div')?.click();
 await new Promise(r=>setTimeout(r,400));
 const call = h.shell.calls.filter(c=>c.method==='clipboardWriteItem').at(-1);
 return {leaf:leaf.filter(x=>/byte|Source/.test(x)), copied: call&&new TextDecoder().decode(call.args[0].find(r=>r.type==='public.utf8-plain-text').bytes), editor:v.state.doc.toString()};`));
await browser.close();
