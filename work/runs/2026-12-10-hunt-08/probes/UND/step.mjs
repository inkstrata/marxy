const enc = new TextEncoder();
let s = ''; for (let i = 0; i < 120; i++) s += `## Heading ${i} 😀 é\n\nParagraph ${i} with *emph* 日本語 😀.\n\n- item a${i}\n- item b${i}\n\n`;
const race = (p, l) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('STALL ' + l)), 10000))]);
export default async ({ boot, plantText, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/s.md', s);
  await open(page, '/demo/s.md', 1500);
  const t = async (label, fn, arg) => { const t0 = Date.now(); try { const r = await race(page.evaluate(fn, arg), label); console.log(label, Date.now() - t0, 'ms', JSON.stringify(r)); } catch (e) { console.log(label, 'FAILED', e.message); } };
  await t('find pane', () => { const ps = window.marxy.handle.panes().panes; return ps.map((p) => p.path()); });
  for (let i = 0; i < 6; i++) await t('apply ' + i, async (i) => { const pane = window.marxy.handle.panes().panes.find((p) => p.path() === '/demo/s.md'); const st = pane.content.store(); return await st.apply({ range: { file: '/demo/s.md', start: 100 * (i + 1), end: 100 * (i + 1) }, replacement: 'X', label: 'p' }); }, i);
  await t('undo', async () => { const pane = window.marxy.handle.panes().panes.find((p) => p.path() === '/demo/s.md'); return await pane.content.store().undo(); });
};
