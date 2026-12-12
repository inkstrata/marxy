// LEG-01, 02, 04, 05 from my own files: a UTF-16BE-with-BOM file, a Latin-1 file, and a UTF-8 control.
const u16be = (s) => { const b = Buffer.alloc(2 + s.length * 2); b[0] = 0xfe; b[1] = 0xff; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[2+i*2] = c>>8; b[3+i*2] = c&255; } return b; };
const lat = Buffer.from('# Caf\xe9 r\xe9sum\xe9 vellum\n\n## D\xe9j\xe0 heading\n\nline three\nline four\n', 'latin1');
export default async ({ boot, open, plantBytes, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const md = '# Ostrich ledger\n\n## Quokka section\n\nline three\nline four\n';
  await plantText(page, '/demo/v/ctl.md', md);
  await plantBytes(page, '/demo/v/be16.md', u16be(md));
  await plantBytes(page, '/demo/v/lat1.md', lat);
  await page.evaluate(() => window.marxy.handle.index.applyEvents(['ctl','be16','lat1'].map(n=>({kind:'created',path:'/demo/v/'+n+'.md'}))));
  await page.waitForTimeout(2500);
  console.log('LEG-01', JSON.stringify(await page.evaluate(() => window.marxy.handle.index.entries().filter(e => e.path.startsWith('/demo/v/')).map(e => ({ p: e.path, title: e.title, h: e.headings.map(h => h.text) })))));
  // LEG-05: what the peek decodes: the shell's readHead bytes through the function's own TextDecoder step.
  console.log('LEG-05 raw head decode', JSON.stringify(await page.evaluate(async () => { const b = await window.marxy.shell.readHead('/demo/v/be16.md', 4096); return [b.length, b[0], b[1], new TextDecoder().decode(b).slice(0, 24)]; })));
  // LEG-04: the Line's preview
  for (const q of ['be16', 'lat1']) {
    await page.keyboard.press('Control+k');
    await page.waitForTimeout(500);
    await page.keyboard.type(q);
    await page.waitForTimeout(1500);
    console.log('LEG-04', q, JSON.stringify(await page.evaluate(() => document.querySelector('.marxy-palette')?.innerText.slice(0, 500) ?? 'no palette')));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
  // LEG-02: open the Latin-1 file, Export as written
  await open(page, '/demo/v/lat1.md');
  await page.evaluate(async () => { const c = window.marxy.handle.commands().find((c) => c.id === 'document.export'); await c.run({}); });
  await page.waitForSelector('.marxy-drawer [data-marxy-left-row="a:raw"]');
  await page.click('.marxy-drawer [data-marxy-left-row="a:raw"] .marxy-l-nm');
  await page.evaluate(() => window.marxy.shell.queueSaveDialog('/out/lat1.md'));
  await page.click('.marxy-drawer .marxy-l-btns .marxy-l-pri');
  await page.waitForTimeout(1500);
  const o = await page.evaluate(async () => [Array.from(await window.marxy.shell.readFile('/demo/v/lat1.md')), Array.from(await window.marxy.shell.readFile('/out/lat1.md').catch(e => String(e)))]);
  console.log('LEG-02 orig', o[0].length, o[0].slice(0, 12).join(','), 'exported', o[1].length, o[1].slice(0, 12).join(','));
};
