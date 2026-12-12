const rep = '# Migration review\n\n## Summary\n\nAll fine.\n\n## Risk\n\nSome risk here.\n\n## Next step\n\nDo it now.\n\n## Verified\n\nYes.\n';
const u16 = (s, be) => { const b = Buffer.alloc(2 + s.length * 2); b[0] = be ? 0xfe : 0xff; b[1] = be ? 0xff : 0xfe; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (be) { b[2+i*2] = c>>8; b[3+i*2] = c&255; } else { b[2+i*2] = c&255; b[3+i*2] = c>>8; } } return b; };
export default async ({ boot, shot, open, plantBytes, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/enc/r8.md', rep);
  await plantBytes(page, '/demo/enc/r16.md', u16(rep, false));
  await page.evaluate(() => window.marxy.handle.index.applyEvents(['r8','r16'].map(n=>({kind:'created',path:'/demo/enc/'+n+'.md'}))));
  await page.waitForTimeout(3000);
  console.log(JSON.stringify(await page.evaluate(() => window.marxy.handle.index.entries().filter(e => e.path.includes('/enc/r')).map(e => ({ p: e.path, title: e.title, rk: e.readerKind, size: e.size, h: e.headings.length })))));
  for (const n of ['r8', 'r16']) {
    await open(page, `/demo/enc/${n}.md`);
    await page.keyboard.press('Control+k'); await page.keyboard.type('#'); await page.waitForTimeout(800);
    await shot(page, `hash-${n}`);
    await page.keyboard.press('Escape');
    await page.locator('[aria-label*="etadata" i], [title*="etadata" i]').first().click().catch(() => {});
    await page.waitForTimeout(600);
    await shot(page, `meta-${n}`);
  }
};
