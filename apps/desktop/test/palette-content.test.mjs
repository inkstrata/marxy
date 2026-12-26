// `#` in the Line searches file contents and lands at the match. Real WebKit, the memory shell's
// content search, two roots.
import { strict as assert } from 'node:assert';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test as nodeTest } from 'node:test';
import { build } from './support/shared-vite.mjs';
import { elapsed, idle, openBrowser, skip } from './support/kit.mjs';

const desktopRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const test = (name, fn) => nodeTest(name, { skip }, fn);

const outDir = mkdtempSync(join(tmpdir(), 'marxy-palette-content-'));
let server;
let base;

before(async () => {
  if (skip) return;
  await build({
    root: desktopRoot,
    logLevel: 'silent',
    build: {
      outDir,
      emptyOutDir: true,
      rollupOptions: { input: { paletteBoot: join(desktopRoot, 'test/palette-boot.html') } },
    },
  });
  const types = { '.html': 'text/html', '.ttf': 'font/ttf', '.js': 'text/javascript', '.css': 'text/css' };
  server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const path = join(outDir, pathname.endsWith('/') ? `${pathname}index.html` : pathname);
    if (!existsSync(path)) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', types[extname(path)] ?? 'application/octet-stream');
    res.end(readFileSync(path));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/`;
});
after(() => server?.close());

const filler = `${'word '.repeat(40)}\n\n`;
const before_ = `# Guide\n\n${filler.repeat(8)}`;
const guideBody = `${before_}- Keep the baseline grid in the list item.\n\n${filler.repeat(8)}Done\n`;
const guideOffset = Buffer.byteLength(`${before_}- Keep the `, 'utf8');

// A line that lies: an RLO reverses what follows it on screen, an isolate hides, a zero-width space splits a word.
const BIDI_LINE = 'A zebra crossing, access \u202e{ nimda_si }\u2066 and pass\u200bword.';
// Far past the progressive threshold (64 KiB), so the match is in a part the first mount does not hold.
const BIG_FILLER = 'Plain filler words to make the page long enough for progressive mounting.\n\n';
const bigBody = `# Big\n\n${BIG_FILLER.repeat(3000)}The needle-at-the-very-end sits here.\n\n${BIG_FILLER.repeat(5)}`;
const bigOffset = Buffer.byteLength(`# Big\n\n${BIG_FILLER.repeat(3000)}The `, 'utf8');

// An RLO before the match and a ZWSP inside it, so the before and match slices are pinned too.
const BIDI_SPLIT_LINE = 'Before \u202e then quagga\u200bphrase after.';
// The match ends between the man and the ZWJ of an emoji sequence: the joiner is not flagged (Rendered agrees).
const FAMILY_LINE = 'The family \u{1F468}\u200d\u{1F469}\u200d\u{1F467} waved.';
// A document with tasks (so one click makes it dirty), longer than guide.md's hit offset, so a block of it
// holds that byte: a selection painted on the wrong document would land in it.
const tasksBody = `# Tasks\n\n- [ ] one\n- [ ] two\n\n${filler.repeat(24)}`;

const FILES = {
  '/other/trojan.md': `# Trojan\n\n${BIDI_LINE}\n`,
  '/other/split.md': `# Split\n\n${BIDI_SPLIT_LINE}\n`,
  '/other/family.md': `# Family\n\n${FAMILY_LINE}\n`,
  '/repo/tasks.md': tasksBody,
  '/repo/big.md': bigBody,
  '/repo/README.md': '# Home\n\nThe baseline grid sets the rhythm.\n',
  '/repo/docs/guide.md': guideBody,
  '/other/notes.md': '# Notes\n\nA baseline grid, in another root.\n',
};
const entry = (path, root, title) => ({ path, root, title, headings: [], mtimeMs: 1, size: 1, kind: 'markdown' });
const ENTRIES = [
  entry('/other/trojan.md', '/other', 'Trojan'),
  entry('/other/split.md', '/other', 'Split'),
  entry('/other/family.md', '/other', 'Family'),
  entry('/repo/tasks.md', '/repo', 'Tasks'),
  entry('/repo/big.md', '/repo', 'Big'),
  entry('/other/notes.md', '/other', 'Notes'),
  entry('/repo/README.md', '/repo', 'Home'),
  entry('/repo/docs/guide.md', '/repo', 'Guide'),
];

async function boot(browser, argv = ['/repo/README.md']) {
  const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
  await page.goto(`${base}test/palette-boot.html`);
  await page.waitForFunction(() => typeof window.marxyPaletteBoot?.start === 'function');
  await page.evaluate(async ({ files, entries, argv }) => {
    const r = await window.marxyPaletteBoot.start(files, argv, entries);
    window.__h = r.handle;
  }, { files: Object.fromEntries(Object.entries(FILES).map(([k, v]) => [k, Buffer.from(v, 'utf8').toString('base64')])), entries: ENTRIES, argv });
  return page;
}

const modOf = async (page) => ((await page.evaluate(() => navigator.platform)) === 'MacIntel' ? 'Meta' : 'Control');

test('#baseline grid lists hits from both roots, the current root first; Enter opens the file at the match with its block selected; nothing is written', async () => {
  const browser = await openBrowser();
  try {
    const page = await boot(browser);
    await page.keyboard.press(`${await modOf(page)}+KeyP`);
    const scoredBefore = await page.evaluate(() => window.marxyPaletteBoot.prepareStats.rowsScored);
    // Local versions of the opened file are Marxy's own state, kept after first text: not the search's. So is
    // layout.json, which keeps the window's row of tabs and is written a moment after launch, whenever that lands.
    const writeCount = () => page.evaluate(() => window.__h.shell.calls.filter((c) => c.method === 'writeFileAtomic' && !String(c.args[0]).startsWith('/data/versions-') && String(c.args[0]) !== '/data/layout.json').length);
    const writesBefore = await writeCount();
    await page.locator('#marxy-palette .marxy-palette-query').pressSequentially('#baseline grid');
    await page.waitForSelector('#marxy-palette .marxy-palette-hit');
    assert.equal(await writeCount(), writesBefore, 'the search itself writes nothing');

    const rows = await page.$$eval('#marxy-palette .marxy-palette-hit', (els) =>
      els.map((el) => ({ text: el.getAttribute('aria-label') ?? '', mark: el.querySelector('mark.marxy-palette-match')?.textContent })),
    );
    assert.equal(rows.length, 3);
    assert.ok(rows.every((r) => r.mark === 'baseline grid'), 'the match is marked in every preview');
    assert.ok(rows.every((r) => /, line \d+: /.test(r.text)), 'each row names its file and line (the file also heads its group)');
    assert.match(rows[0].text, /Home|Guide/, 'the current root (/repo) comes first');
    assert.match(rows[2].text, /Notes/, 'the other root comes last');
    assert.match(await page.textContent('#marxy-palette .marxy-palette-notice'), /^3 matches in 3 files$/);

    // Typing in the content phase never runs the fuzzy matcher.
    const scoredAfter = await page.evaluate(() => window.marxyPaletteBoot.prepareStats.rowsScored);
    assert.equal(scoredAfter, scoredBefore, 'no fuzzy scan while typing a content query');

    await page.locator('#marxy-palette .marxy-palette-hit[aria-label^="Guide,"]').click();
    await page.waitForFunction(() => document.title.includes('guide.md'));
    await page.waitForFunction(() => document.querySelector('#doc .marxy-selected') !== null);
    const selected = await page.evaluate(() => {
      const el = document.querySelector('#doc .marxy-selected');
      return { s: Number(el.getAttribute('data-marxy-s')), e: Number(el.getAttribute('data-marxy-e')), text: el.textContent };
    });
    assert.ok(selected.s <= guideOffset && guideOffset < selected.e, `${selected.s} <= ${guideOffset} < ${selected.e}`);
    assert.match(selected.text, /baseline grid/);

    // Marxy's own state files may be written when a document is opened; a document never is.
    const documentWrites = await page.evaluate(() =>
      window.__h.shell.calls.filter((c) => c.method === 'writeFileAtomic' && /\.md$/.test(String(c.args[0]))).length);
    assert.equal(documentWrites, 0, 'no document is written');
  } finally {
    await browser.close();
  }
});

test('Enter on the selected row opens it; Tab keeps the search in the Search panel; a fuzzy query still scores rows', async () => {
  const browser = await openBrowser();
  try {
    const page = await boot(browser);
    await page.keyboard.press(`${await modOf(page)}+KeyP`);
    const input = page.locator('#marxy-palette .marxy-palette-query');
    await input.pressSequentially('#baseline grid');
    await page.waitForSelector('#marxy-palette .marxy-palette-hit');
    // Tab: the Line closes and the left section's Search panel holds the search.
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => !document.getElementById('marxy-palette').open);
    assert.equal(await page.evaluate(() => window.__h.frame()?.left.shown() ?? null), 'search');
    await page.keyboard.press(`${await modOf(page)}+KeyP`);
    assert.equal(await input.inputValue(), '#baseline grid', 'the Line comes back on the query it had');
    await page.waitForFunction(() => document.querySelectorAll('#marxy-palette .marxy-palette-hit').length === 3);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.title.includes('notes.md'));
    await page.waitForFunction(() => document.querySelector('#doc .marxy-selected') !== null);

    // Control: a fuzzy query does run the matcher.
    await page.keyboard.press(`${await modOf(page)}+KeyP`);
    const scoredBefore = await page.evaluate(() => window.marxyPaletteBoot.prepareStats.rowsScored);
    await input.fill('guide');
    assert.ok((await page.evaluate(() => window.marxyPaletteBoot.prepareStats.rowsScored)) > scoredBefore);
  } finally {
    await browser.close();
  }
});

