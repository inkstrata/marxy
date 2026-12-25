// What a sheet of paper shows of the page in front: every column of a wide table, all of a formula, a diagram, code and a
// picture, and lines wrapped at the paper's width; the page in the window as it was; and two prints in a row, each its own.
// The system's print stands still, and the page is laid out as on a sheet, read and put back in one go: a wait in between,
// as Playwright's print media would have, lets the app set the page again for the new width, which hides how it prints.
// Playwright WebKit.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

/** A4 less 18 mm on each side, in CSS px. */
const SHEET = ((210 - 36) * 96) / 25.4;
const range = (n, f) => [...Array(n)].map((_, i) => f(i + 1));
const table = (rows) => [`| ${rows[0].join(' | ')} |`, `|${rows[0].map(() => '---').join('|')}|`, ...rows.slice(1).map((r) => `| ${r.join(' | ')} |`)].join('\n');
const SENTENCE = 'The reader opens the file and looks at the words on the page, which were set for the width of the window and not for the sheet of paper that they are about to be printed on.';
const WIDE = '/r/wide.md';
const CSV = '/r/wide.csv';
const NOTED = '/r/noted.csv';
const PLAIN = '/r/plain.md';
const FILES = {
  [WIDE]: [
    '# Wide',
    table([range(14, (i) => `Column${i}`), ...range(3, (r) => range(14, (i) => `cell-${r}-${i}-words`))]),
    table([range(24, (i) => `k${i}`), range(24, (i) => `${12000 + i}`)]),
    table([['Date', 'State', 'Address', 'Note'], ['2026-12-21', 'finished', `https://example.org/${'abcdefghij'.repeat(20)}`, SENTENCE]]),
    `- An item with a table:\n\n${table([range(11, (i) => `Heading${i}`), range(11, (i) => `value${i}`)]).replace(/^/gm, '  ')}`,
    `> ${table([range(50, (i) => `c${i}`), range(50, (i) => `${1000 + i}`)]).replaceAll('\n', '\n> ')}`,
    table([['Small', 'Table'], ['one', 'two']]),
    `$$\n${range(30, (i) => `\\alpha_{${i}} x^{${i}}`).join(' + ')} = \\mathrm{LASTTERM}\n$$`,
    `\`\`\`mermaid\ngraph LR\n${range(12, (i) => `  N${i}[Step number ${i}] --> N${i + 1}[Step number ${i + 1}]`).join('\n')}\n\`\`\``,
    `\`\`\`ts\nconst all = [${range(40, (i) => `word${i}`).join(', ')}];\n\`\`\``,
    '![A wide picture](wide.svg)',
    'The end.',
  ].join('\n\n'),
  '/r/wide.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="200"><rect width="1600" height="200" fill="#cde"/></svg>',
  [CSV]: [range(14, (i) => `Column${i}`), ...range(3, (r) => range(14, (i) => `cell-${r}-${i}-words`))].map((r) => r.join(',')).join('\n'),
  [NOTED]: `id,note,end\n1,"${SENTENCE}",the last column\n2,short,z\n`,
  [PLAIN]: ['# Plain', ...range(4, (i) => `Paragraph ${i}. ${SENTENCE} ${SENTENCE}`), '## Next', 'Short.'].join('\n\n'),
};

const openExport = async (page) => {
  await page.evaluate(async () => {
    window.print = () => {
      window.__prints = (window.__prints ?? 0) + 1;
    };
    await window.__marxyHandle.commands().find((c) => c.id === 'document.export').run({});
  });
  await page.click('.marxy-drawer [data-marxy-left-row="a:pdf"] .marxy-l-nm');
};
/** Print to a PDF pressed; the system's print begins and says no more. */
const print = async (page) => {
  const before = await page.evaluate(() => window.__prints ?? 0);
  await page.click('.marxy-drawer .marxy-l-btns .marxy-l-pri');
  await page.waitForFunction((n) => (window.__prints ?? 0) > n, before);
  await sheetIn(page);
};
const over = (page) => page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

