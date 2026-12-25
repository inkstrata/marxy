// A link to a line of the file beside the page (`plan.md:68`), followed from each place that shows one: a Markdown page, an
// HTML page's links, an archive's page and the Links panel. To a browser such an address is a scheme called `plan.md`, so
// the tests also read what the browser was given. Which addresses are refused is core's (sanitize/sanitize.test.ts).
import { strict as assert } from 'node:assert';
import { crc32 } from 'node:zlib';
import { test as nodeTest } from 'node:test';
import { showCardPanel, showPanel, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

// Every even line is a paragraph of its own, so a line has one place on the page and line 68 is well below the first screen.
const PLAN_TEXT = `# Plan\n\n${Array.from({ length: 100 }, (_, i) => `\nParagraph on line ${2 * i + 4}. ${'It says what is to be done. '.repeat(8)}\n`).join('')}\n## The last part\n\n${'The end. '.repeat(400)}\n`;
const lineOf = (n) => PLAN_TEXT.split('\n')[n - 1];
const PLAN = '/r/docs/plan.md';
const NOTE = '/r/docs/note.md';
const PAGE = '/r/docs/page.html';
const ZIP = '/r/docs/pack.zip';
const LINKS = '[to the line](plan.md:68), [its column](plan.md:68:3), [a range](plan.md:68-70), [with a dot](./plan.md:68)';
const REFUSED = ['javascript:1', 'data:1', 'com.example.app:/1', 'plan.md:x', 'localhost:3000'];
const FILES = {
  '/r/.git/HEAD': 'ref: refs/heads/main\n',
  '/r/docs/index.md': '# Index\n',
  [PLAN]: PLAN_TEXT,
  [NOTE]: `# Note\n\n${LINKS}.\n\n${REFUSED.map((href, i) => `[refused ${i}](${href})`).join(' ')}\n`,
  [PAGE]: `<!doctype html><title>Page</title><p><a href="plan.md:68">to the line</a> <a href="plan.md#the-last-part">to a heading</a> <a href="javascript:1">refused</a></p>\n`,
  [ZIP]: storedZip([['pack/README.md', `# Pack\n\n${LINKS}.\n`], ['pack/plan.md', PLAN_TEXT]]),
};

/** A zip of `[name, text]` entries, stored. */
function storedZip(entries) {
  const locals = [];
  const central = [];
  let at = 0;
  for (const [name, text] of entries) {
    const data = Buffer.from(text);
    const n = Buffer.from(name);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt32LE(crc32(data), 14);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(n.length, 26);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    head.copy(cd, 6, 4, 30);
    cd.writeUInt32LE(at, 42);
    locals.push(head, n, data);
    central.push(cd, n);
    at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...locals, dir, end]));
}

/** Waits for the plan in the pane with line 68 in view. */
async function atLine68(page) {
  await page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, PLAN);
  await inView(page, '.marxy-pane');
}
const inView = (page, within) =>
  page.waitForFunction((sel) => {
    const p = [...document.querySelectorAll(`${sel} p`)].find((el) => el.textContent.startsWith('Paragraph on line 68.'));
    const at = p?.getBoundingClientRect();
    return at !== undefined && at.height > 0 && at.top >= 0 && at.top < window.innerHeight;
  }, within);
const link = (page, text, root = 'article#doc') => page.locator(`${root} a`, { hasText: new RegExp(`^${text.replaceAll(' ', '\\s')}$`) });
const back = async (page, to) => {
  await page.evaluate(() => window.__marxyHandle.selection.back());
  await page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, to);
};

test('the plan has its paragraph on line 68', () => assert.match(lineOf(68), /^Paragraph on line 68\. /));

test('a Markdown page: a click on a file\'s name with a line opens the file at that line; what has a scheme stays plain text', async () => {
  await withFrame({ files: FILES, open: [NOTE] }, async (page) => {
    await page.waitForSelector('article#doc a');
    // What the browser holds: a path beside the page, whatever it would make of the address as written.
    const given = await page.evaluate(() => [...document.querySelectorAll('article#doc a')].map((a) => [a.textContent.replace(/\s/g, ' '), a.getAttribute('href'), a.href.startsWith(`${location.origin}/`)]));
    assert.deepEqual(given, [
      ['to the line', './plan.md:68', true],
      ['its column', './plan.md:68:3', true],
      ['a range', './plan.md:68-70', true],
      ['with a dot', './plan.md:68', true],
      ...REFUSED.map((_, i) => [`refused ${i}`, null, false]),
    ]);
    for (const text of ['to the line', 'its column', 'a range', 'with a dot']) {
      await link(page, text).click();
      await atLine68(page);
      await back(page, NOTE);
      await link(page, text).waitFor();
    }
  });
});

test('an HTML page: its link to a line is in the Links card, and a press on it there opens the file at that line', async () => {
  await withFrame({ files: FILES, open: [PAGE] }, async (page) => {
    await page.waitForSelector('iframe.marxy-sandbox');
    await page.waitForFunction(() => document.querySelector('iframe.marxy-sandbox').contentDocument?.querySelector('a'));
    const inside = await page.evaluate(() => [...document.querySelector('iframe.marxy-sandbox').contentDocument.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('data-marxy-href')]));
    assert.deepEqual(inside, [['to the line', null, './plan.md:68'], ['to a heading', null, 'plan.md#the-last-part'], ['refused', null, null]]);
    const press = (text) => page.click(`.marxy-drawer [data-marxy-card="links"] .marxy-link-row:has-text("${text}")`);
    await showCardPanel(page, 'links');
    await press('to the line');
    await atLine68(page);
    // A heading is landed on the same way.
    await page.evaluate((p) => window.__marxyHandle.open(p), PAGE);
    await showCardPanel(page, 'links');
    await press('to a heading');
    await page.waitForFunction(() => {
      const top = document.querySelector('article#doc h2')?.getBoundingClientRect().top;
      return top !== undefined && top > 0 && top < window.innerHeight;
    });
  });
});

test('an archive\'s page: a link to a line of another entry puts the cursor on that line of it', async () => {
  await withFrame({ files: FILES, open: [ZIP] }, async (page) => {
    const body = '.marxy-arch-pbody';
    for (const text of ['to the line', 'its column', 'a range', 'with a dot']) {
      await link(page, text, body).click();
      await page.waitForFunction(() => document.querySelector('.marxy-verb-bar:not([hidden]) .marxy-verb-bar-where')?.textContent === 'pack.zip!/pack/plan.md:68');
      await inView(page, body);
      await page.evaluate(async () => (await import('/src/parts/cursor.ts')).partsGoTo('pack/README.md'));
      await link(page, text, body).waitFor();
    }
  });
});

test('the Links panel: a line with a column after it is that line, and going there opens it', async () => {
  await withFrame({ files: FILES, open: [NOTE] }, async (page) => {
    await showPanel(page, 'links');
    const rows = page.locator(`.marxy-drawer [data-marxy-left-row^="p:${PLAN}:3:"]`);
    await rows.nth(3).waitFor();
    assert.equal(await rows.count(), 4, 'each of the four leads to the plan');
    await rows.nth(1).click();
    await atLine68(page);
  });
});
