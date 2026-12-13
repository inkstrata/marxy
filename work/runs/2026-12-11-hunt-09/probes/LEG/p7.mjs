const md = '# Quarterly Notes\n\nSome text here about the plan.\n\n## Risk\n\nA risk paragraph.\n';
const u16 = (s) => { const b = Buffer.alloc(2 + s.length * 2); b[0] = 0xff; b[1] = 0xfe; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[2+i*2] = c&255; b[3+i*2] = c>>8; } return b; };
export default async ({ boot, shot, open, plantBytes }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const orig = u16(md);
  await plantBytes(page, '/demo/enc/e16.md', orig);
  await open(page, '/demo/enc/e16.md');
  await page.evaluate(async () => { const c = window.marxy.handle.commands().find((c) => c.id === 'document.export'); await c.run({}); });
  await page.waitForSelector('.marxy-drawer [data-marxy-left-row="a:raw"]');
  await page.click('.marxy-drawer [data-marxy-left-row="a:raw"] .marxy-l-nm');
  await page.evaluate(() => window.marxy.shell.queueSaveDialog('/out/e16.md'));
  await page.click('.marxy-drawer .marxy-l-btns .marxy-l-pri');
  await page.waitForTimeout(1500);
  const out = await page.evaluate(async () => { try { return Array.from(await window.marxy.shell.readFile('/out/e16.md')); } catch (e) { return String(e); } });
  const inp = await page.evaluate(async () => Array.from(await window.marxy.shell.readFile('/demo/enc/e16.md')));
  console.log('orig', inp.length, inp.slice(0, 12).join(','));
  console.log('exported', typeof out === 'string' ? out : out.length + ' ' + out.slice(0, 12).join(','));
};
