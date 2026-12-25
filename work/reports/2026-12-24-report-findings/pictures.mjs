// The pictures of this folder. From apps/desktop:
//   MARXY_ROOT=<this checkout> SUFFIX=before|after node scripts/shots.mjs <this file> --out <folder>
import { readFileSync } from 'node:fs';

const root = process.env.MARXY_ROOT.replace(/[\\/]?$/, '/');
const ready = 'work/reports/2026-11-26-release-readiness/';
const heads = `${ready}01-release-mechanics.md`;
const styles = 'work/reports/2026-12-24-report-page/trial/several-styles.md';
const list = `${ready}03-macos-test-failures.md`;
const size = { narrow: [620, 900], mid: [1200, 1000], wide: [1800, 1000] };

export default async ({ boot, shot, plantText, open }) => {
  for (const [name, doc, at, w, scheme] of [
    ['styles-wide', styles, null, 'mid', 'dark'],
    ['styles-narrow', styles, null, 'narrow', 'dark'],
    ['headings-wide', heads, '^[A-Z]+-?\\d+', 'wide', 'dark'],
    ['headings-narrow', heads, '^[A-Z]+-?\\d+', 'narrow', 'dark'],
    ['headings-wide-light', heads, '^[A-Z]+-?\\d+', 'wide', 'light'],
    ['list-wide', list, '^[A-Z]+-?\\d+', 'wide', 'dark'],
    ['list-wide-light', list, '^[A-Z]+-?\\d+', 'wide', 'light'],
  ]) {
    const page = await boot('README.md', { w: size[w][0], h: size[w][1], scale: 1 });
    await plantText(page, `/demo/${doc}`, readFileSync(root + doc, 'utf8'));
    await open(page, `/demo/${doc}`);
    await page.waitForTimeout(600);
    if (scheme === 'light') await page.keyboard.press('Shift+N');
    await page.waitForTimeout(500);
    const seen = await page.evaluate((to) => {
      const el = to && [...document.querySelectorAll('#doc :is(h2, h3, h4, li)')].find((e) => new RegExp(to).test(e.textContent.trim()));
      if (el) {
        el.scrollIntoView({ block: 'start' });
        let box = el.parentElement;
        while (box && (box.scrollHeight <= box.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
        (box ?? document.scrollingElement).scrollBy(0, -140);
      }
      return { at: el?.textContent.slice(0, 40) ?? null, kind: document.querySelector('section.marxy-pane')?.getAttribute('data-marxy-kind'), ids: document.querySelectorAll('#doc .marxy-id').length };
    }, at);
    console.log(name, process.env.SUFFIX, JSON.stringify(seen));
    await shot(page, `${name}-${process.env.SUFFIX}`, { wait: 350 });
    await page.close();
  }
};