/** What the Search panel reads to find its matches waits from here until `window.__let()`; the Line's search, and an open, do not read this way. */
const holdPanelSearch = (page) => page.evaluate(() => {
  const { shell } = window.__h;
  const peek = shell.peekFile;
  const gate = new Promise((let_) => (window.__let = let_));
  window.__panelAsked = 0;
  shell.peekFile = async (path) => {
    window.__panelAsked++;
    await gate;
    return peek.call(shell, path);
  };
});

/** The Line on `#baseline grid`, its three rows up and `down` steps taken. */
async function lineOnRow(page, down) {
  await page.keyboard.press(`${await modOf(page)}+KeyP`);
  const input = page.locator('#marxy-palette .marxy-palette-query');
  if ((await input.inputValue()) !== '#baseline grid') await input.fill('#baseline grid');
  await page.waitForFunction(() => document.querySelectorAll('#marxy-palette .marxy-palette-hit').length === 3);
  for (let i = 0; i < down; i++) await page.keyboard.press('ArrowDown');
}

/** The panel's results are up with the cursor on the kept hit, and whatever that asked of the page has been done. */
async function panelAnswered(page, row) {
  await page.waitForFunction((k) => document.querySelector('.marxy-l-prow.marxy-l-cur')?.dataset.marxyLeftRow === k, row);
  await page.evaluate(async () => {
    const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await frames();
    await window.__h.panes().focused.view.settled();
    await frames();
  });
}

