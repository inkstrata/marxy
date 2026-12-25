// A name written in a page's text (a path, `app.ts:12`, a file's name; in a code span, in plain words, in a table) is
// followed as a link is: one place opens beside the page at its line, several are a list, and one that leads nowhere stays
// the text it is and says so when asked. The mark moves nothing on the page and is in no copy of it. Booted on the shipped
// skeleton over the memory shell; where a name leads is names/follow.test.ts's.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const code = Array.from({ length: 300 }, (_, i) => `export const n${i + 1} = ${i + 1};`).join('\n') + '\n';
const REPORT = `# Review

The fault is in \`src/app.ts:212\`, called from docs/plan.md, and \`index.ts\` hides it. See (src/app.ts:40), and \`gone.ts:3\`,
and src/lost.ts too. The \`src\` folder is not \`git status\`, and [a link](src/app.ts) is its own.

| Row | Where |
| --- | --- |
| 1 | \`plan.md#rollback\` and docs/plan.md |

\`\`\`
src/app.ts
\`\`\`
`;
const files = {
  '/r/.git/HEAD': 'ref: refs/heads/main\n',
  '/r/reviews/review.md': REPORT,
  '/r/docs/plan.md': `# Plan\n\n${'The plan is long enough to scroll. '.repeat(120)}\n\n## Rollback\n\n${'Back again, in order. '.repeat(200)}\n`,
  '/r/src/app.ts': code,
  '/r/a/index.ts': code,
  '/r/b/index.ts': code,
};
const DOC = '/r/reviews/review.md';
const NAMES = '#doc [data-marxy-name]';
const marks = (page) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => [e.textContent, e.getAttribute('data-marxy-name')]), NAMES);
const marked = (app) => app.until((s) => document.querySelectorAll(`${s}:not([data-marxy-name=""])`).length === 6, NAMES);
const name = (page, text, nth = 0) => page.locator(NAMES, { hasText: text }).nth(nth);
const paths = (page) => page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => p.path()));
const opened = (app, want) => app.until((w) => JSON.stringify(window.__marxyHandle.panes().panes.map((p) => p.path())) === w, JSON.stringify(want));
/** The line of `path`'s text at the top of what pane `slot` shows. */
const lineAt = (page, slot) =>
  page.evaluate((s) => {
    const view = window.__marxyHandle.panes().panes[s].view;
    const { bytes } = view.store().snapshot().buffer;
    return new TextDecoder().decode(bytes.subarray(0, view.position().byteOffset)).split('\n').length;
  }, slot);
const menu = (page) => page.evaluate(() => ({ head: document.querySelector('.marxy-verb-menu')?.getAttribute('aria-label'), rows: [...document.querySelectorAll('.marxy-verb-menu-item')].map((e) => e.querySelector('.marxy-verb-menu-title')?.textContent ?? e.textContent) }));
const noticed = (app, words) => app.until((w) => [...document.querySelectorAll('.marxy-notice-text')].some((e) => e.textContent.includes(w)), words);

test('the names that lead somewhere are marked, the rest is text, and nothing on the page moves', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await marked(app);
    assert.deepEqual(await marks(page), [
      ['src/app.ts:212', 'one'], ['docs/plan.md', 'one'], ['index.ts', 'several'], ['src/app.ts:40', 'one'], ['gone.ts:3', ''], ['src/lost.ts', ''],
      ['plan.md#rollback', 'one'], ['docs/plan.md', 'one'],
    ]);
    assert.equal(await page.evaluate((s) => document.querySelector('#doc').querySelectorAll('pre [data-marxy-name], a [data-marxy-name]').length, NAMES), 0, 'a block of code and a link are left alone');
    assert.equal(await name(page, 'src/app.ts:212').getAttribute('title'), 'src/app.ts · line 212');
    await app.typesetIdle();
    const faces = await page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.localName !== 'code').map((e) => [e, e.parentElement].map((x) => { const c = getComputedStyle(x); return [c.fontFamily, c.fontSize, c.lineHeight, c.color].join(); })), NAMES);
    assert.equal(faces.length, 4, 'the names in plain words');
    for (const [own, around] of faces) assert.equal(own, around, 'a name in plain words is set as the words around it');
    // The marks come once the page is read, so they may move nothing at all.
    const boxes = () => page.evaluate(() => [...document.querySelectorAll('#doc *')].filter((e) => e.localName === 'code' || !e.classList.contains('marxy-named')).map((e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }));
    const now = await boxes();
    await page.evaluate((sel) => { for (const e of document.querySelectorAll(sel)) for (const a of ['data-marxy-name', 'role', 'tabindex', 'title']) e.removeAttribute(a); }, NAMES);
    assert.deepEqual(await boxes(), now, 'the page stands as it did before its marks came');
    // The span around a name in plain words is there from the first paint. It may shift what follows by a part of a pixel, and breaks no line elsewhere.
    await page.evaluate(() => { for (const e of document.querySelectorAll('#doc .marxy-named')) { const p = e.parentElement; e.replaceWith(...e.childNodes); p.normalize(); } });
    const bare = await boxes();
    assert.equal(bare.length, now.length);
    bare.forEach((b, i) => b.forEach((n, side) => assert.ok(Math.abs(n - now[i][side]) < 1, `element ${i}: ${b} without the spans, ${now[i]} with them`)));
  }));

