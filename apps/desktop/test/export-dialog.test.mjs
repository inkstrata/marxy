// File › Export…: the command opens the Export panel on the file in front with a
// web page chosen, each form shows only its options, Save… writes through the system's save dialog to where you choose
// and never over an open file, and looking writes nothing. The dialog this file once tested is retired; the panel is
// not modal, so the page's own chords stay the page's. The memory shell's save dialog answers with what the test queued.
// Playwright WebKit.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { fileText, skip, withFrame } from './support/frame.mjs';
import { elapsed } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const PLAN = '/r/plan.md';
const TEXT = '# The plan\n\nFirst we *read* the file, then we write it out.\n\n## Steps\n\n- One\n- Two\n';
const FILES = { [PLAN]: TEXT, '/r/other.md': '# Other\n\nOpen beside.\n' };

const openExport = async (page) => {
  await page.evaluate(async () => {
    const command = window.__marxyHandle.commands().find((c) => c.id === 'document.export');
    // Export's command reads nothing from its context.
    await command.run({});
  });
  await page.waitForSelector('.marxy-drawer .marxy-l-body[data-marxy-left="export"] [data-marxy-left-row="a:html"]');
};
const choose = (page, id) => page.click(`.marxy-drawer [data-marxy-left-row="a:${id}"] .marxy-l-nm`);
const chosen = (page) => page.evaluate(() => document.querySelector('.marxy-drawer [data-marxy-left-row^="a:"] .marxy-l-rd.marxy-l-on')?.closest('[data-marxy-left-row]').dataset.marxyLeftRow.slice(2));
const primary = (page) => page.textContent('.marxy-drawer .marxy-l-btns .marxy-l-pri');
const look = (page) => page.isVisible('.marxy-drawer [data-marxy-left-row="s:look"]');
const notices = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent));
const writes = (page) => page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'writeFileAtomic').map((c) => c.args[0]));

test('Export is a panel beside the page: it follows the file in front, and the page keeps its chords', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.open('/r/other.md'));
    await page.evaluate(() => window.__marxyHandle.open('/r/plan.md'));
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.path() === '/r/plan.md');
    await openExport(page);
    assert.equal(await page.textContent('.marxy-drawer .marxy-l-subject'), 'plan.md');
    await page.evaluate(() => window.__marxyHandle.open('/r/other.md'));
    await page.waitForFunction(() => document.querySelector('.marxy-drawer .marxy-l-subject')?.textContent === 'other.md');
    assert.equal(await page.isVisible('.marxy-export[role="dialog"]'), false, 'no dialog over the page');
  });
});

test('Export opens on the file in front with a web page chosen, and each form shows only its options', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await openExport(page);
    const forms = await page.$$eval('.marxy-drawer [data-marxy-left-row^="a:"] .marxy-l-nm', (els) => els.map((e) => e.textContent));
    assert.deepEqual(forms, ['A web page', 'A PDF', 'Markdown, as written', 'Plain text']);
    assert.equal(await chosen(page), 'html');
    assert.equal(await primary(page), 'Save the page…');
    assert.equal(await look(page), true, 'a page has its look');

    await choose(page, 'raw');
    assert.equal(await primary(page), 'Save plan.md…');
    assert.equal(await look(page), false, 'the bytes have no look');

    await choose(page, 'pdf');
    assert.equal(await primary(page), 'Print to a PDF…');
    assert.equal(await page.isVisible('.marxy-drawer [data-marxy-left-row="s:paper"]'), true, 'a PDF has its paper');
    assert.match(await page.textContent('.marxy-drawer .marxy-l-hint'), /system’s print/);

    await choose(page, 'text');
    await page.evaluate(() => window.__marxyHandle.shell.queueSaveDialog('/out/plan.txt'));
    await page.click('.marxy-drawer .marxy-l-btns .marxy-l-pri');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'writeFileAtomic' && c.args[0] === '/out/plan.txt'));
    const plain = await fileText(page, '/out/plan.txt');
    assert.match(plain, /^The plan\n/);
    assert.match(plain, /First we read the file/);
    assert.doesNotMatch(plain, /[#*]/);
    assert.deepEqual((await writes(page)).filter((p) => !p.startsWith('/data/') && p !== '/out/plan.txt'), [], 'choosing writes nothing');
  });
});

