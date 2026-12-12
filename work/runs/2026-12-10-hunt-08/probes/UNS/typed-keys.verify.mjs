// Real key presses in Source of clean X while B's read is slow: does B land over the typing unasked?
const T = (p, ms, what) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('stalled ' + what)), ms))]);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/x.txt', 'x line\nsecond\n');
  await plantText(page, '/demo/b.txt', 'bravo\n');
  await open(page, '/demo/x.txt');
  await page.waitForTimeout(500);
  await page.evaluate(async()=>{await window.marxy.handle.toggleMode();window.marxy.handle.focusSource();});
  console.log('MODE', await page.evaluate(()=>[...document.querySelectorAll('button[aria-pressed=true]')].map(b=>b.textContent).join('/')+' cm='+!!document.querySelector('.cm-editor')+' ro='+document.querySelector('.cm-content')?.getAttribute('contenteditable')));
  await page.waitForSelector('.cm-content',{timeout:10000});
  await page.waitForTimeout(500);
  await page.click('.cm-content');
  console.log('PRE-ACTIVE', await page.evaluate(()=>document.activeElement?.className+'|'+document.querySelector('.cm-content')?.getBoundingClientRect().width));
  const info = await T(page.evaluate(() => {
    const h = window.marxy.handle;
    const real = window.marxy.shell.readFile.bind(h.shell);
    h.shell.readFile = async (p, ...a) => { if (p === '/demo/b.txt') await new Promise((r) => setTimeout(r, 4000)); return real(p, ...a); };
    window.__opening = h.open('/demo/b.txt').then(() => 'done');
    const ed = document.querySelector('.cm-content');
    return { path: h.panes().focused.path(), ed: ed ? ed.className || ed.tagName : null };
  }), 10000, 'start');
  console.log('START', JSON.stringify(info));
  await page.waitForTimeout(300);
  const ed = await page.$('.cm-content');
  if (ed) { await ed.click(); }
  for (const ms of [0,100,500,1000,2000]) { await page.waitForTimeout(ms?100:0); console.log('T', ms, await page.evaluate(()=>[...document.querySelectorAll('button[aria-pressed=true]')].map(b=>b.textContent).join('/')+' cm='+!!document.querySelector('.cm-editor')+' editable='+document.querySelector('.cm-content')?.getAttribute('contenteditable')+' path='+window.marxy.handle.panes().focused.path()+' t='+Math.round(performance.now()))); }
  console.log('PANE', await page.evaluate(()=>{const h=window.marxy.handle;return JSON.stringify({mode:h.panes().focused.content?.mode?.(),cm:!!document.querySelector('.cm-editor'),docs:[...document.querySelectorAll('[id=doc],#doc')].map(d=>d.textContent.slice(0,40)),btn:[...document.querySelectorAll('button[aria-pressed=true]')].map(b=>b.textContent)})}));
  console.log('INERT', await page.evaluate(()=>{const e=document.querySelector('.cm-content');if(!e)return 'none';const c=[];for(let n=e;n;n=n.parentElement){const cs=getComputedStyle(n);if(n.inert||cs.pointerEvents==='none'||cs.visibility==='hidden'||n.hasAttribute('inert')||n.hasAttribute('data-marxy-working'))c.push(n.tagName+'.'+n.className+'#'+n.id+' '+[...n.attributes].map(a=>a.name).join(','));}const r=e.getBoundingClientRect();const top=document.elementFromPoint(r.x+20,r.y+10);return JSON.stringify({c,top:top?.tagName+'.'+top?.className,ce:e.contentEditable})}));
  console.log('ACTIVE', await page.evaluate(()=>document.activeElement?.className+'|'+document.activeElement?.tagName));
  await page.keyboard.press('Control+Home');
  await page.keyboard.type('TYPED ', { delay: 40 });
  await page.waitForTimeout(800);
  await page.screenshot({path:'../../work/runs/2026-12-10-hunt-08/probes/UNS/mid.png'});
  console.log('CM', await page.evaluate(()=>document.querySelector('.cm-content').innerText.slice(0,40)+'|ro='+document.querySelector('.cm-content').getAttribute('aria-readonly')+'|'+document.activeElement.className));
  const mid = await T(page.evaluate(() => { const h = window.marxy.handle; const p = h.panes().focused; return { path: p.path(), dirty: p.content.store()?.snapshot().dirty, text: new TextDecoder().decode(p.content.store().snapshot().buffer.bytes) }; }), 10000, 'mid');
  console.log('MID', JSON.stringify(mid));
  await page.evaluate(() => { const s = window.marxy.handle.panes().focused.content.store(); window.__xs = s; return 1; });
  await T(page.evaluate(() => window.__opening), 10000, 'opening');
  await page.waitForTimeout(800);
  console.log('XSTORE', await page.evaluate(() => { try { const sn = window.__xs.snapshot(); return sn.dirty + ':' + JSON.stringify(new TextDecoder().decode(sn.buffer.bytes)); } catch (e) { return 'err ' + e.message; } }));
  const end = await T(page.evaluate(() => ({
    path: window.marxy.handle.panes().focused.path(),
    notices: [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent),
    tabs: [...document.querySelectorAll('[data-marxy-tab-path]')].map((t) => t.getAttribute('data-marxy-tab-path') + (t.querySelector('[data-marxy-dirty]') ? '*' : '')),
    dialog: [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].map((n) => n.textContent.slice(0, 80)),
  })), 10000, 'end');
  console.log('END', JSON.stringify(end));
  await page.evaluate(() => window.marxy.handle.open('/demo/x.txt')); await page.waitForTimeout(1500);
  console.log('REOPEN_X', JSON.stringify(await page.evaluate(() => { const h = window.marxy.handle; return { path: h.panes().focused.path(), text: new TextDecoder().decode(h.openDocument().buffer.bytes), cm: document.querySelector('.cm-content')?.innerText?.slice(0, 30) }; })));
  await page.keyboard.press('Control+z').catch(() => {});
};
