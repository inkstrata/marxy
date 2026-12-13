const md = '# Quarterly Notes\n\nSome text here about the plan.\n\n## Risk\n\nA risk paragraph.\n\n## Next step\n\nDo it.\n';
const u16 = (s, be) => { const b = Buffer.alloc(2 + s.length * 2); b[0] = be ? 0xfe : 0xff; b[1] = be ? 0xff : 0xfe; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (be) { b[2+i*2] = c>>8; b[3+i*2] = c&255; } else { b[2+i*2] = c&255; b[3+i*2] = c>>8; } } return b; };
export default async ({ boot, shot, open, plantBytes, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/enc/a8.md', md);
  await plantBytes(page, '/demo/enc/a16.md', u16(md, false));
  await plantBytes(page, '/demo/enc/a16be.md', u16(md, true));
  for (const n of ['a8', 'a16', 'a16be']) {
    await open(page, `/demo/enc/${n}.md`);
    const info = await page.evaluate(() => {
      const d = window.marxy.handle.openDocument();
      const h = window.marxy.handle.document().snapshot();
      return { keys: Object.keys(d ?? {}), kind: d?.kind ?? d?.reading?.kind, size: h.buffer.bytes.length, text: h.buffer.text.slice(0, 40) };
    });
    console.log(n, JSON.stringify(info));
    await shot(page, `open-${n}`);
  }
};