test('Save… writes where the save dialog says, as HTML or as the file\'s own bytes, and never over an open file', async () => {
  await withFrame({ files: FILES, open: [PLAN, '/r/other.md'] }, async (page) => {
    await page.click('[data-marxy-head="0"] .marxy-rs-read');
    await openExport(page);
    // Cancelled in the save dialog: nothing is written.
    await page.evaluate(() => window.__marxyHandle.shell.queueSaveDialog(null));
    await page.click('.marxy-drawer .marxy-l-btns .marxy-l-pri');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'saveDialog'));
    assert.deepEqual(await page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'saveDialog').at(-1).args[0]), { defaultPath: '/r/plan.html' });
    // Onto a file open in either pane: refused, and said.
    for (const open of [PLAN, '/r/other.md']) {
      await page.evaluate((p) => window.__marxyHandle.shell.queueSaveDialog(p), open);
      await page.click('.marxy-drawer .marxy-l-btns .marxy-l-pri');
      const name = open.slice(open.lastIndexOf('/') + 1);
      await page.waitForFunction((n) => [...document.querySelectorAll('.marxy-notice-text')].some((t) => t.textContent.startsWith(`${n} is open here`)), name);
    }
    assert.equal(await fileText(page, PLAN), TEXT);
    assert.deepEqual((await writes(page)).filter((p) => p.startsWith('/r/')), []);

    await page.evaluate(() => window.__marxyHandle.shell.queueSaveDialog('/out/plan.html'));
    await page.click('.marxy-drawer .marxy-l-btns .marxy-l-pri');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'writeFileAtomic' && c.args[0] === '/out/plan.html'));
    const html = await fileText(page, '/out/plan.html');
    assert.match(html, /^<!doctype html>/);
    assert.match(html, /The plan/);
    assert.ok((await notices(page)).some((t) => t.startsWith('Exported plan.html to /out')));

    await choose(page, 'raw');
    await page.evaluate(() => window.__marxyHandle.shell.queueSaveDialog('/out/plan copy.md'));
    await page.click('.marxy-drawer .marxy-l-btns .marxy-l-pri');
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'writeFileAtomic' && c.args[0] === '/out/plan copy.md'));
    assert.equal(await fileText(page, '/out/plan copy.md'), TEXT);
  });
});

test('Save… pressed twice while the save dialog is up opens one dialog, and the button says it is working', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await openExport(page);
    await page.evaluate(() => {
      const sh = window.__marxyHandle.shell;
      const was = sh.saveDialog.bind(sh);
      sh.saveDialog = async (o) => {
        await new Promise((r) => setTimeout(r, 400));
        return was(o);
      };
    });
    await page.evaluate(() => window.__marxyHandle.shell.queueSaveDialog(null));
    const btn = '.marxy-drawer .marxy-l-btns .marxy-l-pri';
    await page.evaluate((sel) => {
      const b = document.querySelector(sel);
      b.click();
      b.click();
    }, btn);
    await page.waitForFunction((sel) => document.querySelector(sel)?.textContent === 'Saving…' && document.querySelector(sel).disabled, btn);
    await page.waitForFunction((sel) => document.querySelector(sel)?.textContent !== 'Saving…', btn);
    assert.equal(await page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'saveDialog').length), 1);
  });
});

test('Saving a long file as a web page stays quick, and the page answers a key right after', async () => {
  const long = Array.from({ length: 600 }, (_, i) => `## Section ${i}\n\nParagraph ${i} with some *words* and a [link](x.md) to read.\n`).join('\n');
  await withFrame({ files: { '/r/long.md': long }, open: ['/r/long.md'] }, async (page) => {
    await openExport(page);
    await page.evaluate(() => window.__marxyHandle.shell.queueSaveDialog('/out/long.html'));
    const t = await page.evaluate(async () => {
      const wrote = () => window.__marxyHandle.shell.calls.some((c) => c.method === 'writeFileAtomic' && c.args[0] === '/out/long.html');
      const start = performance.now();
      document.querySelector('.marxy-drawer .marxy-l-btns .marxy-l-pri').click();
      while (!wrote()) await new Promise((r) => setTimeout(r, 20));
      await new Promise((r) => { document.addEventListener('keydown', r, { once: true }); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'j' })); });
      return performance.now() - start;
    });
    assert.ok(t < 2000, `the save and a key press took ${Math.round(t)} ms`);
    assert.match(await fileText(page, '/out/long.html'), /Section 599/);
  });
});

