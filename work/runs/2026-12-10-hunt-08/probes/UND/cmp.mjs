const enc = new TextEncoder();
function mkdoc(eol, stray) {
  let s = '';
  for (let i = 0; i < 120; i++) s += `## Heading ${i} 😀 é${eol}${eol}Paragraph ${i} with *emph* and \`code\` 日本語 😀.${eol}${eol}- item a${i}${eol}- item b${i}${eol}${eol}`;
  const b = [...enc.encode(s)];
  if (stray) b.splice(900, 0, 0xe9);
  return new Uint8Array(b);
}
const race = (p, l, ms = 60000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('STALL ' + l)), ms))]);
const b64 = (u8) => Buffer.from(u8).toString('base64');
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const run = async (label, fn, arg) => { const t0 = Date.now(); try { const r = await race(page.evaluate(fn, arg), label); console.log(label, Date.now() - t0, 'ms'); return r; } catch (e) { console.log(label, 'FAILED', e.message.split('\n')[0]); return null; } };
  for (const [name, eol, stray] of [['crlf', '\r\n', false], ['stray', '\n', true]]) {
    const path = `/demo/cmp-${name}.md`;
    await plantBytes(page, path, mkdoc(eol, stray));
    await open(page, path, 2000);
    console.log(name, 'panes', JSON.stringify(await page.evaluate(() => window.marxy.handle.panes().panes.map((p) => p.path()))));
    const state = async (label) => {
      const r = await run('state ' + label, async (path) => {
        const pane = window.marxy.handle.panes().panes.find((p) => p.path() === path);
        if (!pane) return { err: 'no pane' };
        const b = pane.content.store().snapshot().buffer;
        const els = [...document.querySelectorAll('[data-marxy-s]')].map((e) => e.tagName + e.dataset.marxyS + '-' + e.dataset.marxyE);
        return { bytes: Array.from(b.bytes.slice(0)).length, b64: btoa(String.fromCharCode(...b.bytes.slice(0, 60000))), eol: b.eol, bom: b.bom, tl: b.text.length, bl: b.offsets.byteLength, text: b.text, at: Array.from({ length: 40 }, (_, k) => b.offsets.at(Math.floor(k * b.text.length / 39))), els };
      }, path);
      return r;
    };
    const edit = async ([path, i]) => {
      const st = window.marxy.handle.panes().panes.find((p) => p.path() === path).content.store();
      const b = st.snapshot().buffer.bytes;
      let at = Math.floor(((i * 7919) % 1000) / 1000 * (b.length - 10));
      while (at > 0 && b[at - 1] !== 0x0a) at--;
      return st.apply({ range: { file: path, start: at, end: at }, replacement: ['X', 'é', '😀', 'ab'][i % 4], label: 'p' });
    };
    for (let i = 0; i < 270; i++) await page.evaluate(edit, [path, i]);
    const compare = async (label) => {
      await page.waitForTimeout(800);
      const a = await state(label);
      const bytes = await page.evaluate((path) => { const b = window.marxy.handle.panes().panes.find((p) => p.path() === path).content.store().snapshot().buffer.bytes; let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }, path);
      const fp = `/demo/fresh-${name}-${label}.md`;
      await plantBytes(page, fp, Buffer.from(bytes, 'base64'));
      await open(page, fp, 2000);
      const f = await state('fresh-' + label);
      const diffs = [];
      for (const k of ['eol', 'bom', 'tl', 'bl', 'text']) if (a[k] !== f[k]) diffs.push(k);
      if (JSON.stringify(a.at) !== JSON.stringify(f.at)) diffs.push('offsets');
      if (a.els.length !== f.els.length) diffs.push(`elCount ${a.els.length}/${f.els.length}`);
      else { const i = a.els.findIndex((v, k) => v !== f.els[k]); if (i >= 0) diffs.push(`el#${i} ${a.els[i]} vs ${f.els[i]}`); }
      console.log(name, label, 'els', a.els.length, 'DIFFS:', diffs.join(' | ') || 'none');
      await open(page, path, 2000);
    };
    await compare('edited');
    await page.evaluate(async (path) => { const st = window.marxy.handle.panes().panes.find((p) => p.path() === path).content.store(); while (await st.undo()); }, path);
    await compare('undone');
    await page.evaluate(async (path) => { const st = window.marxy.handle.panes().panes.find((p) => p.path() === path).content.store(); while (await st.redo()); }, path);
    await compare('redone');
  }
};
