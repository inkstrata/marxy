// the article opens near the top of the window instead of reading as vertically
// centered, and its side gutter is a measure-derived remainder with a floor rather than a flat
// 3rem — Reader Typography ch.4 "Margins" ("these pages keep at least 16px on phones and 24px
// on larger screens"). Rendered over the corpus with Playwright WebKit, same page shape as
// grid.test.mjs.

import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { after, before, test as nodeTest } from 'node:test';
import { webkit } from 'playwright';
import { launchWebkit } from '../../../scripts/playwright-webkit.mjs';
import { openPage, renderCorpus, renderMarkdown } from './page.mjs';

const skip =
  !existsSync(webkit.executablePath()) && process.env.MARXY_BROWSER_TESTS_REQUIRED !== '1'
    ? 'Playwright WebKit is not installed here; MARXY_BROWSER_TESTS_REQUIRED=1 makes this a failure'
    : false;
const test = (name, fn) => nodeTest(name, { skip }, fn);

const CORPUS = ['01-long-technical.md', '02-readme-real-world.md', '14-marxy-plan.md'];

let browser;
before(async () => {
  if (!skip) browser = await launchWebkit();
});
after(async () => {
  await browser?.close();
});

test('the first line sits close to the top of the window at several viewport heights', async () => {
  const html = renderCorpus('01-long-technical.md');
  for (const height of [600, 900, 1400]) {
    const page = await openPage(browser, html, { height });
    const gap = await page.evaluate(() => document.getElementById('doc').firstElementChild.getBoundingClientRect().top);
    // Not a fraction of the viewport (which is what "looks vertically centered" would mean): a
    // fixed, small distance regardless of how tall the window is.
    assert.ok(gap < 20, `first block starts ${gap}px from the top at ${height}px tall (expected a small, fixed gap)`);
    assert.ok(gap < height * 0.05, `first block at ${gap}px reads as centered in a ${height}px window`);
    await page.close();
  }
});

test('the article top padding is one grid unit (half the line box), not three line boxes', async () => {
  const page = await openPage(browser, renderCorpus('01-long-technical.md'));
  const { paddingTop, half } = await page.evaluate(() => {
    const article = document.getElementById('doc');
    return { paddingTop: parseFloat(getComputedStyle(article).paddingTop), half: parseFloat(getComputedStyle(article).lineHeight) / 2 };
  });
  assert.equal(paddingTop, half);
  await page.close();
});

test('the side gutter never collapses below the minimum: 16px under 30em, 24px at or above it', async () => {
  const html = renderCorpus('01-long-technical.md');
  const cases = [
    [320, 16],
    [479, 16],
    [480, 24],
    [960, 24],
    [1920, 24],
  ];
  for (const [width, expected] of cases) {
    const page = await openPage(browser, html, { width });
    const paddingLeft = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('doc')).paddingLeft));
    assert.equal(paddingLeft, expected, `gutter ${paddingLeft}px at ${width}px wide, expected ${expected}px`);
    await page.close();
  }
});

test('at every gutter width, Centred puts the column in the middle', async () => {
  const html = renderCorpus('02-readme-real-world.md');
  for (const width of [320, 600, 960, 1280, 1920]) {
    const page = await openPage(browser, html, { width, column: 'centred' });
    const { left, right } = await page.evaluate(() => {
      const r = document.getElementById('doc').getBoundingClientRect();
      return { left: r.left, right: window.innerWidth - r.right };
    });
    assert.ok(Math.abs(left - right) < 1, `article is not centered at ${width}px: left ${left}, right ${right}`);
    await page.close();
  }
});

