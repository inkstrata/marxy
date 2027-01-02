// A name that cites a line (`config/pool.ini:4`) in a paragraph or an item, pressed, shows those lines right below it, and
// pressed again takes them away. The lines are another file's: find, a copy and the page's verbs pass over them. Booted on
// the shipped skeleton over the memory shell; which lines are shown is names/unfold.test.ts's.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const DOC = '/r/cutover-review.md';
const files = {
  '/r/.git/HEAD': 'ref: refs/heads/main\n',
  [DOC]: `# Why the freeze runs long

The pooler waits for open transactions before it pauses, set at \`config/pool.ini:4\`, and again in jobs/export.sql:12.

The retry has no limit, see \`scripts/flip.sh:88\`.

- The first is in config/pool.ini:2 and nowhere else.
  - A part of it.
- The second is \`odd.ts:1-2\`.

## After

| Where |
| --- |
| config/pool.ini:3 |

The end, in \`config/pool.ini\` and a/twin.ts, twin.ts:2 and \`blob.bin:1\`.
`,
  '/r/config/pool.ini': '[pgbouncer]\npool_mode = transaction\nserver_idle_timeout = 600\nquery_wait_timeout = 120\nmax_client_conn = 800\n',
  '/r/jobs/export.sql': Array.from({ length: 30 }, (_, i) => `-- line ${i + 1}`).join('\n') + '\n',
  '/r/scripts/flip.sh': 'echo\n'.repeat(61),
  '/r/odd.ts': `if (a\u202e) <b>&amp;</b>\n${'x'.repeat(5000)}\n`,
  '/r/a/twin.ts': 'a1\na2\n',
  '/r/b/twin.ts': 'b1\nb2\n',
  '/r/blob.bin': 'a\0b\n',
};
const name = (page, text) => page.locator('#doc [data-marxy-name]', { hasText: text }).first();
const ready = (app) => app.until(() => document.querySelectorAll('#doc [data-marxy-name]:not([data-marxy-name=""])').length === 10);
const boxes = (page) => page.evaluate(() => [...document.querySelectorAll('#doc .marxy-cited')].map((b) => ({
  after: (b.previousElementSibling ?? b.parentElement).textContent.trim().slice(0, 12),
  lines: [...b.querySelectorAll('.marxy-cited-line')].map((l) => l.querySelector('.marxy-cited-text').textContent),
  hit: [...b.querySelectorAll('.marxy-cited-hit .marxy-cited-no')].map((n) => n.textContent),
  say: b.querySelector('.marxy-cited-say')?.textContent ?? null,
})));
const shown = (app, n) => app.until((n) => document.querySelectorAll('#doc .marxy-cited').length === n, n);
const expanded = (page, text) => name(page, text).getAttribute('aria-expanded');
const paths = (page) => page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => p.path()));

test('a press shows the cited lines below the paragraph, and another takes them away', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await ready(app);
    const pool = name(page, 'config/pool.ini:4');
    assert.deepEqual([await pool.getAttribute('role'), await expanded(page, 'config/pool.ini:4')], ['button', 'false']);
    await pool.click();
    await shown(app, 1);
    assert.deepEqual(await boxes(page), [{ after: 'The pooler w', lines: ['[pgbouncer]', 'pool_mode = transaction', 'server_idle_timeout = 600', 'query_wait_timeout = 120', 'max_client_conn = 800'], hit: ['4'], say: null }]);
    assert.equal(await expanded(page, 'config/pool.ini:4'), 'true');
    const [p, box] = await page.evaluate(() => { const b = document.querySelector('.marxy-cited'); return [b.previousElementSibling, b].map((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height }; }); });
    assert.ok(box.top >= p.bottom && box.top - p.bottom < 60 && box.height > 80, `the box is at ${box.top}, the paragraph ends at ${p.bottom}`);
    // The second of the paragraph goes below the first, whichever was pressed first.
    await name(page, 'jobs/export.sql:12').click();
    await shown(app, 2);
    await pool.click();
    await shown(app, 1);
    assert.deepEqual((await boxes(page))[0].hit, ['12']);
    await pool.click();
    await shown(app, 2);
    assert.deepEqual((await boxes(page)).map((b) => b.hit[0]), ['4', '12']);
    assert.deepEqual(await paths(page), [DOC], 'no file was opened');
    await pool.click();
    await name(page, 'jobs/export.sql:12').click();
    await shown(app, 0);
    assert.equal(await expanded(page, 'config/pool.ini:4'), 'false');
  }));

test('a line the file does not have is said, in the box', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await ready(app);
    await name(page, 'scripts/flip.sh:88').click();
    await shown(app, 1);
    assert.deepEqual(await boxes(page), [{ after: 'The retry ha', lines: [], hit: [], say: 'This file ends at line 61. There is no line 88.' }]);
  }));

test('in a list they stand in the item, above its own list, and a file’s text is never markup', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await ready(app);
    await name(page, 'config/pool.ini:2').click();
    await shown(app, 1);
    assert.equal(await page.evaluate(() => { const b = document.querySelector('#doc li > .marxy-cited'); return b.nextElementSibling.localName; }), 'ul');
    await name(page, 'odd.ts:1-2').click();
    await shown(app, 2);
    const odd = await page.evaluate(() => { const b = document.querySelectorAll('#doc .marxy-cited')[1]; return { b: b.querySelectorAll('b').length, mark: b.querySelector('.marxy-invisible-glyph')?.textContent, rest: b.querySelector('.marxy-elided')?.textContent, hits: b.querySelectorAll('.marxy-cited-hit').length }; });
    assert.equal(odd.b, 0);
    assert.match(odd.mark, /202E/i, 'a character that turns the text around is shown, not obeyed');
    assert.equal(odd.rest, ' … 4,000 more characters');
    assert.equal(odd.hits, 2);
  }));