test('Print to a PDF keeps its print rules until the system says the print is over', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await openExport(page);
    await choose(page, 'pdf');
    // The sheet may draw after print() returns, so the page must still wear its rules then.
    await page.evaluate(() => {
      window.__printCalls = 0;
      window.__sheets = document.adoptedStyleSheets.length;
      window.print = () => {
        window.__printCalls++;
      };
    });
    await page.click('.marxy-drawer .marxy-l-btns .marxy-l-pri');
    await page.waitForFunction(() => window.__printCalls === 1);
    const worn = (p) => p.evaluate(() => ({ attr: 'marxyPrint' in document.documentElement.dataset, sheets: document.adoptedStyleSheets.length - window.__sheets, pane: !!document.querySelector('[data-marxy-print-pane]') }));
    assert.deepEqual(await worn(page), { attr: true, sheets: 1, pane: true });
    await elapsed(page, 2000);
    assert.deepEqual(await worn(page), { attr: true, sheets: 1, pane: true }, 'still worn 2 s after print() returned');
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    assert.deepEqual(await worn(page), { attr: false, sheets: 0, pane: false });
  });
});

// ---- what the paper shows: the print's rules on, read in print media ---------------------------------------------------

const PRINTED = '/r/printed.md';
const CODE = [
  '# Printed', '', 'Prose with `a code span`, a [link](other.md) and **strong** words.', '', '> A quote with `code` in it.', '',
  '```ts', '// a comment', '@sealed', 'export class Gauge { private n: number = 42; at() { return `tide ${this.n}\\n`; } }', '```', '',
  '```rust', '#[derive(Debug)]', 'pub fn main() -> Result<(), String> { let mut x: u32 = 0xff; println!("{x}"); Ok(()) }', '```', '',
  '```python', '# a comment', '@cached', 'def tide(self, n: int = 3) -> str: return f"high {n}" if n else None', '```', '',
  '```diff', '--- a/tide.txt', '+++ b/tide.txt', '@@ -1,2 +1,2 @@', ' the same line', '-the old high water at noon', '+the new high water at dusk', '```', '',
  '| Name | Level |', '| --- | ---: |', '| `bar` | 3.2 |', '',
].join('\n');
const NIGHT = (look) => `on = true\nlook = "${look}"\nmode = "night"\nlean = false\n`;

/** Print to a PDF pressed with `look` set, the system's print standing still, and the page read in print media. */
async function onPaper(page, look) {
  await openExport(page);
  await choose(page, 'pdf');
  await page.click(`.marxy-drawer [data-marxy-left-row="s:look"] button:text-is("${look}")`);
  await page.waitForSelector(`.marxy-drawer [data-marxy-left-row="s:look"] button[aria-pressed="true"]:text-is("${look}")`);
  await page.evaluate(() => {
    window.print = () => {
      window.__printed = true;
    };
  });
  await page.click('.marxy-drawer .marxy-l-btns .marxy-l-pri');
  await page.waitForFunction(() => window.__printed === true);
  await page.emulateMedia({ media: 'print' });
}

