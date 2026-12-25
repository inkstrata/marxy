// Takes the pictures of this design: the app of this tree with the trial sheets laid over it and `marks.js` doing in the page
// what the build's pass will do before it is painted. From apps/desktop:
//   MARXY_ROOT=<this checkout> ONLY=1a,3a node scripts/shots.mjs <this file> --out <folder>
// `plan.json` says what each picture shows. A print is written as a PDF into the folder PDF names.
import { readFileSync, writeFileSync } from 'node:fs';

const here = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const root = process.env.MARXY_ROOT.replace(/[\\/]?$/, '/');
const only = process.env.ONLY?.split(',');
const ready = 'work/reports/2026-11-26-release-readiness/';
const docs = {
  list: ready + '03-macos-test-failures.md', table: ready + '05-outstanding-work.md', heads: ready + '01-release-mechanics.md',
  audit: 'docs/research/audit-2026-10/05-performance-audit.md', glance: 'docs/research/audit-2026-10/05-performance-audit.md',
  hunt: 'work/runs/2026-12-11-hunt-09/findings.md', mixed: 'several-styles.md',
};
const at = { audit: '6.1 Per corpus file', list: 'Findings', heads: 'Findings' };
const sizes = { narrow: [620, 900], middle: [1200, 900], wide: [1800, 1000] };
const sheet = (c) => (c.endsWith('.css') ? here(c) : c.replace(/([\w-]+\.css)/g, (n) => here(n)));

export default async ({ boot, shot, plantText, open }) => {
  for (const v of JSON.parse(here('plan.json'))) {
    if (only && !only.includes(v.file)) continue;
    const doc = v.docs[0];
    const [w, h] = sizes[v.sizes[0]];
    let page;
    // A busy machine can take longer to serve the first page than the scene waits.
    for (let tries = 0; !page; tries++) page = await boot('README.md', { w, h, scale: v.scale ?? 1 }).catch((e) => { if (tries > 4) throw e; });
    if (v.css) {
      await page.addStyleTag({ content: v.css.map(sheet).join('\n') });
      await page.evaluate(`(${here('marks.js').replace(/^\/\/.*\n/, '')})(${JSON.stringify(v.opts ?? {})})`);
    }
    await plantText(page, `/demo/${docs[doc]}`, doc === 'mixed' ? here(docs[doc]) : readFileSync(root + docs[doc], 'utf8'));
    await open(page, `/demo/${docs[doc]}`);
    await page.waitForTimeout(600);
    if (v.schemes?.[0] === 'light') await page.keyboard.press('Shift+N');
    await page.evaluate(() => window.__place?.());
    await page.waitForTimeout(500);
    await page.evaluate(([to, head]) => {
      const all = [...document.querySelectorAll('.marxy-article :is(h1,h2,h3,li,tr,th)')];
      const el = all.find((e) => (to ? new RegExp(to).test(`${e.dataset.id ?? ''} ${e.textContent.trim()}`.trim()) : e.textContent.trim() === head));
      if (!el) return;
      el.scrollIntoView({ block: 'start' });
      let box = el;
      while (box && (box.matches('table') || box.scrollHeight <= box.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
      if (to) (box ?? document.scrollingElement).scrollBy(0, -100);
    }, [v.to, at[doc]]);
    await page.waitForTimeout(300);
    if (v.js) await page.evaluate(v.js.endsWith('.js') ? `(${here(v.js)})(${JSON.stringify(v.args ?? {})})` : v.js);
    if (v.pdf) {
      await page.evaluate(() => {
        document.documentElement.dataset.marxyPrint = 'paper';
        document.querySelector('section.marxy-pane').setAttribute('data-marxy-print-pane', '');
      });
      const margin = Object.fromEntries(['top', 'bottom', 'left', 'right'].map((side) => [side, '18mm']));
      writeFileSync(`${process.env.PDF ?? '.'}/${v.file}.pdf`, await page.pdf({ width: '210mm', height: '297mm', margin, printBackground: true }));
    } else {
      await page.evaluate(([text, c]) => {
        const d = document.createElement('div');
        d.textContent = text;
        d.style.cssText = `position:fixed;z-index:9999;left:${c.x}px;top:${c.y}px;width:${c.width}px;height:36px;box-sizing:border-box;padding:0 14px;font:600 15px/36px var(--marxy-face-chrome);background:#2b2a55;color:#eceaff;white-space:nowrap`;
        document.body.append(d);
      }, [v.say, v.clip]);
      await shot(page, v.file, { wait: 350, clip: v.clip });
    }
    await page.close();
  }
};