test('at every gutter width, Offset (the default) and Left lead the column by their rule, never past centred', async () => {
  const html = renderCorpus('02-readme-real-world.md');
  for (const column of [undefined, 'left']) {
    for (const width of [320, 600, 960, 1280, 1920]) {
      const page = await openPage(browser, html, { width, column });
      const m = await page.evaluate(() => {
        const a = document.getElementById('doc');
        const r = a.getBoundingClientRect();
        const s = getComputedStyle(a);
        const gutter = parseFloat(s.paddingLeft);
        const col = r.width - 2 * gutter;
        return { left: r.left, right: window.innerWidth - r.right, em: parseFloat(s.fontSize), free: Math.max(0, window.innerWidth - col - 2 * gutter) };
      });
      const lead = column === 'left' ? Math.min(m.free / 2, 2.5 * m.em) : Math.min(m.free / 2, Math.min(8 * m.em, Math.max(2.5 * m.em, m.free * 0.2)));
      const at = `${column ?? 'offset'} at ${width}px: ${JSON.stringify(m)}`;
      assert.ok(Math.abs(m.left - lead) < 1, `lead ${m.left}, not ${lead}: ${at}`);
      assert.ok(m.left <= m.right + 1, `past centred: ${at}`);
      await page.close();
    }
  }
});

test('a narrow window never lets the gutter shrink to zero or overflow the viewport', async () => {
  for (const file of CORPUS) {
    const page = await openPage(browser, renderCorpus(file), { width: 320 });
    const { paddingLeft, scrollWidth, clientWidth } = await page.evaluate(() => {
      const article = document.getElementById('doc');
      return {
        paddingLeft: parseFloat(getComputedStyle(article).paddingLeft),
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
    });
    assert.equal(paddingLeft, 16, `${file}: gutter ${paddingLeft}px at 320px wide`);
    assert.ok(scrollWidth <= clientWidth + 1, `${file}: the page scrolls sideways at 320px (${scrollWidth} > ${clientWidth})`);
    await page.close();
  }
});

// a mark hangs into the margin only as far as there is room, so it never crosses the gutter's
// floor (Reader Typography ch.4 "Margins": a minimum gutter of 16px on phones and 24px above). Where
// the room holds the whole hang, the markers still hang fully and the item text keeps the prose edge.
const LISTS = '- a bullet item\n- another\n\n1. first item\n2. second\n\n- [ ] an open task\n- [x] a done task\n';

/** Where the marks and the item text sit: measured as the layout probe measures them (scripts/probe-layout.mjs). */
function measureMarks() {
  const article = document.getElementById('doc');
  const cs = getComputedStyle(article);
  const colL = article.getBoundingClientRect().left + parseFloat(cs.paddingLeft);
  const firstText = (li) => {
    const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.nodeValue.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      return range.getClientRects()[0].left;
    }
    return null;
  };
  const lists = [...article.children].filter((el) => el.tagName === 'UL' || el.tagName === 'OL');
  const ol = lists.find((el) => el.tagName === 'OL').querySelector('li');
  const before = getComputedStyle(ol, '::before');
  const olMarker = ol.getBoundingClientRect().left + parseFloat(getComputedStyle(ol).paddingLeft) + parseFloat(before.marginInlineStart);
  const bullet = lists[0].querySelector('li');
  return {
    colL,
    gutter: parseFloat(cs.paddingLeft),
    em: parseFloat(cs.fontSize),
    olMarker,
    olMarkerWidth: parseFloat(before.width),
    olText: firstText(ol),
    bulletText: firstText(bullet),
    checkboxes: [...article.querySelectorAll('input[type="checkbox"]')].map((cb) => cb.getBoundingClientRect().left),
  };
}