/** Every run of text the pane prints: its words, its colour on the ground it lies on, and their contrast. */
const inks = (page) =>
  page.evaluate(() => {
    const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    // Laid over what is there already, as the page is painted: a canvas knows every form a computed colour takes.
    const over = (colours) => {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 1, 1);
      for (const c of colours) {
        ctx.fillStyle = c;
        ctx.fillRect(0, 0, 1, 1);
      }
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const light = (rgb) => {
      const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const out = [];
    const walk = document.createTreeWalker(document.querySelector('[data-marxy-print-pane]'), NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement;
      if (!walk.currentNode.data.trim() || !el.checkVisibility({ visibilityProperty: true }) || el.closest('svg')) continue;
      const grounds = [];
      for (let e = el; e; e = e.parentElement) grounds.unshift(getComputedStyle(e).backgroundColor);
      const ground = over(grounds);
      const [a, b] = [light(ground), light(over([...grounds, getComputedStyle(el).color]))].sort((x, y) => y - x);
      out.push({ text: walk.currentNode.data.trim().slice(0, 30), colour: getComputedStyle(el).color, ground, contrast: (a + 0.05) / (b + 0.05), code: !!el.closest('pre, code') });
    }
    return out;
  });
const pale = (runs) => runs.filter((r) => r.contrast < 4.5).map((r) => `${r.text}: ${r.colour} on ${r.ground}, ${r.contrast.toFixed(2)}`);

for (const [name, dark] of [['the theme', {}], ['a look', { '/look.toml': NIGHT('black') }]]) {
  test(`printed plain from the dark page of ${name}, code is as readable as the text: 4.5 to 1 or more, on white`, async () => {
    await withFrame({ files: { ...FILES, ...dark, [PRINTED]: CODE }, open: [PRINTED] }, async (page) => {
      await page.waitForFunction(() => ['typescript', 'rust', 'python'].every((l) => document.querySelector(`[data-marxy-lang="${l}"] [class*="marxy-tok-"]`)) && document.querySelector('.marxy-diff-del-word'));
      if (dark['/look.toml']) await page.waitForSelector('[data-marxy-pane="0"][data-marxy-look="black"]');
      const lit = await page.evaluate(() => getComputedStyle(document.querySelector('.marxy-article p code')).color);
      await onPaper(page, 'Plain');
      const runs = await inks(page);
      const code = runs.filter((r) => r.code);
      assert.ok(code.length > 60 && runs.length > code.length, `the code was read (${code.length} of ${runs.length})`);
      assert.deepEqual(pale(runs), []);
      assert.ok(new Set(code.map((r) => r.colour)).size > 6, 'code keeps its colours');
      assert.deepEqual(runs.find((r) => r.text === 'Printed').ground, [255, 255, 255], 'the page is white');
      // The sheet's edge, past the page's own box, is painted in the scheme.
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'light');
      await page.emulateMedia({ media: 'screen' });
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.marxy-article p code')).color), lit, 'the window keeps its look');
    });
  });
}

for (const [name, dark] of [['the theme', {}], ['a look', { '/look.toml': NIGHT('black') }]]) {
  test(`printed plain with More contrast from the dark page of ${name}, quiet text and lines keep the stronger colours`, async () => {
    await withFrame({ files: { ...FILES, ...dark, [PRINTED]: CODE }, open: [PRINTED] }, async (page) => {
      if (dark['/look.toml']) await page.waitForSelector('[data-marxy-pane="0"][data-marxy-look="black"]');
      await page.emulateMedia({ contrast: 'more' });
      await page.waitForSelector(':root[data-marxy-contrast="more"]', { state: 'attached' });
      await onPaper(page, 'Plain');
      const roles = await page.evaluate(() => {
        const at = getComputedStyle(document.querySelector('.marxy-article'));
        const is = (n) => at.getPropertyValue(`--marxy-color-${n}`).trim();
        return { quiet: ['text-secondary', 'text-faint'].map(is), text: is('text'), lines: ['rule', 'rule-strong', 'quote-rule', 'divider'].map(is), edge: is('edge') };
      });
      assert.deepEqual(roles, { quiet: ['#1d2023', '#1d2023'], text: '#1d2023', lines: ['#74797e', '#74797e', '#74797e', '#74797e'], edge: '#74797e' });
      assert.deepEqual(pale(await inks(page)), []);
    });
  });
}

/** As an engine that paints a ground under the whole sheet (`paintsWholeSheet`, export/page.ts), or as one that cannot. */
const wholeSheets = (page, yes) =>
  page.evaluate((on) => {
    delete window.CSSMarginRule;
    if (on) window.CSSMarginRule = class CSSMarginRule {};
  }, yes);
/** What the sheet is given: the print's mark, `@page`'s ground, the window's and the pane's, and whether fills are printed regardless. */
const sheet = (page) =>
  page.evaluate(() => {
    const css = (s) => getComputedStyle(document.querySelector(s));
    const rule = [...document.adoptedStyleSheets.at(-1).cssRules].find((r) => r instanceof CSSPageRule);
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.backgroundColor = rule.style.getPropertyValue('background-color') || 'transparent';
    const pageGround = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const exact = (s) => css(s).getPropertyValue('print-color-adjust') || css(s).getPropertyValue('-webkit-print-color-adjust');
    return { print: document.documentElement.dataset.marxyPrint, margin: rule.style.getPropertyValue('margin'), page: pageGround, root: css(':root').backgroundColor, body: css('body').backgroundColor, exact: [':root', '.marxy-pane', '.marxy-article pre'].map(exact) };
  });