test('a click opens it beside at its line, and the page keeps its place and the keyboard', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await marked(app);
    await name(page, 'src/app.ts:212').click();
    await opened(app, [DOC, '/r/src/app.ts']);
    await app.until(() => window.__marxyHandle.panes().panes[1].view.scroller.scrollTop > 1000);
    await app.scrollSettled();
    const line = await lineAt(page, 1);
    assert.ok(Math.abs(line - 212) < 15, `at line ${line}`);
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().focused.slot), 0);
    await name(page, 'plan.md#rollback').click();
    await opened(app, [DOC, '/r/docs/plan.md']);
    await app.until(() => window.__marxyHandle.panes().panes[1].view.scroller.scrollTop > 100);
  }));

test('where two columns do not fit it opens here, and Back comes home', () =>
  withApp({ files, open: [DOC], viewport: { width: 760, height: 800 } }, async (page, app) => {
    await marked(app);
    await name(page, 'docs/plan.md').click();
    await opened(app, ['/r/docs/plan.md']);
    await page.evaluate(() => window.__marxyHandle.selection.back());
    await opened(app, [DOC]);
    await marked(app);
  }));

test('one that could be several is a list, and the one picked opens', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await marked(app);
    await name(page, 'index.ts').click();
    await app.present('.marxy-verb-menu');
    assert.match((await menu(page)).head, /index\.ts could be any of 2/);
    assert.deepEqual(await paths(page), [DOC], 'none is picked for the reader');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await app.until(() => /index\.ts$/.test(window.__marxyHandle.panes().panes[1]?.path() ?? ''));
  }));

test('it takes the focus as a link does, and Enter follows it, once however long the key is held', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await marked(app);
    await name(page, 'src/app.ts:212').focus();
    await page.evaluate(() => {
      const { selection } = window.__marxyHandle;
      const { selectAt } = selection;
      window.__asked = 0;
      selection.selectAt = (...args) => { window.__asked++; return selectAt.apply(selection, args); };
    });
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await opened(app, [DOC, '/r/src/app.ts']);
    await app.until(() => window.__marxyHandle.panes().panes[1].view.scroller.scrollTop > 1000);
    await app.scrollSettled();
    assert.equal(await page.evaluate(() => window.__asked), 1, 'followed once');
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-verb-menu')), null, 'and opens no menu');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'src/app.ts:212', 'the keyboard is where it was');
    await page.keyboard.press('Shift+F10');
    await app.present('.marxy-verb-menu');
    assert.equal((await menu(page)).head, 'src/app.ts');
    await page.keyboard.press('Escape');
    await app.absent('.marxy-verb-menu');
    // Tab alone hands the keys to the open panel, from a link too: Shift+Tab walks the page's links and names.
    await name(page, 'docs/plan.md').focus();
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'src/app.ts:212');
  }));

test('a right-click gives the file’s menu, and one that leads nowhere says so', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await marked(app);
    await name(page, 'src/app.ts:40').click({ button: 'right' });
    await app.present('.marxy-verb-menu');
    const plain = await menu(page);
    assert.equal(plain.head, 'src/app.ts');
    assert.equal(plain.rows[0], 'Go', plain.rows.join(' | '));
    assert.ok(plain.rows.some((r) => /Copy path/.test(r)), plain.rows.join(' | '));
    assert.ok(!plain.rows.some((r) => /Copy rich/.test(r)), 'the paragraph’s verbs are not the file’s');
    await page.keyboard.press('Escape');
    await app.absent('.marxy-verb-menu');
    await name(page, 'gone.ts:3').click();
    assert.deepEqual(await paths(page), [DOC], 'a click on one that leads nowhere selects it, as on any text');
    await name(page, 'gone.ts:3').click({ button: 'right' });
    await app.present('.marxy-verb-menu');
    assert.equal((await menu(page)).rows[0], 'Go');
    await page.keyboard.press('Enter');
    await noticed(app, 'Nothing here is called gone.ts');
    assert.deepEqual(await paths(page), [DOC]);
  }));

