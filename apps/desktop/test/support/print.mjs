// Export's Print to a PDF, and the page as the sheet shows it. The system's print stands still: it begins and says no more
// until `over`.
import { strict as assert } from 'node:assert';

/** A4 less 18 mm on each side, in CSS px. */
const SHEET = ((210 - 36) * 96) / 25.4;

export const openExport = async (page) => {
  await page.evaluate(async () => {
    window.print = () => {
      window.__prints = (window.__prints ?? 0) + 1;
    };
    await window.__marxyHandle.commands().find((c) => c.id === 'document.export').run({});
  });
  await page.click('.marxy-drawer [data-marxy-left-row="a:pdf"] .marxy-l-nm');
};
/** Print to a PDF pressed; the system's print begins and says no more. */
export const print = async (page) => {
  const before = await page.evaluate(() => window.__prints ?? 0);
  await page.click('.marxy-drawer .marxy-l-btns .marxy-l-pri');
  await page.waitForFunction((n) => (window.__prints ?? 0) > n, before);
  await lookOnSheet(page);
};
export const over = (page) => page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

/** Puts `__onSheet(read)` in the page: its print rules on, its screen rules off, and it a sheet wide, while `read` runs. */
export const lookOnSheet = (page) =>
  page.evaluate((sheet) => {
    window.__onSheet = (read) => {
      const turned = [];
      const turn = (rules) => {
        for (const rule of rules) {
          const media = rule instanceof CSSMediaRule ? rule.media.mediaText : '';
          if (media === 'print' || media === 'screen') {
            turned.push([rule, media]);
            rule.media.mediaText = media === 'print' ? 'all' : 'not all';
          }
          if (rule.cssRules) turn(rule.cssRules);
        }
      };
      for (const s of [...document.styleSheets, ...document.adoptedStyleSheets]) turn(s.cssRules);
      const main = document.querySelector('#marxy-main');
      const had = main.getAttribute('style');
      // The window laid out as a sheet is shorter than its place: WebKit takes it to the top, and it goes back after.
      const top = document.scrollingElement.scrollTop;
      main.style.cssText = `position: absolute; left: 0; top: 0; width: ${sheet}px;`;
      try {
        return read();
      } finally {
        if (had === null) main.removeAttribute('style');
        else main.setAttribute('style', had);
        for (const [rule, media] of turned) rule.media.mediaText = media;
        document.scrollingElement.scrollTop = top;
      }
    };
  }, SHEET);

/** The page laid out on a sheet, in print media: every run of text and every drawing, with how far right it reaches from the sheet's left edge. */
export const onSheet = (page) =>
  page.evaluate(() => window.__onSheet(() => {
    const left = document.querySelector('#marxy-main').getBoundingClientRect().left;
    const pane = document.querySelector('[data-marxy-print-pane]');
    const shown = (r) => r.width > 0 && r.height > 0;
    // Cut by a box that scrolls or hides on the way up, it is not on the paper, wherever it lies.
    const visible = (el, r) => {
      let right = r.right;
      for (let at = el; at && at !== pane; at = at.parentElement) if (getComputedStyle(at).overflowX !== 'visible') right = Math.min(right, at.getBoundingClientRect().right);
      return r.right <= right + 1;
    };
    const texts = [];
    const walk = document.createTreeWalker(pane.querySelector('.marxy-article'), NodeFilter.SHOW_TEXT);
    const r = document.createRange();
    while (walk.nextNode()) {
      const n = walk.currentNode;
      const up = n.parentElement;
      if (!n.data.trim() || up.closest('.katex-mathml, svg') || !up.checkVisibility()) continue;
      r.selectNodeContents(n);
      const rects = [...r.getClientRects()].filter(shown);
      if (rects.length === 0) continue;
      const right = Math.max(...rects.map((x) => x.right));
      texts.push({ text: n.data.trim(), cell: up.closest('td, th') !== null, right: right - left, left: Math.min(...rects.map((x) => x.left)) - left, cut: !rects.every((x) => visible(up, x)), lines: new Set(rects.map((x) => Math.round(x.top))).size });
    }
    const drawings = [...pane.querySelectorAll('.marxy-article :is(.marxy-diagram-scroll > svg, img)')].map((el) => {
      const b = el.getBoundingClientRect();
      return { name: el.localName, width: b.width, right: b.right - left, cut: !visible(el.parentElement, b) };
    });
    return { texts, drawings };
  }));

export const allOn = (seen, what) => {
  const off = [...seen.texts, ...seen.drawings].filter((t) => t.cut || t.right > SHEET || t.left < 0);
  assert.deepEqual(off, [], `${what}: nothing is past the sheet's edge or cut off`);
};
export const cellsOf = (seen) => new Set(seen.texts.filter((t) => t.cell).map((t) => t.text));
