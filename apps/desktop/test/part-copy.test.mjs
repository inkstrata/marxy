// `c` on a part copies the part's own bytes, never a cut of the file: a notebook's Markdown cell is its JSON object, a
// transcript's tool block (a call and its result, two records) is those records whole, a JSON Lines record or a CSV row
// carries no CR from its CRLF line end. Playwright WebKit.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeHarness } from './support/two-pane.mjs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);
after(() => closeHarness());

const J = JSON.stringify;
const CELL_MD = { cell_type: 'markdown', metadata: {}, source: ['# Tides\n', '\n', 'A paragraph.\n', '\n', '- one\n', '- two'] };
const CELL_CODE = { cell_type: 'code', execution_count: 1, metadata: {}, outputs: [], source: ['x = 1'] };
const NB = `{"cells":[${J(CELL_MD)},${J(CELL_CODE)}],"metadata":{},"nbformat":4,"nbformat_minor":5}`;

const USER = J({ type: 'user', message: { role: 'user', content: 'Read the file.' } });
const CALL = J({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Reading it.' }, { type: 'tool_use', id: 't1', name: 'Read', input: { file_path: '/a.txt' } }] } });
const RESULT = J({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'the file text' }] } });
const DONE = J({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Done.' }] } });
const TRANSCRIPT = `${USER}\r\n${CALL}\r\n${RESULT}\r\n${DONE}\r\n`;

const REC1 = J({ at: '07:00', files: 1204, ok: true });
const REC2 = J({ at: '08:00', files: 1210, ok: true });
const REC3 = J({ at: '09:00', files: 1188, ok: false });
const RECORDS = `${REC1}\r\n${REC2}\r\n${REC3}\r\n`;
const CSV = 'site,height_m\r\nTees,1.42\r\nWear,0.97\r\n';

const LOG = '2026-10-14T16:02:11Z INFO  start\n2026-10-14T16:02:13Z ERROR boom\n    at foo (a.rs:1)\n    at bar (b.rs:2)\n';
const JSONL_LOG = `${REC1}\n${REC2}\n${REC3}\n`;
const BARE_LOG = 'starting up\nlistening on 8080\nshutting down\n';
const MIXED_LOG = 'preamble line\n2026-10-14T16:02:13Z ERROR boom\n    at foo (a.rs:1)\n';
const PATCH = 'diff --git a/x.txt b/x.txt\n--- a/x.txt\n+++ b/x.txt\n@@ -1 +1 @@\n-one\n+ONE\ndiff --git a/y.txt b/y.txt\n--- a/y.txt\n+++ b/y.txt\n@@ -1 +1 @@\n-a\n+b\n';

const FILES = {
  '/r/app.log': LOG,
  '/r/json.log': JSONL_LOG,
  '/r/bare.log': BARE_LOG,
  '/r/mixed.log': MIXED_LOG,
  '/r/m.patch': PATCH,
  '/r/README.md': '# Here\n',
  '/r/n.ipynb': NB,
  '/s/session.jsonl': TRANSCRIPT,
  '/r/runs.jsonl': RECORDS,
  '/r/levels.csv': CSV,
};
const CONFIG = '[[kind]]\nglob = "/s/**"\nis = "transcript"\nread = true\n';

const keys = async (page, ...list) => {
  for (const k of list) await page.keyboard.press(k);
};
const blur = (page) => page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
const clipboard = (page) =>
  page.evaluate(() => {
    const last = window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').at(-1);
    const rep = last?.args[0].find((r) => r.type === 'public.utf8-plain-text');
    return rep ? new TextDecoder().decode(rep.bytes) : null;
  });
const copied = (page, n) => page.waitForFunction((n) => window.__marxyHandle.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length === n, n);
const what = (page) => page.evaluate(() => document.querySelector('.marxy-verb-bar:not([hidden]) .marxy-verb-bar-what')?.textContent ?? null);

test('a notebook\'s Markdown cell copies its own object, not a cut of it', async () => {
  await withFrame({ files: FILES, open: ['/r/n.ipynb'], config: CONFIG }, async (page) => {
    await page.waitForSelector('.marxy-notebook');
    await blur(page);
    await keys(page, 'g', 'g');
    assert.equal(await what(page), 'cell 0');
    await keys(page, 'c');
    await copied(page, 1);
    assert.equal(await clipboard(page), J(CELL_MD));
  });
});

test('a transcript\'s tool block copies its two records whole, with no line end', async () => {
  await withFrame({ files: FILES, open: ['/s/session.jsonl'], config: CONFIG }, async (page) => {
    await page.waitForSelector('[data-marxy-derived="jsonl-transcript"]');
    await blur(page);
    await keys(page, 'g', 'g');
    const onTool = () => page.evaluate(() => document.querySelector('[data-marxy-pane="0"] .marxy-cursor')?.classList.contains('marxy-tool') === true);
    const trace = [];
    // A turn's blocks are inside it: `l` goes in, `j` along.
    for (let n = 0; n < 14 && !(await onTool()); n++) {
      trace.push(`${await what(page)} <${await page.evaluate(() => document.querySelector('[data-marxy-pane="0"] .marxy-cursor')?.className)}>`);
      await keys(page, n % 3 === 1 ? 'l' : 'j');
    }
    assert.ok(await onTool(), `the cursor reached the tool block: ${trace.join(' | ')}`);
    await keys(page, 'c');
    await copied(page, 1);
    assert.equal(await clipboard(page), `${CALL}\r\n${RESULT}`);
  });
});

test('a JSON Lines record copies without its CR, and C quotes no empty line after it', async () => {
  await withFrame({ files: FILES, open: ['/r/runs.jsonl'] }, async (page) => {
    await page.waitForSelector('[data-marxy-reading="records"]');
    await blur(page);
    await keys(page, 'g', 'g', 'c');
    await copied(page, 1);
    assert.equal(await clipboard(page), REC1);
    await keys(page, 'C');
    await copied(page, 2);
    assert.ok(!/\r|>\s*\n>\s*\n/.test((await clipboard(page)).split('\n\n')[0]), 'no CR, no empty quoted line');
  });
});

test('a CSV row copies without its CR', async () => {
  await withFrame({ files: FILES, open: ['/r/levels.csv'] }, async (page) => {
    await page.waitForSelector('[data-marxy-reading="table"]');
    await blur(page);
    await keys(page, 'g', 'g', 'c');
    await copied(page, 1);
    assert.equal(await clipboard(page), 'Tees,1.42');
  });
});

test('a log entry copies its head and its stack, one part', async () => {
  await withFrame({ files: FILES, open: ['/r/app.log'] }, async (page) => {
    await page.waitForSelector('.marxy-line');
    await blur(page);
    await keys(page, 'g', 'g', 'j', 'c');
    await copied(page, 1);
    assert.equal(await clipboard(page), LOG.split('\n').slice(1, 4).join('\n'));
  });
});

test('a log of JSON lines copies one line per c, and j steps a line', async () => {
  await withFrame({ files: FILES, open: ['/r/json.log'] }, async (page) => {
    await page.waitForSelector('.marxy-line');
    await blur(page);
    await keys(page, 'g', 'g', 'j', 'c');
    await copied(page, 1);
    assert.equal(await clipboard(page), REC2);
  });
});

test('a log of bare messages copies one line per c, and j steps a line', async () => {
  await withFrame({ files: FILES, open: ['/r/bare.log'] }, async (page) => {
    await page.waitForSelector('.marxy-line');
    await blur(page);
    await keys(page, 'g', 'g', 'j', 'c');
    await copied(page, 1);
    assert.equal(await clipboard(page), 'listening on 8080');
  });
});

test('a log with some heads keeps its entries: a headless first line is an entry, the stack joins its head', async () => {
  await withFrame({ files: FILES, open: ['/r/mixed.log'] }, async (page) => {
    await page.waitForSelector('.marxy-line');
    await blur(page);
    await keys(page, 'g', 'g', 'j', 'c');
    await copied(page, 1);
    assert.equal(await clipboard(page), MIXED_LOG.split('\n').slice(1, 3).join('\n'));
  });
});

test('in a patch of two files, k and j reach the second file\'s header, which the first hunk does not hold', async () => {
  await withFrame({ files: FILES, open: ['/r/m.patch'] }, async (page) => {
    await page.waitForSelector('.marxy-line');
    await blur(page);
    // diff, ---, +++, the hunk, then the second file's `diff --git`.
    await keys(page, 'g', 'g', 'j', 'j', 'j', 'j', 'c');
    await copied(page, 1);
    assert.equal(await clipboard(page), 'diff --git a/y.txt b/y.txt');
  });
});
