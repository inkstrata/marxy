// For one part of each kind, press each verb and see what changed: x-ray box, tray size, mode, notices, hidden siblings.
const FILES = {
  'q.csv': ['1,"Smith, J","line one\r\nline two",x\r\n2,"say ""hi""",,y\r\n', 'k k k', 'k k k l j'],
  'app.log': ['2026-10-14T16:02:11Z INFO  start\n2026-10-14T16:02:12Z ERROR boom\n    at foo (a.rs:1)\n', 'k', 'k k'],
  'l.jsonl': ['{"a":1}\n{"b":2}\n', 'k', 'k'],
  'm.patch': ['diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-a\n+b\n', 'k', 'k l'],
  'j.json': ['{"a": 1, "b": {"c": [1,2]}, "d": "x"}\n', 'k k k', 'k k k l'],
};
const race = (p, ms, w) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('STALL ' + w)), ms))]);
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const real = process.env.REAL;
  const items = [['fixture:notebooks/tide-heights.ipynb', null, 'k j j'], ['fixture:notebooks/tide-heights.ipynb', null, 'k j j l'], ['fixture:notebooks/tide-heights.ipynb', null, 'k j j j l'], ['fixture:transcripts/2026-10-12-session.jsonl', null, 'k'], ['fixture:sessions/2026-10-13-deploy.txt', null, 'k'], ['fixture:archives/harbour-survey-2026.zip', null, 'k']];
  const plan = [...Object.entries(FILES).flatMap(([n, [t, a, b]]) => [[n, t, a], [n, t, b]]), ...(process.env.NOFIX ? [] : items)];
  for (const [name, text, seq] of plan) {
    const verbs = (process.env.VERBS || 'x y z v n o').split(' ');
    for (const verb of verbs) {
      const path = name.startsWith('fixture:') ? '/demo/' + name.slice(8) : '/demo/' + name;
      try {
        if (text !== null) await plantText(page, path, text);
        await race(open(page, path), 10000, 'open');
        await page.waitForTimeout(600);
        await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
        for (const k of seq.split(' ')) { await page.keyboard.press(k); await page.waitForTimeout(80); }
        const snap = () => page.evaluate(() => {
          const b = document.querySelector('.marxy-verb-bar');
          const art = document.querySelector('[data-marxy-pane="0"] .marxy-article');
          return { where: b && !b.hidden ? b.querySelector('.marxy-verb-bar-where')?.textContent : null, verbs: b && !b.hidden ? [...b.querySelectorAll('[data-marxy-verb]')].map(x => x.textContent.trim()).join('|') : null,
            xray: document.querySelectorAll('.marxy-xray').length, hidden: art ? [...art.querySelectorAll('*')].filter(e => getComputedStyle(e).display === 'none').length : -1,
            notices: [...document.querySelectorAll('.marxy-notice-text')].map(e => e.textContent).join(' // '), mode: window.marxy.handle.panes().focused.view.mode,
            tray: (document.querySelector('[data-marxy-tray-count]')?.textContent) ?? null, tabs: window.marxy.handle.panes().focused.path() };
        });
        const a = await snap();
        await page.keyboard.press(verb === '\\' ? 'Backslash' : verb); await page.waitForTimeout(350);
        const z = await snap();
        const diff = Object.keys(a).filter(k => a[k] !== z[k] && k !== 'where').map(k => `${k}: ${JSON.stringify(a[k])} -> ${JSON.stringify(z[k])}`);
        console.log(`${name.replace('fixture:', '')} [${seq}] ${a.where} verbs=${a.verbs}\n   ${verb}: ${diff.length ? diff.join(' ; ') : 'NOTHING CHANGED'}`);
        await page.keyboard.press('Escape'); await page.waitForTimeout(100);
      } catch (e) { console.log(name, verb, 'ERR', e.message); }
    }
  }
};