test('at 320px with 28px type, list markers and checkboxes stay inside the gutter floor', async () => {
  const page = await openPage(browser, renderMarkdown(LISTS), { width: 320, extraCss: ':root { --marxy-size-body: 28px; }' });
  const m = await page.evaluate(measureMarks);
  await page.close();
  assert.equal(m.gutter, 16);
  assert.ok(m.olMarker >= 16 - 0.5, `the ordered-list marker starts at ${m.olMarker}px, left of the 16px gutter floor`);
  assert.equal(m.checkboxes.length, 2);
  for (const left of m.checkboxes) assert.ok(left >= 16 - 0.5, `a checkbox starts at ${left}px, left of the 16px gutter floor`);
  // A bullet's ink hangs at most 1.25em (measured: 1.04 to 1.19em at 16 to 28px type), so its text sits that far in.
  assert.ok(m.bulletText - 1.25 * m.em >= 16 - 0.5, `a bullet's text starts at ${m.bulletText}px: its bullet could cross the floor`);
});

test('at 1280px the markers still hang fully: item text on the column edge, the marker 2.25em left of it', async () => {
  const page = await openPage(browser, renderMarkdown(LISTS), { width: 1280 });
  const m = await page.evaluate(measureMarks);
  await page.close();
  assert.ok(Math.abs(m.olText - m.colL) <= 1, `item 1's text starts ${m.olText - m.colL}px from the column edge`);
  assert.ok(Math.abs(m.bulletText - m.colL) <= 1, `a bullet item's text starts ${m.bulletText - m.colL}px from the column edge`);
  assert.equal(m.olMarkerWidth, 2.25 * m.em);
  assert.ok(Math.abs(m.colL - m.olMarker - 2.25 * m.em) <= 0.5, `the marker hangs ${m.colL - m.olMarker}px, not 2.25em (${2.25 * m.em}px)`);
  for (const left of m.checkboxes) assert.ok(left < m.colL, `a checkbox at ${left}px does not hang left of the column (${m.colL}px)`);
});

// the number comes from the list's own counter, so <ol start> is honoured, and the marker box
// grows with its number so a long one never runs into the item's text.
function measureOl() {
  const items = [...document.querySelectorAll('#doc > ol > li')];
  return items.map((li) => {
    const before = getComputedStyle(li, '::before');
    const range = document.createRange();
    const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
    let textLeft = null;
    for (let n = walker.nextNode(); n && textLeft === null; n = walker.nextNode()) {
      if (!n.nodeValue.trim()) continue;
      range.selectNodeContents(n);
      textLeft = range.getClientRects()[0].left;
    }
    const markerLeft = li.getBoundingClientRect().left + parseFloat(before.marginInlineStart);
    return { markerLeft, markerRight: markerLeft + parseFloat(before.width), textLeft, em: parseFloat(getComputedStyle(li).fontSize) };
  });
}

test('an ordered list that starts at 7 shows 7, 8, 9', async () => {
  // A pseudo-element's counter cannot be read back, so the marker glyphs are compared as pixels with a
  // reference list written with explicit item values (7, 8, 9), and against a list that starts at 1.
  const page = await openPage(browser, renderMarkdown('7. seven\n8. eight\n9. nine\n\ntext\n\n1. same\n2. same\n3. same\n'), { width: 1280 });
  const boxes = await page.evaluate(() => {
    const ref = document.createElement('ol');
    for (const [value, text] of [[7, 'seven'], [null, 'eight'], [null, 'nine']]) {
      const li = document.createElement('li');
      if (value) li.value = value;
      li.textContent = text;
      ref.append(li);
    }
    document.getElementById('doc').append(ref);
    const lists = [...document.querySelectorAll('#doc > ol, #doc > div[data-marxy-s] > ol')];
    return lists.map((ol) => [...ol.children].map((li) => {
      const r = li.getBoundingClientRect();
      const w = parseFloat(getComputedStyle(li, '::before').width);
      return { x: r.left - w, y: r.top + window.scrollY, width: w, height: r.height };
    }));
  });
  const shots = [];
  for (const list of boxes) {
    const row = [];
    for (const b of list) row.push(await page.screenshot({ clip: b, fullPage: true }));
    shots.push(row);
  }
  await page.close();
  const [seven, one, ref] = shots;
  seven.forEach((png, i) => assert.ok(png.equals(ref[i]), `marker ${i + 1} of the list that starts at 7 does not look like ${7 + i}`));
  assert.ok(!seven[0].equals(one[0]), 'the markers of a list starting at 7 and one starting at 1 look the same');
});