/** Puts `__onSheet(read)` in the page: its print rules on, its screen rules off, and it a sheet wide, while `read` runs. */
const sheetIn = (page) =>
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
      main.style.cssText = `position: absolute; left: 0; top: 0; width: ${sheet}px;`;
      try {
        return read();
      } finally {
        if (had === null) main.removeAttribute('style');
        else main.setAttribute('style', had);
        for (const [rule, media] of turned) rule.media.mediaText = media;
      }
    };
  }, SHEET);

/** The page laid out on a sheet, in print media: every run of text and every drawing, with how far right it reaches from the sheet's left edge. */
const onSheet = (page) =>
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

const allOn = (seen, what) => {
  const off = [...seen.texts, ...seen.drawings].filter((t) => t.cut || t.right > SHEET || t.left < 0);
  assert.deepEqual(off, [], `${what}: nothing is past the sheet's edge or cut off`);
};
const cellsOf = (seen) => new Set(seen.texts.filter((t) => t.cell).map((t) => t.text));

test('every column of a wide table is on the sheet, and all of a formula, a diagram, code and a picture', async () => {
  await withFrame({ files: FILES, open: [WIDE] }, async (page) => {
    await page.waitForSelector('.marxy-article .marxy-diagram-scroll > svg');
    await page.waitForSelector('.marxy-article .katex-display');
    await page.waitForFunction(() => document.querySelector('.marxy-article img')?.naturalWidth > 0);
    await openExport(page);
    await print(page);
    const seen = await onSheet(page);
    allOn(seen, 'A4');
    const cells = cellsOf(seen);
    for (const want of [...range(14, (i) => `Column${i}`), ...range(14, (i) => `cell-3-${i}-words`), ...range(24, (i) => `${12000 + i}`), ...range(11, (i) => `value${i}`), ...range(50, (i) => `${1000 + i}`)]) assert.ok(cells.has(want), `${want} is on the paper`);
    assert.ok(seen.texts.some((t) => t.text.includes('LASTTERM')), 'the formula to its last term');
    assert.deepEqual(seen.drawings.map((d) => d.name).sort(), ['img', 'svg']);
    // Made smaller, a table keeps its figures whole; an address longer than the sheet breaks, and the words beside it do not.
    const linesOf = (text) => seen.texts.find((t) => t.text === text).lines;
    assert.equal(linesOf('12024'), 1);
    assert.equal(linesOf('finished'), 1);
    assert.ok(linesOf(`https://example.org/${'abcdefghij'.repeat(20)}`) > 1);
  });
});

test('every column of a wide sheet is on the paper', async () => {
  await withFrame({ files: FILES, open: [CSV] }, async (page) => {
    await page.waitForSelector('.marxy-article .marxy-reading-table td');
    await openExport(page);
    await print(page);
    const seen = await onSheet(page);
    allOn(seen, 'A4');
    const cells = cellsOf(seen);
    for (const want of [...range(14, (i) => `Column${i}`), ...range(14, (i) => `cell-3-${i}-words`)]) assert.ok(cells.has(want), `${want} is on the paper`);
  });
});

test('a sheet whose sentences fit the paper once they are wrapped has them whole, and the columns after them', async () => {
  await withFrame({ files: FILES, open: [NOTED] }, async (page) => {
    await page.waitForSelector('.marxy-article .marxy-reading-table td');
    await openExport(page);
    await print(page);
    const seen = await onSheet(page);
    allOn(seen, 'A4');
    const cells = cellsOf(seen);
    for (const want of [SENTENCE, 'the last column', 'z']) assert.ok(cells.has(want), `${want} is on the paper`);
  });
});

/** How the first paragraph's words fall on lines, and how the same words fall where the browser alone wraps them, on a sheet. */
const wrapped = (page) =>
  page.evaluate(() => window.__onSheet(() => {
    const p = document.querySelector('.marxy-article p');
    const linesOf = (el) => {
      const lines = new Map();
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const r = document.createRange();
      const top = el.getBoundingClientRect().top;
      while (walk.nextNode()) {
        for (const m of walk.currentNode.data.matchAll(/\S+/g)) {
          r.setStart(walk.currentNode, m.index);
          r.setEnd(walk.currentNode, m.index + 1);
          const at = Math.round((r.getBoundingClientRect().top - top) / 4);
          // A word the page had broken in two is two runs of text here and one there, so its letters are what is compared.
          lines.set(at, (lines.get(at) ?? '') + m[0]);
        }
      }
      return [...lines.values()];
    };
    const breaks = p.querySelectorAll('.marxy-lb').length;
    const page = { lines: linesOf(p), height: p.clientHeight };
    const alone = document.createElement('p');
    alone.textContent = p.textContent;
    p.after(alone);
    const browser = { lines: linesOf(alone), height: alone.clientHeight };
    alone.remove();
    return { breaks, page, browser };
  }));
