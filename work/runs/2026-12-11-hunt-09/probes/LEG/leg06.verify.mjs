// LEG-06: tick a closed UTF-8 file and a closed UTF-16 one, export as one Markdown file; also LEG-02's closed-vs-open contrast.
const u16 = (s) => { const b = Buffer.alloc(2 + s.length * 2); b[0] = 0xff; b[1] = 0xfe; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[2+i*2] = c&255; b[3+i*2] = c>>8; } return b; };
const sj = Buffer.from([0x23,0x20,0x93,0xFA,0x96,0x7B,0x8C,0xEA,0x20,0x6e,0x6f,0x74,0x65,0x73,0x0a,0x0a,0x93,0xFA,0x96,0x7B,0x8C,0xEA,0x0a]);
export default async ({ boot, open, plantBytes, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/enc/a8.md', '# Plain eight\n\nbody a\n');
  await plantBytes(page, '/demo/enc/b16.md', u16('# Sixteen title\n\nbody b [x](a8.md)\n'));
  await plantBytes(page, '/demo/enc/csj.md', sj);
  await page.evaluate(() => window.marxy.handle.index.applyEvents(['a8','b16','csj'].map(n=>({kind:'created',path:'/demo/enc/'+n+'.md'}))));
  await page.waitForTimeout(2500);
  const run = async (as) => {
    const r = await page.evaluate(async (as) => {
      const h = window.marxy.handle;
      const st = h.frame().left.stateOf('places');
      if (!st || !st.sel) return 'no places state ' + JSON.stringify(Object.keys(st||{}));
      st.sel.clear(); for (const n of ['a8','b16','csj']) st.sel.add('/demo/enc/'+n+'.md');
      h.frame().left.show('export', { what: 'ticked', as });
      return 'ok';
    }, as);
    console.log(as, r);
  };
  await page.evaluate(() => window.marxy.handle.frame().left.show('places'));
  await page.waitForTimeout(500);
  await run('md1');
  await page.waitForTimeout(800);
  console.log(await page.evaluate(() => document.querySelector('.marxy-drawer')?.innerText.slice(0, 600)));
  await page.evaluate(() => window.marxy.shell.queueSaveDialog('/out/all.md'));
  const btn = await page.$('.marxy-drawer .marxy-l-btns .marxy-l-pri');
  console.log('btn', !!btn);
  if (btn) await btn.click();
  await page.waitForTimeout(1500);
  const out = await page.evaluate(async () => { try { return JSON.stringify(new TextDecoder().decode(await window.marxy.shell.readFile('/out/all.md'))); } catch (e) { return String(e); } });
  console.log('md1 out', out);
};