for (const width of [320, 1280]) {
  test(`a 1000-item list's markers never overlap their text at ${width}px`, async () => {
    const md = Array.from({ length: 1005 }, (_, i) => `${i + 1}. item ${i + 1}`).join('\n') + '\n';
    const page = await openPage(browser, renderMarkdown(md), { width });
    const items = await page.evaluate(measureOl);
    await page.close();
    assert.ok(items[999].markerRight - items[999].markerLeft > 2.25 * items[999].em, 'the "1000." box grew past the 2.25em of a short number');
    for (const i of [99, 999, 1004]) {
      assert.ok(items[i].markerRight <= items[i].textLeft + 0.5, `marker ${i + 1} ends at ${items[i].markerRight}px, past its text at ${items[i].textLeft}px`);
    }
  });
}

// the marker box must not grow its line: a list's height stays a whole number of grid units
// (half a line box), at the default size and at 28px (where the unit is 21px), so what follows it keeps the grid.
for (const size of [20, 28]) {
  test(`an ordered list is a whole number of grid units tall at ${size}px type`, async () => {
    const md = '1. one\n2. two\n3. three\n\n10. ten\n11. eleven\n\nafter\n';
    const page = await openPage(browser, renderMarkdown(md), { width: 1280, extraCss: `:root { --marxy-size-body: ${size}px; --marxy-line-box: ${size * 1.5}px; --marxy-line-box-code: ${size * 1.5}px; }` });
    const r = await page.evaluate(() => {
      const unit = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--marxy-half')) || 0;
      const probe = document.createElement('div');
      probe.style.height = 'var(--marxy-half)';
      document.getElementById('doc').append(probe);
      const half = probe.getBoundingClientRect().height;
      probe.remove();
      return { half, heights: [...document.querySelectorAll('#doc > ol, #doc > div[data-marxy-s] > ol')].map((ol) => ol.getBoundingClientRect().height), unit };
    });
    await page.close();
    for (const h of r.heights) {
      const units = h / r.half;
      assert.ok(Math.abs(units - Math.round(units)) < 0.001, `an ordered list is ${h}px tall, ${units} grid units of ${r.half}px`);
    }
  });
}

// The same thing on the corpus page the gate judges (09-gfm-everything: `1. 2. 10.` and a `3) 4)` list), at the
// gate's cell: 960px wide, 28px type (grid unit 21px). Every block after an ordered list must stay on the grid.
test('09-gfm-everything keeps every top-level block on the grid at 960px and 28px type', async () => {
  const page = await openPage(browser, renderCorpus('09-gfm-everything.md'), { width: 960, extraCss: ':root { --marxy-size-body: 28px; --marxy-line-box: 42px; --marxy-line-box-code: 42px; }' });
  const r = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.height = 'var(--marxy-half)';
    document.getElementById('doc').append(probe);
    const half = probe.getBoundingClientRect().height;
    probe.remove();
    const base = document.getElementById('doc').getBoundingClientRect().top + window.scrollY;
    const off = [];
    for (const el of document.querySelectorAll('#doc > ol ~ p, #doc > ol ~ ul, #doc > ol ~ ol')) {
      const units = (el.getBoundingClientRect().top + window.scrollY - base) / half;
      if (Math.abs(units - Math.round(units)) > 0.01) off.push(`${el.tagName} at ${units} units`);
    }
    return { half, off };
  });
  await page.close();
  assert.equal(r.half, 21);
  assert.deepEqual(r.off, []);
});