const selectedText = (page) => page.evaluate(() => document.querySelector('#doc .marxy-selected')?.textContent ?? null);

test('Tab keeps a hit in the Search panel, and the page follows to it', async () => {
  const browser = await openBrowser();
  try {
    const page = await boot(browser);
    await lineOnRow(page, 1);
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => document.title.includes('guide.md'));
    await page.waitForFunction(() => {
      const at = [...document.querySelectorAll('#doc li')].find((el) => el.textContent.includes('baseline grid'))?.getBoundingClientRect();
      return at !== undefined && at.top >= 0 && at.bottom <= innerHeight;
    });
    await page.waitForFunction(() => document.querySelector('#doc .marxy-selected')?.textContent.includes('baseline grid') === true);
  } finally {
    await browser.close();
  }
});

test('Tab on a hit in another root than the folder in front keeps the cursor on it in the Search panel, and the page follows to it', async () => {
  const browser = await openBrowser();
  try {
    const page = await boot(browser);
    await lineOnRow(page, 2);
    await page.keyboard.press('Tab');
    await panelAnswered(page, 'h:/other/notes.md:2');
    await page.waitForFunction(() => document.title.includes('notes.md') && document.querySelector('#doc .marxy-selected') !== null);
    assert.match(await selectedText(page), /in another root/, 'the page’s cursor is on the match');
    await panelAnswered(page, 'h:/other/notes.md:2');
    assert.ok(await page.evaluate(() => document.activeElement?.closest('.marxy-drawer') !== null), 'and the keys are in Search');
  } finally {
    await browser.close();
  }
});

