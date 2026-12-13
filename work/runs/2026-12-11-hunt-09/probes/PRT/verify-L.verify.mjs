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
const FILES = [
  ['v1.ipynb', nb, 'k', 'PRT-01 md cell (k from end)'],
  ['v1.ipynb', nb, 'k k', 'PRT-01 code cell'],
  ['v2.jsonl', tr, 'k k l j', 'PRT-02 tool block'],
  ['v3.log', '2026-01-01T00:00:00Z INFO  a\n2026-01-01T00:00:01Z ERROR bad\n    at f (x:1)\n    at g (y:2)\n2026-01-01T00:00:02Z INFO  b\n', 'k k k', 'PRT-03 (3 k from end = frame 2)'],
  ['v3.log', '2026-01-01T00:00:00Z INFO  a\n2026-01-01T00:00:01Z ERROR bad\n    at f (x:1)\n    at g (y:2)\n2026-01-01T00:00:02Z INFO  b\n', 'k k k k', 'PRT-03 ERROR head'],
  ['v4.jsonl', '{"p":1}\r\n{"q":[2]}\r\n{"r":"s"}\r\n', 'k', 'PRT-04'],
  ['v5.patch', 'diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -1 +1 @@\n-1\n+2\ndiff --git a/b b/b\n--- a/b\n+++ b/b\n@@ -1 +1 @@\n-3\n+4\ndiff --git a/c b/c\n--- a/c\n+++ b/c\n@@ -1 +1 @@\n-5\n+6\n', 'k k', 'PRT-05 middle hunk'],
  ['v5.patch', 'diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -1 +1 @@\n-1\n+2\ndiff --git a/b b/b\n--- a/b\n+++ b/b\n@@ -1 +1 @@\n-3\n+4\ndiff --git a/c b/c\n--- a/c\n+++ b/c\n@@ -1 +1 @@\n-5\n+6\n', 'k k k', 'PRT-05 first hunk'],
  ['v6.csv', 'id,tag,tag\n1,a,b\n2,c,d\n', 'k l j', 'PRT-07 cell 2'],
  ['v6.csv', 'id,tag,tag\n1,a,b\n2,c,d\n', 'k l j j', 'PRT-07 cell 3'],
  ['v7.json', '{"alpha":1,"beta":{"g":2},"delta":[3,4]}\n', 'k k', 'PRT-09 a'],
  ['v7.json', '{"alpha":1,"beta":{"g":2},"delta":[3,4]}\n', 'k', 'PRT-09 b'],
];
const race = (p, ms, w) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('STALL ' + w)), ms))]);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const cb = () => page.evaluate(() => { const l = window.marxy.handle.shell.calls.filter(c => c.method === 'clipboardWriteItem'); const rep = l.at(-1)?.args[0].find(r => r.type === 'public.utf8-plain-text'); return { n: l.length, t: rep ? new TextDecoder().decode(rep.bytes) : null }; });
  const snap = () => page.evaluate(() => { const b = document.querySelector('.marxy-verb-bar'); const art = document.querySelector('[data-marxy-pane="0"] .marxy-article'); return { where: b && !b.hidden ? b.querySelector('.marxy-verb-bar-where')?.textContent : null, verbs: b && !b.hidden ? [...b.querySelectorAll('[data-marxy-verb]')].map(x => x.textContent.trim()).join('|') : null, xray: document.querySelectorAll('.marxy-xray').length, hidden: art ? [...art.querySelectorAll('*')].filter(e => getComputedStyle(e).display === 'none').length : -1, notices: [...document.querySelectorAll('.marxy-notice-text')].map(e => e.textContent).join('//') }; });
  for (const [name, text, seq, tag] of FILES) {
    console.log('\n=== ' + tag + ' ' + name);
    try {
      await plantText(page, '/demo/' + name, text);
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
