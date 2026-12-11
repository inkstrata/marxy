const FILES = {
  'data/release.json': null, 'sheets/tide-log-2026.xlsx': null, 'mail/low-water-notice.eml': null, 'data/ci.yaml': null, 'data/p95-latency.csv': null, 'data/index-runs.jsonl': null,
  'logs/build-2026-10-14.log': null, 'patches/fix-refresh-header.patch': null, 'sessions/2026-10-13-deploy.txt': null,
  'transcripts/2026-10-12-session.jsonl': null, 'notebooks/tide-heights.ipynb': null, 'archives/harbour-survey-2026.zip': null,
};
const STEPS = Number(process.env.STEPS || 8);
const only = process.env.ONLY;
const race = (p, ms, what) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('STALL ' + what)), ms))]);
export default async ({ boot, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const f of Object.keys(FILES)) {
    if (only && !f.includes(only)) continue;
    console.log('\n=== ' + f);
    try {
      await race(open(page, '/demo/' + f), 10000, 'open');
      await page.waitForTimeout(600);
      await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
      const SEQ = (process.env.SEQ || 'g g j j j j j j').split(' ');
      for (let i = 0; i < SEQ.length; i++) {
        await race(page.keyboard.press(SEQ[i] === 'G' ? 'Shift+g' : SEQ[i]), 10000, SEQ[i]);
        await page.waitForTimeout(120);
        const st = await page.evaluate(() => {
          const bar = document.querySelector('.marxy-verb-bar');
          const shown = bar && !bar.hidden;
          const cur = document.querySelector('[data-marxy-pane="0"] .marxy-cursor');
          return { cur: cur ? cur.textContent.trim().replace(/\s+/g, ' ').slice(0, 70) : null, where: shown ? bar.querySelector('.marxy-verb-bar-where')?.textContent : null, what: shown ? bar.querySelector('.marxy-verb-bar-what')?.textContent : null, verbs: shown ? [...bar.querySelectorAll('[data-marxy-verb]')].map(b => b.textContent.trim()).join('|') : null };
        });
        const cb = async () => page.evaluate(() => { const l = window.marxy.handle.shell.calls.filter(c => c.method === 'clipboardWriteItem'); const last = l.at(-1); const rep = last?.args[0].find(r => r.type === 'public.utf8-plain-text'); return { n: l.length, t: rep ? new TextDecoder().decode(rep.bytes) : null }; });
        const n0 = (await cb()).n;
        await page.keyboard.press('c'); await page.waitForTimeout(150);
        const c = await cb();
        await page.keyboard.press('Shift+c'); await page.waitForTimeout(150);
        const C = await cb();
        console.log(`#${i} key=${SEQ[i]} cur=${JSON.stringify(st.cur)} where=${JSON.stringify(st.where)} what=${JSON.stringify(st.what)}\n   c=${c.n > n0 ? JSON.stringify(c.t?.slice(0, +(process.env.W||120))) : 'NOCOPY'}\n   C=${JSON.stringify(C.t?.slice(-(+(process.env.W||70))))}`);
      }
    } catch (e) { console.log('ERR', e.message); }
  }
};
