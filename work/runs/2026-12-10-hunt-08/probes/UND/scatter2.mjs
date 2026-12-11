const enc = new TextEncoder();
function mkdoc(eol, stray) {
  let s = '';
  for (let i = 0; i < 120; i++) s += `## Heading ${i} 😀 é${eol}${eol}Paragraph ${i} with *emph* and \`code\` 日本語 😀.${eol}${eol}- item a${i}${eol}- item b${i}${eol}${eol}`;
  const b = [...enc.encode(s)];
  if (stray) b.splice(900, 0, 0xe9);
  return new Uint8Array(b);
}
const race = (p, l, ms = 20000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('STALL ' + l)), ms))]);
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [name, eol, stray] of [['lf', '\n', false], ['crlf', '\r\n', false]]) {
    const path = `/demo/sc-${name}.md`;
    await plantBytes(page, path, mkdoc(eol, stray));
    await open(page, path, 1500);
    const run = async (label, fn, arg) => { const t0 = Date.now(); try { const r = await race(page.evaluate(fn, arg), label); console.log(name, label, Date.now() - t0, 'ms', JSON.stringify(r)); return r; } catch (e) { console.log(name, label, 'FAILED', e.message.split('\n')[0]); return null; } };
    const edit = async ([path, i]) => {
      const st = window.marxy.handle.panes().panes.find((p) => p.path() === path).content.store();
      const b = st.snapshot().buffer.bytes;
      let at = Math.floor(((i * 7919) % 1000) / 1000 * (b.length - 10));
      while (at > 0 && b[at - 1] !== 0x0a) at--;
      return st.apply({ range: { file: path, start: at, end: at }, replacement: ['X', 'é', '😀', 'ab'][i % 4], label: 'p' });
    };
    for (let i = 0; i < 270; i++) { const r = await run('edit' + i, edit, [path, i]); if (r === null) break; }
    const sn = () => { const st = window.marxy.handle.panes().panes.find((p) => p.path() === arguments[0]).content.store(); return 0; };
    await run('undo-all', async (path) => { const st = window.marxy.handle.panes().panes.find((p) => p.path() === path).content.store(); let n = 0; while (await st.undo()) n++; return n; }, path);
    await run('redo-all', async (path) => { const st = window.marxy.handle.panes().panes.find((p) => p.path() === path).content.store(); let n = 0; while (await st.redo()) n++; return n; }, path);
  }
};