const worn = (page) => page.evaluate(() => ['.marxy-article h1', '.marxy-article p code', '[data-marxy-lang="rust"] [class*="marxy-tok-"]', '.marxy-pane'].map((s) => [getComputedStyle(document.querySelector(s)).color, getComputedStyle(document.querySelector(s)).backgroundColor]));
const FALLBACK = /a dark look prints as Plain/;
const hints = (page) => page.$$eval('.marxy-drawer .marxy-l-hint', (els) => els.map((e) => e.textContent).join('\n'));

for (const [name, dark, ground] of [['the theme', {}, null], ['a look', { '/look.toml': NIGHT('black') }, 'rgb(0, 0, 0)']]) {
  test(`printed in the look worn, the dark page of ${name} has its ground under the whole sheet, whatever is said of background graphics`, async () => {
    await withFrame({ files: { ...FILES, ...dark, [PRINTED]: CODE }, open: [PRINTED] }, async (page) => {
      if (ground) await page.waitForSelector('[data-marxy-pane="0"][data-marxy-look="black"]');
      await page.waitForSelector('[data-marxy-lang="rust"] [class*="marxy-tok-"]');
      await page.waitForSelector('.marxy-diff-del-word');
      await wholeSheets(page, true);
      const screen = await worn(page);
      const own = ground ?? (await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor));
      await onPaper(page, 'The look worn');
      assert.deepEqual(await worn(page), screen, 'the page keeps its colours');
      assert.deepEqual(await sheet(page), { print: 'look', margin: '18mm', page: own, root: own, body: own, exact: ['exact', 'exact', 'exact'] });
      const runs = await inks(page);
      assert.ok(runs.length > 60, `the page was read (${runs.length})`);
      assert.deepEqual(pale(runs), []);
      assert.doesNotMatch(await hints(page), FALLBACK);
    });
  });

  test(`where the engine leaves the margins bare, the dark page of ${name} prints as Plain, and the panel says so`, async () => {
    await withFrame({ files: { ...FILES, ...dark, [PRINTED]: CODE }, open: [PRINTED] }, async (page) => {
      if (ground) await page.waitForSelector('[data-marxy-pane="0"][data-marxy-look="black"]');
      await page.waitForSelector('[data-marxy-lang="rust"] [class*="marxy-tok-"]');
      await wholeSheets(page, false);
      await onPaper(page, 'The look worn');
      assert.match(await hints(page), FALLBACK);
      assert.equal((await sheet(page)).print, 'paper');
      const runs = await inks(page);
      assert.deepEqual(runs.find((r) => r.text === 'Printed').ground, [255, 255, 255], 'the page is white');
      assert.deepEqual(pale(runs), []);
    });
  });
}

test('printed in the look worn, a light page keeps its colours and its white margins, whatever the engine', async () => {
  await withFrame({ files: { ...FILES, '/look.toml': NIGHT('paper').replace('night', 'day'), [PRINTED]: CODE }, open: [PRINTED] }, async (page) => {
    await page.waitForSelector('[data-marxy-pane="0"][data-marxy-look="paper"]');
    await page.waitForSelector('[data-marxy-lang="rust"] [class*="marxy-tok-"]');
    const screen = await worn(page);
    for (const whole of [true, false]) {
      await wholeSheets(page, whole);
      await onPaper(page, 'The look worn');
      assert.deepEqual(await worn(page), screen);
      const s = await sheet(page);
      assert.deepEqual([s.print, s.margin, s.page, s.body, s.exact], ['look', '18mm', 'rgba(0, 0, 0, 0)', 'rgb(255, 255, 255)', ['economy', 'economy', 'economy']]);
      await page.emulateMedia({ media: 'screen' });
      await page.evaluate(() => {
        window.dispatchEvent(new Event('afterprint'));
        window.__printed = false;
      });
    }
  });
});

test("the note that the page is with the system's print is not printed on it", async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await onPaper(page, 'Plain');
    const seen = () => page.evaluate(() => [...document.querySelectorAll('.marxy-pane .marxy-notice')].map((n) => [/system’s print/.test(n.textContent), n.checkVisibility()]));
    assert.deepEqual(await seen(), [[true, false]]);
    await page.emulateMedia({ media: 'screen' });
    assert.deepEqual(await seen(), [[true, true]], 'and the reader sees it in the window');
  });
});
