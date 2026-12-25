// The page of a report, in the app and in WebKit: what is measured is what the reader sees. Its tables are set tighter than
// another kind's, an id, a date and a name in code stand on one line in their cells and a path breaks after a slash, and
// nothing the file holds is changed by it. The rule for a run is unit tested in src/render/findings.test.ts.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test as nodeTest } from 'node:test';
import { fileURLToPath } from 'node:url';
import { holdMount, inFreshPage, skip, withApp } from './support/kit.mjs';
import { bootTwoPanes } from './support/two-pane.mjs';

const test = (name, fn) => nodeTest(name, { skip }, fn);

const TABLES = `## What is left

| ID | Where | Finding | Seen |
| --- | --- | --- | --- |
| MT-02 | \`src/a.ts\` | One line | 2026-11-26 |
| REL-WIN-12b | \`apps/desktop/src-tauri/src/commands/open-with.rs:221-229\` | The workflow never checks that the installer it signs is the one it built, so a stale one from the last run passes, and nobody is told until a reader installs it (OUT-01, 24/12/2026) | 2026-11-27 |
| OUT-03 | \`pnpm --filter web-shell build\`, wide-tables.ts, node_modules/.cache/x-1 | A read-only file | 2026-11-28 |

The paragraph after the table.
`;
const REPORT = `# Audit

## Summary

The page \`src/a.ts\` and \`src/b.ts\` were read, with \`pnpm check\` and \`git log\` beside them.

- one
- two
- three
- four
- five

${TABLES}`;
const SMALL = '| ID | Where | Finding |\n| --- | --- | --- |\n| MT-02 | src/a-1.ts | One line |\n\nThe paragraph after the table.\n';
const files = {
  '/r/audit.md': REPORT,
  '/r/notes/2026-10-08.md': `2026-10-08\n\n# Thursday\n\n${SMALL}`,
  '/r/large.md': `${REPORT}\n${Array.from({ length: 220 }, (_, i) => `\n## Part ${i}\n\n${TABLES}`).join('')}`,
  '/r/data.md': `${REPORT}\n\`\`\`csv\nname,size\nweb-shell,1\nsrc/a-1.ts,2\n\`\`\`\n`,
  '/r/long.md': readFileSync(fileURLToPath(new URL('../../../docs/research/audit-2026-10/05-performance-audit.md', import.meta.url)), 'utf8'),
};

const kindOf = () => document.querySelector('section.marxy-pane').getAttribute('data-marxy-kind');

/** The table's measures: its text, its rows' heights and where the text after it starts, in half lines from the article's top. */
const measures = () => {
  const doc = document.getElementById('doc');
  const table = doc.querySelector('table');
  const cell = table.tBodies[0].rows[0].cells[2];
  const cs = getComputedStyle(cell);
  const after = table.nextElementSibling;
  const lines = (after.getBoundingClientRect().top - table.getBoundingClientRect().top) / 15;
  return {
    text: [cs.fontSize, cs.lineHeight],
    header: table.tHead.rows[0].getBoundingClientRect().height,
    row: table.tBodies[0].rows[0].getBoundingClientRect().height,
    offGrid: Math.abs(lines - Math.round(lines)),
    names: doc.querySelectorAll('.marxy-name').length,
  };
};

/** Every run in the tables' cells that stands on more than one line, cut where it breaks. */
const broken = () => {
  const out = [];
  let runs = 0;
  for (const cell of document.querySelectorAll('#doc table :is(td, th)')) {
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    const chars = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) for (let i = 0; i < n.data.length; i++) chars.push([n, i]);
    const text = cell.textContent;
    for (const m of text.matchAll(/\S*[-/]\S*/g)) {
      runs++;
      const inCode = chars[m.index][0].parentElement.closest('code') !== null;
      let last = null;
      let cut = '';
      for (let at = m.index; at < m.index + m[0].length; at++) {
        const [node, i] = chars[at];
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const box = range.getBoundingClientRect();
        if (box.width === 0) continue;
        if (last !== null && box.top - last > 8) cut += '|';
        last = box.top;
        cut += text[at];
      }
      if (cut.includes('|')) out.push([cut, inCode]);
    }
  }
  return { out, runs };
};

/** A break that is wrong: not after a slash, in code or in a run with a digit, a dot or an underscore inside, unless a piece of it is too long for any cell. */
const wrong = ({ out }) =>
  out.filter(([cut, inCode]) => {
    const run = cut.replaceAll('|', '');
    if (run.split('/').some((piece) => piece.length > 31)) return false;
    return (inCode || /\d|[._]\w/.test(run)) && !cut.split('|').slice(0, -1).every((piece) => piece.endsWith('/'));
  });

test("a report's table: a one-line row is 36 px, a header 32, and the text after it is on the grid", () =>
  withApp({ files, open: ['/r/audit.md'], viewport: { width: 1800, height: 900 } }, async (page, app) => {
    await app.typesetIdle();
    assert.equal(await page.evaluate(kindOf), 'report');
    const seen = await page.evaluate(measures);
    assert.deepEqual(seen.text, ['16px', '22px']);
    assert.equal(seen.row, 36);
    assert.equal(seen.header, 32);
    assert.ok(seen.offGrid < 0.05, `off the half line by ${seen.offGrid} of one`);
  }));