test('Enter and Space press it, and a held key does so once', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await ready(app);
    await name(page, 'config/pool.ini:4').focus();
    await page.keyboard.down('Enter');
    await shown(app, 1);
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await app.frames(3);
    await shown(app, 1);
    await page.keyboard.press('Space');
    await shown(app, 0);
    assert.equal(await page.evaluate(() => [document.activeElement.textContent, document.querySelector('.marxy-verb-menu')].join()), 'config/pool.ini:4,');
  }));

test('Mod+click, Go in its menu, a table, a name with no line and a file that is no text open the file', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await ready(app);
    const opens = async (act, path) => {
      await act();
      await app.until((p) => window.__marxyHandle.panes().panes[1]?.path() === p, path);
      assert.equal(await page.evaluate(() => document.querySelectorAll('#doc .marxy-cited').length), 0);
    };
    await opens(() => name(page, 'config/pool.ini:4').click({ modifiers: ['ControlOrMeta'] }), '/r/config/pool.ini');
    await opens(async () => {
      await name(page, 'jobs/export.sql:12').click({ button: 'right' });
      await app.present('.marxy-verb-menu');
      await page.keyboard.press('Enter');
    }, '/r/jobs/export.sql');
    await opens(() => name(page, 'config/pool.ini:3').click(), '/r/config/pool.ini');
    await opens(() => name(page, 'blob.bin:1').click(), '/r/blob.bin');
  }));

test('one that could be several is chosen first, and the one picked shows its line', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await ready(app);
    await page.locator('#doc [data-marxy-name="several"]').click();
    await app.present('.marxy-verb-menu');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await shown(app, 1);
    assert.match((await boxes(page))[0].lines.join(), /^[ab]1,[ab]2$/);
  }));

test('find, a copy and a part’s verbs pass over the lines, and the lines themselves can be copied', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await ready(app);
    await name(page, 'config/pool.ini:4').click();
    await shown(app, 1);
    const got = await page.evaluate(async () => {
      const { htmlFromRange } = await import('/src/selection/copy-html.ts');
      const { textFromRange } = await import('/src/selection/copy-text.ts');
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('#doc'));
      return textFromRange(range) + htmlFromRange(range);
    });
    assert.match(got, /The pooler waits/);
    assert.doesNotMatch(got, /pgbouncer|query_wait/);
    await page.locator('#doc .marxy-cited-hit .marxy-cited-text').dblclick({ position: { x: 20, y: 8 } });
    assert.deepEqual(await page.evaluate(() => [getSelection().toString().trim(), window.__marxyHandle.selection.state().selection.kind]), ['query_wait_timeout', 'none']);
    await page.keyboard.press(`${app.mod}+f`);
    await app.present('.marxy-find input');
    await page.keyboard.type('pool');
    // The title's words and the names, never the box's `pool_mode`.
    const inText = (files[DOC].match(/pool/g) ?? []).length;
    await app.until((n) => document.querySelector('.marxy-find-count')?.textContent === `1 of ${n}`, inText);
  }));

test('a change just below folds them, and the name can be pressed again', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await ready(app);
    await name(page, 'scripts/flip.sh:88').click();
    await name(page, 'config/pool.ini:4').click();
    await shown(app, 2);
    const edit = (from, to) => page.evaluate(async ([from, to]) => {
      const store = window.__marxyHandle.document();
      const { path, buffer } = store.snapshot();
      const start = new TextDecoder().decode(buffer.bytes).indexOf(from);
      await store.apply({ range: { file: path, start, end: start + from.length }, replacement: to, label: 'test' });
    }, [from, to]);
    await edit('The retry has', 'A retry has');
    await app.until(() => document.querySelector('#doc').textContent.includes('A retry has'));
    // What stood between the two paragraphs was drawn again; no name says its lines are there when they are not.
    await shown(app, 0);
    await app.until(() => document.querySelector('#doc [aria-expanded="true"]') === null);
    await app.until(() => [...document.querySelectorAll('#doc [data-marxy-name="one"]')].some((e) => e.textContent === 'scripts/flip.sh:88'));
    await name(page, 'config/pool.ini:4').click();
    await name(page, 'scripts/flip.sh:88').click();
    await shown(app, 2);
  }));

test('a folded section takes the lines in it along, and a new width leaves them in their place', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await ready(app);
    await name(page, 'config/pool.ini:4').click();
    await name(page, 'odd.ts:1-2').click();
    await shown(app, 2);
    await page.setViewportSize({ width: 900, height: 900 });
    await app.typesetIdle();
    assert.deepEqual((await boxes(page)).map((b) => b.hit.join()), ['4', '1,2']);
    await page.locator('#doc h1').click();
    await page.keyboard.press('z');
    await app.until(() => document.querySelector('#doc h1[data-marxy-folded]'));
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('#doc .marxy-cited')].filter((b) => b.getClientRects().length > 0).length), 0);
    await page.keyboard.press('z');
    await app.until(() => [...document.querySelectorAll('#doc .marxy-cited')].filter((b) => b.getClientRects().length > 0).length === 2);
  }));