/** The page in the window: its markup and where its blocks lie. */
const windowNow = (page) =>
  page.evaluate(() => {
    const article = document.querySelector('.marxy-article');
    return { html: article.innerHTML, at: [...article.children].map((el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; }), sheets: document.adoptedStyleSheets.length, attrs: [...document.documentElement.attributes].map((a) => a.name) };
  });

for (const [name, viewport, config] of [['narrower', { width: 480, height: 900 }, ''], ['wider', { width: 1440, height: 900 }, 'size = 24\nmeasure = 80\n']])
  test(`a paragraph set ${name} than the sheet is wrapped at the paper's width, and the page in the window stays as it was`, async () => {
    await withFrame({ files: FILES, open: [PLAIN], viewport, config }, async (page) => {
      await openExport(page);
      await page.waitForFunction(() => document.querySelector('.marxy-article p.marxy-set .marxy-lb'));
      await page.evaluate(() => window.__marxyHandle.contentComplete());
      const before = await windowNow(page);
      await print(page);
      const seen = await wrapped(page);
      assert.ok(seen.breaks > 1 && seen.breaks + 1 !== seen.browser.lines.length, `the paragraph was set for the window, in ${seen.breaks + 1} lines`);
      assert.deepEqual(seen.page, seen.browser, 'on paper its lines are the browser’s own');
      allOn(await onSheet(page), 'A4');
      await over(page);
      assert.deepEqual(await windowNow(page), before, 'the page in the window is as it was');
    });
  });

test('a second print is its own, where the system never said that the first was over', async () => {
  await withFrame({ files: FILES, open: [PLAIN] }, async (page) => {
    // The timer that stands in for a system that says nothing, run by hand.
    await page.evaluate(() => {
      const set = window.setTimeout;
      window.__late = [];
      // As the timer does, it runs whether or not anything else has been printed; stopping it is not relied on.
      window.setTimeout = (f, ms, ...rest) => (ms >= 60_000 ? (window.__late.push(f), set(() => {}, 0)) : set(f, ms, ...rest));
    });
    // The cursor on a heading stands for its section: the selection Export offers.
    await page.evaluate((at) => window.__marxyHandle.selection.cursorAt(at), FILES[PLAIN].indexOf('## Next'));
    await openExport(page);
    await page.click('.marxy-drawer [data-marxy-left-row="w:selection"]');
    await page.click('.marxy-drawer [data-marxy-left-row="a:pdf"] .marxy-l-nm');
    await print(page);
    const shown = async () => {
      const seen = (await onSheet(page)).texts.map((t) => t.text.slice(0, 12));
      return seen.filter((t) => /^(Plain|Next|Short|Paragraph 1)/.test(t)).map((t) => t.split(' ')[0]);
    };
    assert.deepEqual(await shown(), ['Next', 'Short.'], 'the first prints the part alone');
    await page.click('.marxy-drawer [data-marxy-left-row="w:file"]');
    await page.click('.marxy-drawer [data-marxy-left-row="a:pdf"] .marxy-l-nm');
    await print(page);
    assert.deepEqual(await shown(), ['Plain', 'Paragraph', 'Next', 'Short.'], 'the second prints the whole page');
    const dressed = () => page.evaluate(() => ({ print: 'marxyPrint' in document.documentElement.dataset, pane: document.querySelectorAll('[data-marxy-print-pane]').length }));
    await page.evaluate(() => window.__late[0]());
    assert.deepEqual(await dressed(), { print: true, pane: 1 }, 'and the first one’s timer does not end it');
    await page.evaluate(() => window.__late.at(-1)());
    assert.deepEqual(await dressed(), { print: false, pane: 0 });
  });
});