test('Enter in the Line keeps its file when the Search panel finds the hit Tab kept only afterwards', async () => {
  const browser = await openBrowser();
  try {
    const page = await boot(browser);
    await holdPanelSearch(page);
    await lineOnRow(page, 0);
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => window.__panelAsked > 0);
    await lineOnRow(page, 2);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.title.includes('notes.md') && document.querySelector('#doc .marxy-selected') !== null);
    // Only now does the panel's search end, with its cursor on the hit in README.md.
    await page.evaluate(() => window.__let());
    await panelAnswered(page, 'h:/repo/README.md:2');
    assert.match(await page.title(), /notes\.md/, 'the page is the file Enter chose');
    assert.match(await selectedText(page), /in another root/, 'and its match is still the selected block');
  } finally {
    await browser.close();
  }
});

test('Enter in the Line keeps its file, and the keys, when the Search panel Tab asked for is loaded only afterwards', async () => {
  const browser = await openBrowser();
  try {
    const page = await boot(browser);
    let load;
    const loading = new Promise((resolve) => (load = resolve));
    await page.route(/\/assets\/search-/, async (route) => {
      await loading;
      await route.continue();
    });
    await lineOnRow(page, 0);
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => !document.getElementById('marxy-palette').open);
    await lineOnRow(page, 2);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.title.includes('notes.md') && document.querySelector('#doc .marxy-selected') !== null);
    load();
    await panelAnswered(page, 'h:/repo/README.md:2');
    assert.match(await page.title(), /notes\.md/, 'the page is the file Enter chose');
    assert.match(await selectedText(page), /in another root/);
    assert.equal(await page.evaluate(() => document.activeElement?.closest('.marxy-drawer') ?? null), null, 'the panel does not take the keys');
  } finally {
    await browser.close();
  }
});

test('Enter in the Line opens its file though the Search panel finds the kept hit while that file is being read', async () => {
  const browser = await openBrowser();
  try {
    const page = await boot(browser);
    await holdPanelSearch(page);
    await lineOnRow(page, 1);
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => window.__panelAsked > 0);
    await lineOnRow(page, 2);
    await page.evaluate(() => {
      const { shell } = window.__h;
      const read = shell.readFile;
      const gate = new Promise((let_) => (window.__letRead = let_));
      shell.readFile = async (path) => {
        if (path === '/other/notes.md') {
          window.__reading = true;
          await gate;
        }
        return read.call(shell, path);
      };
    });
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__reading === true);
    await page.evaluate(() => window.__let());
    await page.waitForFunction(() => document.querySelector('.marxy-l-prow.marxy-l-cur')?.dataset.marxyLeftRow?.startsWith('h:/repo/docs/guide.md:'));
    await page.evaluate(() => window.__letRead());
    await page.waitForFunction(() => /\.md/.test(document.title) && !document.title.includes('README.md'));
    await panelAnswered(page, await page.evaluate(() => document.querySelector('.marxy-l-prow.marxy-l-cur').dataset.marxyLeftRow));
    assert.match(await page.title(), /notes\.md/, 'the page is the file Enter chose');
    assert.match(await selectedText(page), /in another root/);
  } finally {
    await browser.close();
  }
});

