// Where the mark of what was taken out stands when the page draws nothing after it, or has not drawn that far yet: in
// WebKit over the memory shell.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip } from './support/frame.mjs';
import { openBrowser } from './support/kit.mjs';
import { bootTwoPanes } from './support/two-pane.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
const PLAN = '/r/plan.md';

async function withPlan(before, fn) {
  const browser = await openBrowser();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.stack));
    await bootTwoPanes(page, { files: { [PLAN]: before }, open: [PLAN], guard: true, full: true });
    await page.waitForSelector('[data-marxy-head="0"]');
    await fn(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
const rewrite = (page, text) => page.evaluate(([p, t]) => window.__outside(p, t), [PLAN, text]);
const chipSays = (page, text) =>
  page.waitForFunction((t) => document.querySelector('[data-marxy-head="0"] [data-marxy-chip="changed"]:not([hidden]) > span')?.textContent === t, text);
const cursor = (page) => page.evaluate(() => document.querySelector('.marxy-cursor')?.textContent.trim() ?? null);

/** The rule of the place walked to is drawn in the space under the last `tag` that begins with `text`, on the screen. */
const ruleUnder = (page, tag, text) =>
  page.waitForFunction(([tag, text]) => {
    const mark = document.querySelector('.marxy-since-mark[data-marxy-since="removed"][data-marxy-since-at]')?.getBoundingClientRect();
    const part = [...document.querySelectorAll(`.marxy-article ${tag}`)].filter((e) => e.textContent.trim().startsWith(text)).pop()?.getBoundingClientRect();
    return mark && part && mark.top >= part.bottom && mark.bottom < part.bottom + 16 && mark.top > 0 && mark.bottom < innerHeight;
  }, [tag, text]);

const long = (n) => Array.from({ length: n }, (_, i) => `Paragraph ${i} with enough said here to scroll.`).join('\n\n');
const DEFS = '[a]: https://example.com/a\n[b]: https://example.com/b\n';
/** What stands before the text taken out, what after, and the part its rule stands under. */
const CASES = [
  ['link definitions at the foot', '# Plan\n\nKept [here][a].\n\n', DEFS, 'p', 'Kept'],
  ['a comment with text after it', '# Plan\n\nKept here.\n\n', '<!-- a note -->\n\nThe end.\n', 'p', 'Kept'],
  ['link definitions with notes listed below them', '# Plan\n\nA call[^n].\n\nKept [here][a].\n\n', `${DEFS}\n[^n]: A note.\n`, 'p', 'Kept'],
  ['a comment under a list', '# Plan\n\n- one\n- two\n\n', '<!-- a note -->\n\nThe end.\n', 'ul', 'one'],
  ['a comment under a table', '# Plan\n\n| a | b |\n| --- | --- |\n| Kept | 1 |\n\n', '<!-- a note -->\n\nThe end.\n', 'table', 'a'],
  ['a comment under a code block', '# Plan\n\n```js\nkept();\n```\n\n', '<!-- a note -->\n\nThe end.\n', 'pre', 'kept'],
  ['nothing, at the end of the file', '# Plan\n\n- one\n- Kept\n', '', 'li', 'Kept'],
  ['link definitions below a long page', `# Plan\n\n${long(80)}\n\nKept [here][a].\n\n`, DEFS, 'p', 'Kept'],
];

test('text taken out before something the page draws nothing for is marked under the last part before it', () =>
  withPlan('# Plan\n', async (page) => {
    for (const [name, head, foot, tag, text] of CASES) {
      const gap = foot === '' ? '\n' : '';
      await rewrite(page, `${head}${gap}Taken out.\n${foot === '' ? '' : `\n${foot}`}`);
      // Read as it is now, so the next rewrite takes out that paragraph and nothing else.
      await page.waitForSelector('[data-marxy-head="0"] [data-marxy-chip="changed"]:not([hidden])');
      await page.evaluate((p) => window.__marxyHandle.panes().since.seen(p), PLAN);
      await page.waitForFunction(() => document.querySelector('[data-marxy-head="0"] [data-marxy-chip="changed"]:not([hidden])') === null);
      await rewrite(page, `${head}${foot}`);
      await chipSays(page, 'Changed · 1 place');
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.keyboard.press('w');
      await ruleUnder(page, tag, text).catch(async () => {
        const seen = await page.evaluate(() => [document.querySelector('.marxy-since-layer')?.innerHTML, document.querySelector('.marxy-article').getBoundingClientRect().bottom, document.body.textContent.includes('text the page does not show')]);
        assert.fail(`${name}: ${JSON.stringify(seen)}`);
      });
      assert.ok((await cursor(page))?.startsWith(text), `${name}: the cursor is on ${await cursor(page)}`);
      assert.equal(await page.evaluate(() => document.body.textContent.includes('text the page does not show')), false, name);
      await page.keyboard.press('Escape');
    }
  }));

/** The file before and after `Taken out.` goes, and the text the rule stands between: the nearest above it and below. */
const WITHIN = [
  ['in a quote, before a comment', '> One.\n>\n> Taken out.\n>\n> <!-- c -->\n>\n> Two.\n', 'One.', 'Two.', 'One.'],
  ['in a quote, before a comment at its end', '> One.\n>\n> Taken out.\n>\n> <!-- c -->\n\nTwo.\n', 'One.', 'Two.', 'One.'],
  ['in a quote, before a paragraph of it', '> One.\n>\n> Taken out.\n>\n> Two.\n', 'One.', 'Two.', 'Two.'],
  ['in a quote in a quote', '> Zero.\n>\n> > One.\n> >\n> > Taken out.\n> >\n> > Two.\n', 'One.', 'Two.', 'Two.'],
  ['in an item, before a comment', '- Zero.\n\n  One.\n\n  Taken out.\n\n  <!-- c -->\n\n- Two.\n', 'One.', 'Two.', 'One.'],
  ['in an item, before a paragraph of it', '- One.\n\n  Taken out.\n\n  Two.\n', 'One.', 'Two.', 'Two.'],
  ['before a note written in mid-file', 'A call[^n].\n\nOne.\n\nTaken out.\n\n[^n]: The note.\n\nTwo.\n', 'One.', 'Two.', 'One.'],
  ['before the notes at the foot', 'A call[^n].\n\nOne.\n\nTaken out.\n\n[^n]: The note.\n', 'One.', 'The note.', 'One.'],
  ['a note between two notes', 'A call[^a], a call[^b].\n\n[^a]: One.\n[^c]: Taken out.\n[^b]: Two.\n', '\u21a9', 'Two.', 'Two.'],
];

test('text taken out inside a quote, an item or between notes is marked where it stood', () =>
  withPlan('# Plan\n', async (page) => {
    const chip = '[data-marxy-head="0"] [data-marxy-chip="changed"]:not([hidden])';
    for (const [name, was, above, below, on] of WITHIN) {
      // Its line goes, and the empty one after it.
      const now = was.replace(/^[^\n]*Taken out\.\n(?:[> ]*\n)?/m, '');
      await rewrite(page, `# Plan\n\n${was}`);
      await page.waitForSelector(chip);
      await page.evaluate((p) => window.__marxyHandle.panes().since.seen(p), PLAN);
      await page.waitForFunction((s) => document.querySelector(s) === null, chip);
      await rewrite(page, `# Plan\n\n${now}`);
      await chipSays(page, 'Changed · 1 place');
      await page.keyboard.press('w');
      await page.waitForSelector('.marxy-since-mark[data-marxy-since="removed"][data-marxy-since-at]');
      const between = await page.evaluate(() => {
        const mark = document.querySelector('.marxy-since-mark').getBoundingClientRect();
        const texts = document.createTreeWalker(document.querySelector('.marxy-article'), NodeFilter.SHOW_TEXT);
        const near = [null, null];
        for (let text = texts.nextNode(); text; text = texts.nextNode()) {
          const range = document.createRange();
          range.selectNodeContents(text);
          const box = range.getBoundingClientRect();
          if (text.data.trim() === '' || box.height === 0) continue;
          if ((box.top + box.bottom) / 2 < mark.top) near[0] = text.data.trim();
          else near[1] ??= text.data.trim();
        }
        return near;
      });
      assert.deepEqual(between, [above, below], name);
      assert.ok((await cursor(page))?.startsWith(on), `${name}: the cursor is on ${await cursor(page)}`);
      await page.keyboard.press('Escape');
    }
  }));

test('with nothing on the page before it, the walk says the page does not show the place', () =>
  withPlan('# Plan\n', async (page) => {
    const FRONT = '---\ntitle: Plan\nowner: ada\n---\n\n';
    for (const [before, after] of [['', '<!-- a note -->\n\nThe end.\n'], [FRONT, '<!-- a note -->\n\nThe end.\n'], [FRONT, '<!-- a note -->\n']]) {
      await rewrite(page, `${before}Taken out.\n\n${after}`);
      await page.waitForSelector('[data-marxy-head="0"] [data-marxy-chip="changed"]:not([hidden])');
      await page.evaluate((p) => window.__marxyHandle.panes().since.seen(p), PLAN);
      await page.waitForFunction(() => document.querySelector('[data-marxy-head="0"] [data-marxy-chip="changed"]:not([hidden])') === null);
      await page.waitForFunction(() => !document.body.textContent.includes('text the page does not show'));
      await rewrite(page, before + after);
      await chipSays(page, 'Changed · 1 place');
      await page.keyboard.press('w');
      await page.waitForFunction(() => document.body.textContent.includes('This change is in text the page does not show'));
      assert.equal(await page.evaluate(() => document.querySelectorAll('.marxy-since-mark').length), 0);
      await page.keyboard.press('Escape');
    }
  }));

test('on a long page still being drawn, a rule waits for the part it stands under, and is there when that is', () => {
  const plan = (first, last) => `# Plan\n\n${first}Second.\n\n${long(4000)}\n\nKept [here][a].\n\n${last}${DEFS}`;
  return withPlan('# Small\n', async (page) => {
    // The rest of a long page comes in on the idle queue: it is held here, so the page stays drawn in part.
    await page.evaluate(() => {
      window.__idle = [];
      const later = window.setTimeout.bind(window);
      const isIdle = (fn) => String(fn).includes('Promise.resolve(fn())');
      window.setTimeout = (fn, ms, ...rest) => (window.__idle && ms === 0 && isIdle(fn) ? window.__idle.push(fn) : later(fn, ms, ...rest));
      const idle = window.requestIdleCallback?.bind(window);
      if (idle) window.requestIdleCallback = (fn, opts) => (window.__idle && isIdle(fn) ? window.__idle.push(fn) : idle(fn, opts));
    });
    await rewrite(page, plan('First.\n\n', 'Taken out.\n\n'));
    await page.waitForSelector('[data-marxy-head="0"] [data-marxy-chip="changed"]:not([hidden])');
    await page.evaluate((p) => window.__marxyHandle.panes().since.seen(p), PLAN);
    await rewrite(page, plan('', ''));
    await chipSays(page, 'Changed · 2 places');
    await page.keyboard.press('w');
    await chipSays(page, 'Changed · 1 of 2 · 1 line taken out');
    // Both rules are drawn in one go: the one of a place not reached yet is not there with the first.
    await page.waitForSelector('.marxy-since-mark[data-marxy-since-at]');
    assert.deepEqual(await page.evaluate(() => [window.__idle.length > 0, document.querySelector('.marxy-article').textContent.includes('Kept here'), document.querySelectorAll('.marxy-since-mark').length]), [true, false, 1]);
    await page.evaluate(() => {
      const held = window.__idle;
      window.__idle = null;
      for (const fn of held) fn();
    });
    await page.waitForFunction(() => {
      const [, mark] = [...document.querySelectorAll('.marxy-since-mark')].map((m) => m.getBoundingClientRect());
      const part = [...document.querySelectorAll('.marxy-article p')].pop();
      const foot = part.getBoundingClientRect().bottom;
      return part.textContent.startsWith('Kept') && mark && mark.top >= foot && mark.bottom < foot + 16;
    });
    await page.keyboard.press('w');
    await chipSays(page, 'Changed · 2 of 2 · 1 line taken out');
    await ruleUnder(page, 'p', 'Kept');
  });
});