test('a table in notes is what it was: 18 on 30, rows of 60, no marks', () =>
  withApp({ files, open: ['/r/notes/2026-10-08.md'], viewport: { width: 1800, height: 900 } }, async (page, app) => {
    await app.typesetIdle();
    assert.equal(await page.evaluate(kindOf), 'notes');
    const { offGrid, ...seen } = await page.evaluate(measures);
    assert.deepEqual(seen, { text: ['18px', '30px'], header: 60, row: 60, names: 0 });
    assert.ok(offGrid < 0.05);
  }));

for (const width of [620, 1200, 1800])
  test(`at ${width} px no id, date or name breaks in a cell, and a path only after a slash`, () =>
    withApp({ files, open: ['/r/audit.md'], viewport: { width, height: 900 } }, async (page, app) => {
      const small = await page.evaluate(broken);
      assert.ok(small.runs >= 9, `${small.runs} runs read`);
      assert.deepEqual(wrong(small), []);
      // Where there is no room the path does go on to the next line, so it holds no column open.
      if (width === 620) {
        const path = small.out.find(([cut]) => cut.startsWith('apps/'))?.[0] ?? '';
        assert.match(path, /^(apps|desktop|src-tauri|src|commands|\/|\|)+\/\|/, 'the path is broken after a slash');
        const column = await page.evaluate(() => document.querySelector('#doc tbody tr:nth-child(2) td:nth-child(2)').getBoundingClientRect().width);
        assert.ok(column < 330, `the column of paths is ${column} px: its longest piece, not its longest path`);
      }
      // A long page of the same kind, with dozens of tables.
      await page.evaluate(() => window.__marxyHandle.open('/r/long.md'));
      await app.contentComplete();
      assert.equal(await page.evaluate(kindOf), 'report');
      const long = await page.evaluate(broken);
      assert.ok(long.runs > 100, `${long.runs} runs read`);
      assert.deepEqual(wrong(long), []);
    }));

test("a cell's line is at most 32 em", () =>
  withApp({ files, open: ['/r/audit.md'], viewport: { width: 2400, height: 900 } }, async (page) => {
    const widest = await page.evaluate(() => Math.max(...[...document.querySelectorAll('#doc td')].map((c) => c.getBoundingClientRect().width)));
    assert.ok(widest > 400 && widest <= 512 + 23, `${widest} px`);
  }));

test('the marks change no text: every cell reads as the page without them, and a table read from data has none', () =>
  withApp({ files, open: ['/r/data.md'] }, async (page) => {
    const seen = await page.evaluate(async () => {
      const { unmarkFindings, markFindings } = await import('/src/render/findings.ts');
      const doc = document.getElementById('doc');
      const cells = () => [...doc.querySelectorAll('td, th')].map((c) => c.textContent);
      const marked = cells();
      const inData = doc.querySelectorAll('.marxy-reading-table .marxy-name').length;
      const data = doc.querySelectorAll('.marxy-reading-table td').length;
      const names = doc.querySelectorAll('.marxy-name').length;
      const html = doc.innerHTML;
      markFindings(doc);
      const twice = doc.innerHTML === html;
      unmarkFindings(doc);
      const nodes = [...doc.querySelectorAll('td, td code')].map((c) => [...c.childNodes].filter((n) => n.nodeType === 3).length);
      const left = doc.querySelectorAll('.marxy-name, table:not(.marxy-reading-table) wbr').length;
      return { same: JSON.stringify(cells()) === JSON.stringify(marked), inData, data, names, twice, left, split: nodes.filter((n) => n > 2).length };
    });
    assert.ok(seen.data > 0, 'the data part is read as a table');
    assert.ok(seen.names >= 8, `${seen.names} names`);
    assert.deepEqual({ ...seen, data: 0, names: 0 }, { same: true, inData: 0, data: 0, names: 0, twice: true, left: 0, split: 0 });
  }));

test('a long report is marked as it goes on the page, not whole at its open', () =>
  inFreshPage({}, async (page) => {
    await holdMount(page);
    await bootTwoPanes(page, { files, open: ['/r/large.md'] });
    const marked = () =>
      page.evaluate(async () => {
        const { pendingBlocks } = await import('/src/render/progressive.ts');
        const count = (el) => [el?.querySelectorAll('table').length ?? 0, el?.querySelectorAll('.marxy-name').length ?? 0];
        return { page: count(document.getElementById('doc')), waiting: count(pendingBlocks(document.getElementById('doc'))) };
      });
    const held = await marked();
    assert.ok(held.page[0] > 0 && held.page[1] > 0, `on the page: ${held.page}`);
    assert.ok(held.waiting[0] > 100, `waiting: ${held.waiting}`);
    assert.equal(held.waiting[1], 0, 'nothing waiting is marked');
    await page.evaluate(() => { window.__holdMount = false; });
    await page.evaluate(() => window.__marxyHandle.contentComplete());
    const whole = await marked();
    assert.equal(whole.page[0], 221);
    assert.equal(whole.page[1] % 221, 0, 'every table has the same marks');
  }));