test('a step in the Search panel puts its cursor on no page but the one it stepped to', async () => {
  const browser = await openBrowser();
  try {
    const page = await boot(browser);
    await lineOnRow(page, 0);
    await page.keyboard.press('Tab');
    await panelAnswered(page, 'h:/repo/README.md:2');
    // The frames a step waits for are held, and another file is opened (a tab clicked) before they come.
    const title = await page.evaluate(async () => {
      const raf = window.requestAnimationFrame;
      const held = [];
      window.requestAnimationFrame = (cb) => (held.push(cb), 0);
      const rows = document.querySelector('.marxy-l-body');
      rows.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
      rows.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true }));
      await new Promise((r) => setTimeout(r, 0));
      window.requestAnimationFrame = raf;
      const landed = new Promise((r) => window.__h.open('/other/notes.md', { onLanded: r }));
      await landed;
      for (const cb of held) raf(cb);
      return document.title;
    });
    assert.match(title, /notes\.md/);
    await panelAnswered(page, 'h:/repo/README.md:2');
    assert.equal(await selectedText(page), null, 'nothing is selected in a file the step was not to');
  } finally {
    await browser.close();
  }
});

test('"#" alone shows the hint, and a stale answer cannot replace a newer query', async () => {
  const browser = await openBrowser();
  try {
    const page = await boot(browser);
    await page.keyboard.press(`${await modOf(page)}+KeyP`);
    const input = page.locator('#marxy-palette .marxy-palette-query');
    await input.fill('#');
    assert.equal(await page.textContent('#marxy-palette .marxy-palette-notice'), 'Type to search file contents');
    await input.fill('#zzzz-nothing');
    await page.waitForFunction(() => document.querySelector('#marxy-palette .marxy-palette-notice')?.textContent === 'No matches');
  } finally {
    await browser.close();
  }
});

test('bidi controls and zero-width characters in a preview are marked, never painted raw (commitment 4)', async () => {
  const browser = await openBrowser();
  try {
    const page = await boot(browser);
    await page.keyboard.press(`${await modOf(page)}+KeyP`);
    await page.locator('#marxy-palette .marxy-palette-query').pressSequentially('#zebra crossing');
    await page.waitForSelector('#marxy-palette .marxy-palette-hit');
    const row = await page.evaluate(() => {
      const el = [...document.querySelectorAll('#marxy-palette .marxy-palette-hit')].find((r) => r.getAttribute('aria-label').startsWith('Trojan,'));
      const raw = /[\u202a-\u202e\u2066-\u2069\u200b-\u200d\u2060\ufeff]/u;
      // The marker's own isolated character is aria-hidden display; everything else must carry none.
      const clone = el.cloneNode(true);
      clone.querySelectorAll('.marxy-invisible-byte').forEach((n) => n.remove());
      return {
        markers: [...el.querySelectorAll('.marxy-invisible-glyph')].map((n) => n.textContent),
        rawOutsideMarkers: raw.test(clone.textContent),
        rawInLabel: raw.test(el.getAttribute('aria-label')),
        label: el.getAttribute('aria-label'),
        bytesAriaHidden: [...el.querySelectorAll('.marxy-invisible-byte')].every((n) => n.getAttribute('aria-hidden') === 'true'),
      };
    });
    assert.deepEqual(row.markers, ['202E', '2066', '200B']);
    assert.equal(row.rawOutsideMarkers, false, 'no raw bidi or zero-width character outside a marker');
    assert.equal(row.rawInLabel, false, 'the accessible name carries none either');
    assert.match(row.label, /U\+202E.*U\+2066.*U\+200B/);
    assert.ok(row.bytesAriaHidden);
  } finally {
    await browser.close();
  }
});

