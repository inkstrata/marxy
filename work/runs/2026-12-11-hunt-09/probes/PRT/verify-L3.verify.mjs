const nb = JSON.stringify({ cells: [
  { cell_type: 'code', metadata: {}, source: ['x = 1\n', 'print(x)'], outputs: [], execution_count: 1 },
  { cell_type: 'markdown', metadata: {}, source: ['# Title\n', '\n', 'Body line "quoted".'] },
], metadata: {}, nbformat: 4, nbformat_minor: 5 }, null, 2) + '\n';
const tr = [
  { type: 'user', message: { role: 'user', content: 'hi' }, timestamp: '2026-10-12T10:00:00Z' },
  { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Running.' }, { type: 'tool_use', id: 't1', name: 'bash', input: { command: 'ls' } }] }, timestamp: '2026-10-12T10:00:05Z' },
  { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'a b c' }] }, timestamp: '2026-10-12T10:00:06Z' },
  { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Done.' }] }, timestamp: '2026-10-12T10:00:07Z' },
].map(o => JSON.stringify(o)).join('\n') + '\n';
const FILES = [["transcripts/2026-10-12-session.jsonl", null, "k l j", "PRT-02 fixture"],["transcripts/2026-10-12-session.jsonl", null, "k l j j", "PRT-02 fixture next"]];
const race = (p, ms, w) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('STALL ' + w)), ms))]);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const cb = () => page.evaluate(() => { const l = window.marxy.handle.shell.calls.filter(c => c.method === 'clipboardWriteItem'); const rep = l.at(-1)?.args[0].find(r => r.type === 'public.utf8-plain-text'); return { n: l.length, t: rep ? new TextDecoder().decode(rep.bytes) : null }; });
  const snap = () => page.evaluate(() => { const b = document.querySelector('.marxy-verb-bar'); const art = document.querySelector('[data-marxy-pane="0"] .marxy-article'); return { where: b && !b.hidden ? b.querySelector('.marxy-verb-bar-where')?.textContent : null, verbs: b && !b.hidden ? [...b.querySelectorAll('[data-marxy-verb]')].map(x => x.textContent.trim()).join('|') : null, xray: document.querySelectorAll('.marxy-xray').length, hidden: art ? [...art.querySelectorAll('*')].filter(e => getComputedStyle(e).display === 'none').length : -1, notices: [...document.querySelectorAll('.marxy-notice-text')].map(e => e.textContent).join('//') }; });
  for (const [name, text, seq, tag] of FILES) {
    console.log('\n=== ' + tag + ' ' + name);
    try {
      if (text) await plantText(page, '/demo/' + name, text);
      await race(open(page, '/demo/' + name), 10000, 'open');
      await page.waitForTimeout(700);
      await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
      for (const k of seq.split(' ')) { await race(page.keyboard.press(k), 10000, k); await page.waitForTimeout(100); }
      const s0 = await snap();
      const n0 = (await cb()).n;
      await page.keyboard.press('c'); await page.waitForTimeout(150);
      const c = await cb();
      await page.keyboard.press('Shift+c'); await page.waitForTimeout(150);
      const C = await cb();
      console.log('where', JSON.stringify(s0.where), 'verbs', s0.verbs);
      console.log('c =', c.n > n0 ? JSON.stringify(c.t) : 'NOCOPY');
      console.log('C =', JSON.stringify(C.t));
      for (const v of ['x', 'v']) {
        const a = await snap(); await page.keyboard.press(v); await page.waitForTimeout(300); const z = await snap();
        console.log(v, JSON.stringify({ xray: [a.xray, z.xray], hidden: [a.hidden, z.hidden], notices: z.notices }));
        await page.keyboard.press('Escape'); await page.waitForTimeout(100);
      }
    } catch (e) { console.log('ERR', e.message); }
  }
};
