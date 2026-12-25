// The pictures of this folder, on real reports of this repository. From apps/desktop:
//   MARXY_ROOT=<this checkout> SUFFIX=before|after node scripts/shots.mjs <this file> --out <folder>
import { readFileSync } from 'node:fs';

const root = process.env.MARXY_ROOT.replace(/[\\/]?$/, '/');
const work = 'work/reports/2026-11-26-release-readiness/05-outstanding-work.md';
const audit = 'docs/research/audit-2026-10/05-performance-audit.md';
const size = { narrow: [620, 900], wide: [1800, 1000] };

export default async ({ boot, shot, plantText, open }) => {
  for (const [name, doc, at, w, scheme] of [
    ['work-wide', work, '^id', 'wide', 'dark'],
    ['work-narrow', work, '^id', 'narrow', 'dark'],
    ['work-wide-light', work, '^id', 'wide', 'light'],
    ['audit-wide', audit, '^File\\s+Parse', 'wide', 'dark'],
  ]) {
    const page = await boot('README.md', { w: size[w][0], h: size[w][1], scale: 1 });
    await plantText(page, `/demo/${doc}`, readFileSync(root + doc, 'utf8'));
    await open(page, `/demo/${doc}`);
    await page.waitForTimeout(600);
    if (scheme === 'light') await page.keyboard.press('Shift+N');
    await page.waitForTimeout(500);
    await page.evaluate((to) => {
      const el = [...document.querySelectorAll('#doc :is(tr, th)')].find((e) => new RegExp(to, 'i').test(e.textContent.trim()));
      el?.closest('table').scrollIntoView({ block: 'start' });
      let box = el?.closest('table').parentElement;
      while (box && (box.scrollHeight <= box.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
      (box ?? document.scrollingElement).scrollBy(0, -100);
    }, at);
    const table = await page.evaluate(() => {
      const t = document.querySelector('#doc table');
      return { h: Math.round(t.getBoundingClientRect().height), w: Math.round(t.scrollWidth), room: t.clientWidth };
    });
    console.log(name, process.env.SUFFIX, JSON.stringify(table));
    await shot(page, `${name}-${process.env.SUFFIX}`, { wait: 350 });
    await page.close();
  }
};