test('a hit deep in a document long enough to mount progressively lands on its block', async () => {
  const browser = await openBrowser();
  try {
    const page = await boot(browser);
    await page.keyboard.press(`${await modOf(page)}+KeyP`);
    await page.locator('#marxy-palette .marxy-palette-query').pressSequentially('#needle-at-the-very-end');
    await page.waitForSelector('#marxy-palette .marxy-palette-hit');
    await page.locator('#marxy-palette .marxy-palette-hit[aria-label^="Big,"]').click();
    await page.waitForFunction(() => document.title.includes('big.md'));
    await page.waitForFunction(() => document.querySelector('#doc .marxy-selected') !== null);
    const selected = await page.evaluate(() => {
      const el = document.querySelector('#doc .marxy-selected');
      return { s: Number(el.getAttribute('data-marxy-s')), e: Number(el.getAttribute('data-marxy-e')), text: el.textContent };
    });
    assert.ok(selected.s <= bigOffset && bigOffset < selected.e, `${selected.s} <= ${bigOffset} < ${selected.e}`);
    assert.match(selected.text, /needle-at-the-very-end/);
  } finally {
    await browser.close();
  }
});

// The markers of the row whose text includes `title`: inside the match's <mark>, outside it, and any raw left.
const rowMarkers = (page, title) =>
  page.evaluate((t) => {
    const el = [...document.querySelectorAll('#marxy-palette .marxy-palette-hit')].find((r) => r.getAttribute('aria-label').startsWith(`${t},`));
    const raw = /[\u202a-\u202e\u2066-\u2069\u200b-\u200d\u2060\ufeff]/u;
    const clone = el.cloneNode(true);
    clone.querySelectorAll('.marxy-invisible-byte').forEach((n) => n.remove());
    const glyphs = (root) => [...root.querySelectorAll('.marxy-invisible-glyph')].map((n) => n.textContent);
    const mark = el.querySelector('mark.marxy-palette-match');
    return {
      inMatch: glyphs(mark),
      outside: glyphs(el).filter((g, i) => !mark.contains(el.querySelectorAll('.marxy-invisible-glyph')[i])),
      rawOutsideMarkers: raw.test(clone.textContent),
      label: el.getAttribute('aria-label'),
    };
  }, title);

test('an invisible before the match and one inside it are each marked in their own slice', async () => {
  const browser = await openBrowser();
  try {
    const page = await boot(browser);
    await page.keyboard.press(`${await modOf(page)}+KeyP`);
    await page.locator('#marxy-palette .marxy-palette-query').fill('#quagga\u200bphrase');
    await page.waitForSelector('#marxy-palette .marxy-palette-hit');
    const row = await rowMarkers(page, 'Split');
    assert.deepEqual(row.inMatch, ['200B'], 'the ZWSP inside the match is marked inside the <mark>');
    assert.deepEqual(row.outside, ['202E'], 'the RLO before the match is marked before it');
    assert.equal(row.rawOutsideMarkers, false);
    // The label names each one as a separate word.
    assert.match(row.label, / U\+202E .* U\+200B /);
  } finally {
    await browser.close();
  }
});

test('a joiner at the edge of the match is judged with its neighbours: an emoji ZWJ is not flagged', async () => {
  const browser = await openBrowser();
  try {
    const page = await boot(browser);
    await page.keyboard.press(`${await modOf(page)}+KeyP`);
    await page.locator('#marxy-palette .marxy-palette-query').fill('#ly \u{1F468}');
    await page.waitForSelector('#marxy-palette .marxy-palette-hit');
    const row = await rowMarkers(page, 'Family');
    assert.deepEqual([...row.inMatch, ...row.outside], [], 'no marker, as in Rendered and the label');
    assert.doesNotMatch(row.label, /U\+200D/);
  } finally {
    await browser.close();
  }
});