// the sanitiser keeps `<ol start="-3">` and `<li value>`, so the list shows what the document wrote.
// The reference list is built through the DOM (li.value), so it does not rely on the sanitiser either way.
test('a sanitised <ol start="-3"> shows -3, -2, and a mid-list <li value="10"> shows 1, 10, 11', async () => {
  const html = '<ol start="-3"><li>aa</li><li>bb</li></ol>\n\n<p>text</p>\n\n<ol><li>aa</li><li value="10">bb</li><li>cc</li></ol>\n';
  const page = await openPage(browser, renderMarkdown(html), { width: 1280 });
  const boxes = await page.evaluate(() => {
    const doc = document.getElementById('doc');
    const make = (values) => {
      const ol = document.createElement('ol');
      for (const value of values) {
        const li = document.createElement('li');
        if (value !== null) li.value = value;
        li.textContent = 'aa';
        ol.append(li);
      }
      doc.append(ol);
    };
    make([-3, null]);
    make([null, 10, null]);
    const lists = [...document.querySelectorAll('#doc > ol, #doc > div[data-marxy-s] > ol')];
    return lists.map((ol) => [...ol.children].map((li) => {
      const r = li.getBoundingClientRect();
      const w = parseFloat(getComputedStyle(li, '::before').width);
      return { x: r.left - w, y: r.top + window.scrollY, width: w, height: r.height };
    }));
  });
  assert.equal(boxes.length, 4, 'the two sanitised lists and the two references are all there');
  const shots = [];
  for (const list of boxes) {
    const row = [];
    for (const b of list) row.push(await page.screenshot({ clip: b, fullPage: true }));
    shots.push(row);
  }
  await page.close();
  const [negative, valued, refNegative, refValued] = shots;
  negative.forEach((png, i) => assert.ok(png.equals(refNegative[i]), `marker ${i + 1} of <ol start="-3"> does not look like ${-3 + i}`));
  valued.forEach((png, i) => assert.ok(png.equals(refValued[i]), `marker ${i + 1} of the list with <li value="10"> does not look like ${[1, 10, 11][i]}`));
  assert.ok(!negative[0].equals(valued[0]), '-3 and 1 look the same');
});

// a raw HTML block sits in a wrapper that carries its bytes; the docs kind's callout rule still reaches a quote inside it.
test('a raw blockquote callout in a docs file is drawn as a callout, as a Markdown one is', async () => {
  const html = renderMarkdown('> **Note** native\n\n<blockquote><p><strong>Note</strong> raw</p></blockquote>\n');
  const page = await openPage(browser, html, { width: 1280 });
  const grounds = await page.evaluate(() => {
    document.documentElement.dataset.marxyKind = 'docs';
    return [...document.querySelectorAll('#doc blockquote')].map((q) => getComputedStyle(q).backgroundColor);
  });
  await page.close();
  assert.equal(grounds.length, 2);
  assert.notEqual(grounds[0], 'rgba(0, 0, 0, 0)', 'the native callout has a ground');
  assert.equal(grounds[1], grounds[0], 'the raw one has the same ground');
});

// The base sheet's rules for the article's own blocks reach through that wrapper. They must not weigh more for it: a theme
// is loaded after the base sheet and says `.marxy-article > ol`, and it has to win as it always did.
test("a theme's own rule for the article's lists and paragraphs wins over the base sheet's", async () => {
  const page = await openPage(browser, renderMarkdown('1. one\n2. two\n\nA paragraph.\n\nAnother.\n'), { width: 320 });
  const drawn = await page.evaluate(() => {
    const theme = document.createElement('style');
    theme.textContent = '.marxy-article > ol { padding-inline-start: 7px; list-style: square; } .marxy-article > p + p { text-indent: 7px; }';
    document.head.append(theme);
    const list = getComputedStyle(document.querySelector('#doc > ol'));
    return { start: list.paddingInlineStart, mark: list.listStyleType, indent: getComputedStyle(document.querySelector('#doc > p + p')).textIndent };
  });
  await page.close();
  assert.deepEqual(drawn, { start: '7px', mark: 'square', indent: '7px' });
});
