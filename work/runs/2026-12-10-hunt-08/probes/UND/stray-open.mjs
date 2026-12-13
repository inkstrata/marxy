export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const b = new TextEncoder().encode('# T\n\nabc \u00e9 def\n\nmore\n'); const arr = [...b]; arr.splice(10, 0, 0xe9);
  for (const ext of ['md', 'txt']) {
    await plantBytes(page, `/demo/stray.${ext}`, new Uint8Array(arr));
    await open(page, `/demo/stray.${ext}`, 2500);
    console.log(ext, JSON.stringify(await page.evaluate(() => { const ps = window.marxy.handle.panes().panes; const p = ps.find((q) => (q.path() || '').includes('stray')); const st = p?.content.store(); return { paths: ps.map((q) => q.path()), text: st?.snapshot().buffer.text.slice(0, 40), bytes: st && [...st.snapshot().buffer.bytes.slice(8, 16)] }; })));
  }
};
