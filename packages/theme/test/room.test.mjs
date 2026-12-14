// --marxy-room is measured against the article's container, not the window, so wide code
// and tables stay inside one pane of a split. Reader Typography ch.4 (margins) sets the gutter floor.

import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { webkit } from 'playwright';
import { launchWebkit } from '../../../scripts/playwright-webkit.mjs';
import { openPage, renderMarkdown } from './page.mjs';

const css = readFileSync(new URL('../src/base.css', import.meta.url), 'utf8');

test('the room beside the column uses container units, not viewport units', () => {
  const free = css.match(/--marxy-free:\s*([^;]+);/);
  assert.ok(free, '--marxy-free is declared');
  assert.match(free[1], /100cqi/);
  assert.doesNotMatch(free[1], /100vw/);
  // Both rooms are what is free, split by the lead: nothing measures the window again.
  const room = css.match(/--marxy-room:\s*([^;]+);/);
  assert.ok(room, '--marxy-room is declared');
  assert.match(room[1], /var\(--marxy-free\)\s*-\s*var\(--marxy-lead\)/);
  assert.match(css, /--marxy-room-start:\s*var\(--marxy-lead\);/);
});

test('#marxy-main is an inline-size container', () => {
  assert.match(css, /#marxy-main\s*\{[^}]*container-type:\s*inline-size/);
});

test('the viewport gutter step is kept and a narrow container overrides it', () => {
  assert.match(css, /@media\s*\(\s*min-width:\s*30em\s*\)\s*\{[^}]*--marxy-gutter:\s*24px/);
  const media = css.indexOf('@media (min-width: 30em)');
  const container = css.search(/@container\s*\(\s*max-width:\s*30em\s*\)\s*\{[^}]*--marxy-gutter:\s*16px/);
  assert.ok(container > media, 'the @container rule comes after the media rule so it wins');
});

// Each side of the column has its own room: wide blocks run into the end side's (--marxy-room), a
// hang reaches only into the start side's (--marxy-room-start). The start side's is the lead and the
// end side's the rest, so while the column is centred (the lead half of what is free) the two are the same length.
test('the start side has its own room, equal to the end side while the column is centred', () => {
  const value = (name) => css.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim();
  assert.equal(value('--marxy-room-start'), 'var(--marxy-lead)');
  assert.equal(value('--marxy-room'), 'max(0px, var(--marxy-free) - var(--marxy-lead))');
  assert.equal(value('--marxy-lead'), 'var(--marxy-place-lead)');
  assert.equal(value('--marxy-place-free'), 'var(--marxy-free)');
  assert.match(css, /:root\[data-marxy-column="centred"\]\) :is\(\.marxy-article, \.marxy-placed\) \{ --marxy-place-lead: calc\(var\(--marxy-place-free\) \/ 2\); \}/);
  // A hang into the start margin (lists, footnotes, verse) never measures itself against the end side.
  const hangs = css.match(/padding-inline-start:[^;]*--marxy-room[^;]*;/g) ?? [];
  assert.ok(hangs.length >= 3, 'the list, footnote and verse hangs are bounded by a room');
  for (const rule of hangs) assert.match(rule, /--marxy-room-start/, rule);
});