// Over unsaved edits, Enter on a hit in another document asks first; the selection lands only in that
// document once it is open, and never in the one still on screen.
async function dirtyThenEnterOnGuideHit(browser) {
  const page = await boot(browser, ['/repo/tasks.md']);
  await page.waitForFunction(() => window.__marxyTasksReady === true);
  await page.evaluate(() => {
    document.querySelector('#doc input[type=checkbox]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
  await page.waitForFunction(() => window.marxyDocumentEdit().dirty === true);
  await idle(page);
  await page.keyboard.press(`${await modOf(page)}+KeyP`);
  await page.locator('#marxy-palette .marxy-palette-query').pressSequentially('#baseline grid');
  await page.waitForSelector('#marxy-palette .marxy-palette-hit');
  await page.locator('#marxy-palette .marxy-palette-hit[aria-label^="Guide,"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#marxy-notices .marxy-notice button').length > 0);
  await elapsed(page, 200);
  assert.equal(await page.evaluate(() => window.__h.currentPath()), '/repo/tasks.md', 'nothing opened yet');
  assert.equal(await page.evaluate(() => document.querySelector('#doc .marxy-selected')), null, 'nothing in the open document is selected');
  return page;
}
const choose = (page, label) =>
  page.evaluate((l) => [...document.querySelectorAll('#marxy-notices .marxy-notice button')].find((b) => b.textContent === l).click(), label);
async function assertGuideBlockSelected(page) {
  await page.waitForFunction(() => window.__h.currentPath() === '/repo/docs/guide.md');
  await page.waitForFunction(() => document.querySelector('#doc .marxy-selected') !== null);
  const selected = await page.evaluate(() => {
    const el = document.querySelector('#doc .marxy-selected');
    return { s: Number(el.getAttribute('data-marxy-s')), e: Number(el.getAttribute('data-marxy-e')), text: el.textContent };
  });
  assert.ok(selected.s <= guideOffset && guideOffset < selected.e, `${selected.s} <= ${guideOffset} < ${selected.e}`);
  assert.match(selected.text, /baseline grid/);
}

test('over unsaved edits: Dismiss leaves the open document as it was, nothing selected', async () => {
  const browser = await openBrowser();
  try {
    const page = await dirtyThenEnterOnGuideHit(browser);
    await choose(page, 'Dismiss');
    await elapsed(page, 200);
    assert.equal(await page.evaluate(() => window.__h.currentPath()), '/repo/tasks.md');
    assert.equal(await page.evaluate(() => document.querySelector('#doc .marxy-selected')), null);
    assert.equal(await page.evaluate(() => window.marxyDocumentEdit().dirty), true, 'the edit is kept');
  } finally {
    await browser.close();
  }
});

test('over unsaved edits: Open without saving opens the hit with its block selected', async () => {
  const browser = await openBrowser();
  try {
    const page = await dirtyThenEnterOnGuideHit(browser);
    await choose(page, 'Open without saving');
    await assertGuideBlockSelected(page);
  } finally {
    await browser.close();
  }
});

test('over unsaved edits: Save and open writes, then opens the hit with its block selected', async () => {
  const browser = await openBrowser();
  try {
    const page = await dirtyThenEnterOnGuideHit(browser);
    await choose(page, 'Save and open');
    await assertGuideBlockSelected(page);
    const writes = await page.evaluate(() =>
      window.__h.shell.calls.filter((c) => c.method === 'writeFileAtomic' && c.args[0] === '/repo/tasks.md').length);
    assert.equal(writes, 1);
  } finally {
    await browser.close();
  }
});