test('what is selected, copied and found is the text alone', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await marked(app);
    const got = await page.evaluate(async () => {
      const { htmlFromRange } = await import('/src/selection/copy-html.ts');
      const p = document.querySelector('#doc p');
      const range = document.createRange();
      range.selectNodeContents(p);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      const out = { text: sel.toString(), html: htmlFromRange(range) };
      sel.removeAllRanges();
      return out;
    });
    assert.match(got.text.replace(/\s+/g, ' '), /^The fault is in src\/app\.ts:212, called from docs\/plan\.md, and index\.ts hides it\./);
    assert.doesNotMatch(got.html, /data-marxy|role=|tabindex|title=|<span/);
    assert.match(got.html, /<code>src\/app\.ts:212<\/code>, called from docs\/plan\.md, and/);
    await page.keyboard.press(`${app.mod}+f`);
    await app.present('.marxy-find input');
    await page.keyboard.type('called from docs/plan.md, and');
    await app.until(() => document.querySelector('.marxy-find-count')?.textContent === '1 of 1');
  }));

test('a file that comes or goes changes what is marked', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await marked(app);
    const tell = (kind, path) => page.evaluate(([kind, path]) => window.__marxyHandle.index.applyEvents([{ kind, path }]), [kind, path]);
    await page.evaluate(() => window.__marxyHandle.shell.writeFileAtomic('/r/src/lost.ts', new TextEncoder().encode('x\n')));
    await tell('created', '/r/src/lost.ts');
    await app.until(() => [...document.querySelectorAll('#doc [data-marxy-name="one"]')].some((e) => e.textContent === 'src/lost.ts'));
    await tell('removed', '/r/src/lost.ts');
    await app.until(() => [...document.querySelectorAll('#doc [data-marxy-name=""]')].some((e) => e.textContent === 'src/lost.ts' && !e.hasAttribute('tabindex') && !e.hasAttribute('title')));
  }));

test('on a page of 5,000 names only those near the screen are asked about', () => {
  const long = Array.from({ length: 1000 }, (_, i) => `- Item ${i}: \`src/app.ts:${(i % 300) + 1}\`, docs/plan.md, \`index.ts\`, src/lost.ts and \`plan.md:${i + 1}\`.`).join('\n');
  return withApp({ files: { ...files, '/r/long.md': `# Long\n\n${long}\n` }, open: ['/r/long.md'] }, async (page, app) => {
    await app.until(() => document.querySelector('#doc [data-marxy-name="one"]'));
    await app.typesetIdle();
    const count = () => page.evaluate(() => ({ all: document.querySelectorAll('#doc [data-marxy-name]').length, marked: document.querySelectorAll('#doc [data-marxy-name="one"], #doc [data-marxy-name="several"]').length }));
    const top = await count();
    assert.equal(top.all, 5000);
    assert.ok(top.marked > 20 && top.marked < 600, `${top.marked} marked with the first screen shown`);
    await page.evaluate(() => [...document.querySelectorAll('#doc li')].at(-1).scrollIntoView());
    await app.until(() => [...document.querySelectorAll('#doc li')].at(-1).querySelector('[data-marxy-name="one"]'));
    assert.ok((await count()).marked < 1200, 'and not those between');
  });
});

test('in a report’s table a name kept whole in pieces is still one name, marked and followed', () => {
  const row = (i) => `| MT-0${i} | \`src/app.ts:${i + 200}\` | High | docs/plan.md and src/app.ts:${i} |`;
  const text = `# Audit\n\n## Summary\n\nThe page \`src/app.ts\` was read, with \`pnpm check\` and \`git log\` beside it.\n\n- one\n- two\n- three\n- four\n- five\n\n## Findings\n\n| Id | Where | Severity | Also |\n| --- | --- | --- | --- |\n${[1, 2, 3, 4, 5, 6].map(row).join('\n')}\n\n## Details\n\nSee \`src/app.ts:212\` and \`docs/plan.md\`.\n`;
  return withApp({ files: { ...files, '/r/reviews/audit.md': text }, open: ['/r/reviews/audit.md'] }, async (page, app) => {
    await app.until(() => document.querySelector('#doc td .marxy-name') && document.querySelectorAll('#doc td [data-marxy-name="one"]').length === 18);
    const cell = page.locator('#doc td [data-marxy-name="one"]', { hasText: 'src/app.ts:203' });
    assert.ok(await cell.locator('.marxy-name').count() > 1, 'the path may break after its slash');
    assert.equal(await cell.getAttribute('title'), 'src/app.ts · line 203');
    await cell.click();
    await opened(app, ['/r/reviews/audit.md', '/r/src/app.ts']);
  });
});