test('the end room is read only where content runs past the column\'s end edge', () => {
  // Every declaration that reads the end room: a width that grows rightward, or a margin whose end
  // side is the only one it moves. Anything that moves content toward the start (a hang, a lift, an
  // inline-start offset) must read the start room instead.
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const uses = [...rules.matchAll(/([\w-]+)\s*:\s*([^;{}]*var\(--marxy-room[,)][^;{}]*);/g)];
  assert.ok(uses.length >= 8, `the wide blocks read the end room (${uses.length} found)`);
  for (const [decl, prop, value] of uses) {
    if (prop === 'width' || prop === 'max-width' || prop === 'margin-inline-end') continue;
    if (prop === 'margin') {
      // The end room sits in the right-hand (end) slot; the left-hand slot stays clear of it.
      const parts = [''];
      let depth = 0;
      for (const ch of value.trim()) {
        if (ch === '(') depth += 1;
        if (ch === ')') depth -= 1;
        if (/\s/.test(ch) && depth === 0) {
          if (parts.at(-1)) parts.push('');
        } else parts[parts.length - 1] += ch;
      }
      assert.equal(parts.length, 4, decl);
      assert.doesNotMatch(parts[3], /--marxy-room/, decl);
      continue;
    }
    assert.fail(`${decl.trim()} reads the end room on a property that is not an end-side width or margin`);
  }
  // The log's time column lifts into the start margin, so it is bounded by the start room.
  assert.match(css, /--marxy-log-lift:[^;]*var\(--marxy-room-start\)/);
});

const skip =
  !existsSync(webkit.executablePath()) && process.env.MARXY_BROWSER_TESTS_REQUIRED !== '1'
    ? 'Playwright WebKit is not installed here; MARXY_BROWSER_TESTS_REQUIRED=1 makes this a failure'
    : false;

let browser;
before(async () => {
  if (!skip) browser = await launchWebkit();
});
after(async () => {
  await browser?.close();
});

const longLine = 'x'.repeat(400);
const doc = renderMarkdown(
  `- one\n- two\n\n1. first\n2. second\n\nText.[^n]\n\n[^n]: A note.\n\n\`\`\`\n${longLine}\n\`\`\`\n`,
);

/** The hangs, and how far the wide block runs past the column (a paragraph's width). */
async function measure(extraCss) {
  const page = await openPage(browser, doc, { width: 1280, snap: false, extraCss });
  const got = await page.evaluate(() => {
    const article = document.getElementById('doc');
    const pad = (el) => Number.parseFloat(getComputedStyle(el).paddingInlineStart);
    return {
      ul: pad(article.querySelector(':scope > ul')),
      ol: pad(article.querySelector(':scope > ol')),
      notes: pad(article.querySelector('.marxy-footnotes')),
      preOver: article.querySelector(':scope > pre').getBoundingClientRect().width - article.querySelector(':scope > p').getBoundingClientRect().width,
      em: Number.parseFloat(getComputedStyle(article).fontSize),
    };
  });
  await page.close();
  return got;
}

test('a list, ordered and footnote hang follows the start room; a wide block follows the end room', { skip }, async () => {
  const base = await measure('');
  // A wide window: both rooms are wider than any hang, so no hang is cut and the code runs past the column.
  assert.equal(base.ul, 0);
  assert.equal(base.ol, 0);
  assert.equal(base.notes, 0);
  assert.ok(base.preOver > 0, `the wide block runs past the column (${base.preOver}px)`);

  // No room on the start side: the hangs come back inside the column; the wide block is untouched.
  const noStart = await measure('#doc { --marxy-room-start: 0px; }');
  assert.ok(Math.abs(noStart.ul - 1.25 * noStart.em) < 0.5, `list hang ${noStart.ul}px`);
  assert.ok(Math.abs(noStart.ol - 2.25 * noStart.em) < 0.5, `ordered hang ${noStart.ol}px`);
  assert.ok(Math.abs(noStart.notes - 2.25 * noStart.em) < 0.5, `footnote hang ${noStart.notes}px`);
  assert.ok(Math.abs(noStart.preOver - base.preOver) < 0.5, 'the wide block keeps its reach');

  // No room on the end side: the wide block stays in the column; the hangs are untouched.
  const noEnd = await measure('#doc { --marxy-room: 0px; }');
  assert.ok(Math.abs(noEnd.preOver) < 0.5, `the wide block stays in the column (${noEnd.preOver}px over)`);
  assert.deepEqual([noEnd.ul, noEnd.ol, noEnd.notes], [0, 0, 0]);
});
