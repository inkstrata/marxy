// A name written in a page's text (a path, `app.ts:12`, a file's name; in a code span, in plain words, in a table) is
// followed as a link is: one place opens beside the page at its line, several are a list, and one that leads nowhere stays
// the text it is and says so when asked. The mark moves nothing on the page and is in no copy of it. Booted on the shipped
// skeleton over the memory shell; where a name leads is names/follow.test.ts's.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { holdMount, inFreshPage, skip, until, withApp } from './support/kit.mjs';
import { bootTwoPanes } from './support/two-pane.mjs';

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

test('a click, a Mod+click on one with a line, opens it beside at its place, and the page keeps its place and the keyboard', () =>
  withApp({ files, open: [DOC] }, async (page, app) => {
    await marked(app);
    await name(page, 'src/app.ts:212').click({ modifiers: ['ControlOrMeta'] });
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
    await name(page, 'plan.md#rollback').focus();
    await page.evaluate(() => {
      const { selection } = window.__marxyHandle;
      const { selectAt } = selection;
      window.__asked = 0;
      selection.selectAt = (...args) => { window.__asked++; return selectAt.apply(selection, args); };
    });
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await opened(app, [DOC, '/r/docs/plan.md']);
    await app.until(() => window.__marxyHandle.panes().panes[1].view.scroller.scrollTop > 100);
    await app.scrollSettled();
    assert.equal(await page.evaluate(() => window.__asked), 1, 'followed once');
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-verb-menu')), null, 'and opens no menu');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'plan.md#rollback', 'the keyboard is where it was');
    await page.keyboard.press('Shift+F10');
    await app.present('.marxy-verb-menu');
    assert.equal((await menu(page)).head, 'plan.md');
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

const PARAGRAPHS = 1500;
const LAST = 'The last one is in src/app.ts:212 and in docs/plan.md.';
const LONG = `# Long\n\n${Array.from({ length: PARAGRAPHS }, (_, i) => `Paragraph ${i} is about src/app.ts:${(i % 300) + 1} and what docs/plan.md says of it, at a length that fills a line.`).join('\n\n')}\n\n${LAST}\n`;

// A page is held part-drawn, as its reader has it for a moment: the names in what is still to come are not told, which on a
// long page is all but the first screens, and each is told as its block goes on the page.
for (const path of ['/r/long.md', '/r/long.txt']) {
  test(`a long page's names are told as its blocks go on it, and followed as ever: ${path.split('.').pop()}`, () =>
    inFreshPage({}, async (page) => {
      await holdMount(page);
      await bootTwoPanes(page, { files: { ...files, [path]: LONG }, open: [path] });
      const names = () => page.evaluate(async (s) => {
        const { pendingBlocks, stillArriving } = await import('/src/render/progressive.ts');
        const doc = document.getElementById('doc');
        while (stillArriving(doc)) await new Promise((r) => setTimeout(r, 20));
        const waiting = pendingBlocks(doc);
        return { drawn: [...document.querySelectorAll(s)].map((e) => e.textContent), paragraphs: document.querySelectorAll('#doc p').length, waiting: waiting?.childElementCount ?? 0, told: waiting?.querySelectorAll('[data-marxy-name]').length ?? 0 };
      }, NAMES);
      const first = await names();
      assert.ok(first.waiting > 20, `${first.waiting} blocks are still to come`);
      assert.equal(first.told, 0, 'no name is told in a block that is still to come');
      assert.ok(first.paragraphs > 5 && first.paragraphs < PARAGRAPHS);
      assert.equal(first.drawn.length, 2 * first.paragraphs, 'every name on the page is told');
      if (path.endsWith('.md')) {
        // The last paragraph is changed on disk while it is still to come: the blocks put in its place are told once.
        await page.evaluate(([path, text]) => {
          const { shell } = window.__marxyHandle;
          return shell.writeFileAtomic(path, new TextEncoder().encode(text)).then(() => shell.emit?.([{ kind: 'modified', path }]));
        }, [path, LONG.replace(LAST, `${LAST} So it is.`)]);
        await until(page, async () => {
          const { pendingBlocks } = await import('/src/render/progressive.ts');
          return /So it is\.\s*$/.test(pendingBlocks(document.getElementById('doc'))?.textContent ?? '');
        });
      }
      await page.evaluate((n) => window.__marxyHandle.panes().panes[0].view.mountThrough(n), LONG.length - 5);
      const whole = await names();
      assert.equal(whole.waiting, 0);
      assert.equal(whole.drawn.length, 2 * (PARAGRAPHS + 1));
      assert.deepEqual(whole.drawn.slice(-4), [`src/app.ts:${((PARAGRAPHS - 1) % 300) + 1}`, 'docs/plan.md', 'src/app.ts:212', 'docs/plan.md']);
      await page.evaluate((s) => { window.__holdMount = false; [...document.querySelectorAll(s)].at(-1).scrollIntoView({ block: 'center' }); }, NAMES);
      const last = page.locator(NAMES).nth(whole.drawn.length - 2);
      await until(page, (s) => [...document.querySelectorAll(s)].at(-2).getAttribute('data-marxy-name') === 'one', NAMES);
      await last.click({ modifiers: ['ControlOrMeta'] });
      await until(page, () => window.__marxyHandle.panes().panes[1]?.path() === '/r/src/app.ts');
    }));
}

test('telling a block’s names twice tells them once, keeps their answers, and takes no part of a longer word for one', () =>
  withApp({ files, open: [DOC] }, async (page) => {
    const got = await page.evaluate(async () => {
      const { tellNames } = await import('/src/names/written.ts');
      const { mountProgressively } = await import('/src/render/progressive.ts');
      const { guardLongRuns } = await import('/src/render/long-runs.ts');
      const { markFindings } = await import('/src/render/findings.ts');
      // A list with no space in it, long enough for two breaks: the first falls inside `src/long.ts`.
      const word = `lib/bb.ts,${'x,'.repeat(2041)}src/long.ts,${'y,'.repeat(2100)}`;
      const holder = document.createElement('div');
      const cell = 'src/app-one.ts:12 and `docs/plan-b.md`, but ada@a.org/some-long/plan-c.md is no name'.replace(/`([^`]+)`/, '<code>$1</code>');
      mountProgressively(holder, `<p>In src/app.ts, <code>docs/plan.md</code></p><table><tr><td>${cell}</td></tr></table><p>${word} and then src/c.ts</p>`, { thresholdBytes: Infinity });
      const text = holder.textContent;
      const enter = () => { tellNames(holder); markFindings(holder); };
      guardLongRuns(holder);
      enter();
      const first = [...holder.querySelectorAll('[data-marxy-name]')].map((e) => e.textContent);
      holder.querySelector('[data-marxy-name]').setAttribute('data-marxy-name', 'one');
      holder.querySelector('code').setAttribute('data-marxy-name', 'several');
      const html = holder.innerHTML;
      enter();
      return { first, same: holder.innerHTML === html, text: holder.textContent === text, breaks: holder.querySelectorAll('.marxy-long-run wbr').length };
    });
    assert.equal(got.breaks, 2, 'the long word is cut');
    assert.deepEqual(got.first, ['src/app.ts', 'docs/plan.md', 'src/app-one.ts:12', 'docs/plan-b.md', 'lib/bb.ts', 'src/c.ts']);
    assert.ok(got.same, 'the second telling changes nothing');
    assert.ok(got.text, 'and no character');
  }));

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

/** What each paragraph of `FAR` names, one of them a path long enough to be cut at a line's end if it is told once the line is set. */
const FAR_COUNT = 5000;
const FAR_NAMES = (i) => [`src/a-long-folder-of-parts/and-one-more/app-${i}.ts:${(i % 300) + 1}`, 'docs/plan.md', 'src/app.ts:212'];
const FAR_TEXT = Array.from({ length: FAR_COUNT }, (_, i) => `Paragraph ${i} of the page says at some length what ${FAR_NAMES(i)[0]} is for, and what docs/plan.md says of it, before it ends in \`src/app.ts:212\` once more.`);
const FAR = { '/r/far.md': `# Far\n\n${FAR_TEXT.join('\n\n')}\n`, '/r/list.md': `# Far\n\n${FAR_TEXT.map((t) => `- ${t}`).join('\n')}\n` };
const FAR_WANT = Array.from({ length: FAR_COUNT }, (_, i) => FAR_NAMES(i)).flat();

// The rest of the page is held back, so what is counted is what the jump put in.
const atFar = (path, fn) =>
  inFreshPage({}, async (page) => {
    await holdMount(page);
    await bootTwoPanes(page, { files: { ...files, ...FAR }, open: [path] });
    await page.evaluate(async () => {
      const { pendingBlocks, stillArriving } = await import('/src/render/progressive.ts');
      const doc = document.getElementById('doc');
      while (stillArriving(doc) || doc.textContent.length + (pendingBlocks(doc)?.textContent.length ?? 0) < 700_000) await new Promise((r) => setTimeout(r, 20));
    });
    await fn(page);
  });
/** Of the page's paragraphs or items: which have a name told, and those whose names are not the three written there. */
const toldIn = (page, what) =>
  page.evaluate(([what, want]) => {
    const out = { of: 0, told: 0, wrong: [] };
    for (const [i, el] of [...document.querySelectorAll(`#doc ${what}`)].entries()) {
      out.of++;
      const names = [...el.querySelectorAll('[data-marxy-name]')].map((e) => e.textContent);
      if (names.length > 0) out.told++;
      if (names.length > 0 && names.join() !== want.slice(3 * i, 3 * i + 3).join()) out.wrong.push([i, ...names]);
    }
    return out;
  }, [what, FAR_WANT]);

test('a page opened far down has the names near that place at once, and any other when it comes near, whole', () =>
  atFar('/r/far.md', async (page) => {
    const now = await page.evaluate(([s, end]) => {
      const { view } = window.__marxyHandle.panes().panes[0];
      view.mountThrough(end);
      const told = [...document.querySelectorAll('#doc p')].map((p) => p.querySelectorAll('[data-marxy-name]').length);
      // Back up the page: the paragraphs there have their lines set as they come near.
      document.querySelectorAll('#doc p')[1000].scrollIntoView();
      return { paragraphs: told.length, middle: told[1000], last: told.at(-1), all: document.querySelectorAll(s).length };
    }, [NAMES, FAR['/r/far.md'].length - 5]);
    assert.deepEqual([now.paragraphs, now.last], [FAR_COUNT, 3], 'the page is in to its end, and the names there are told');
    assert.ok(now.middle === 0 && now.all < FAR_WANT.length / 2, `${now.all} names told in the task that put ${now.paragraphs} paragraphs in`);
    await until(page, () => document.querySelectorAll('#doc p')[1000].querySelectorAll('[data-marxy-name]').length === 3);
    await page.evaluate(() => { window.__holdMount = false; });
    await until(page, () => document.querySelectorAll('#doc p')[1001].querySelectorAll('[data-marxy-name="one"]').length === 2);
    await page.locator('#doc p').nth(1001).locator('[data-marxy-name="one"]').last().click({ modifiers: ['ControlOrMeta'] });
    await until(page, () => window.__marxyHandle.panes().panes[1]?.path() === '/r/src/app.ts');
    const { told, wrong } = await toldIn(page, 'p');
    assert.deepEqual(wrong, [], 'no name is told in part, or twice');
    assert.ok(told > 100, `${told} paragraphs told`);
  }));

test('a page that is one long list is told an item at a time', () =>
  atFar('/r/list.md', async (page) => {
    const now = await toldIn(page, 'li');
    assert.ok(now.of === FAR_COUNT && now.told < 500, `${now.told} of ${now.of} items told as the page went up`);
    await page.evaluate(() => document.querySelectorAll('#doc li')[3000].scrollIntoView());
    await until(page, () => document.querySelectorAll('#doc li')[3000].querySelectorAll('[data-marxy-name="one"]').length === 2);
    assert.deepEqual((await toldIn(page, 'li')).wrong, []);
  }));

test('names told late leave the reader’s selection on its words, and which way it runs', () =>
  atFar('/r/far.md', async (page) => {
    const want = await page.evaluate((end) => {
      window.__marxyHandle.panes().panes[0].view.mountThrough(end);
      const p = (i) => document.querySelectorAll('#doc p')[i];
      // From inside a name of one paragraph up to inside a name of another, neither told yet.
      const [a, b] = [p(2012).firstChild, p(2009).firstChild];
      getSelection().setBaseAndExtent(a, a.data.indexOf('plan.md'), b, b.data.indexOf('parts'));
      return { words: getSelection().toString(), told: p(2012).querySelectorAll('[data-marxy-name]').length };
    }, FAR['/r/far.md'].length - 5);
    assert.equal(want.told, 0);
    assert.ok(want.words.startsWith('parts/') && want.words.endsWith('docs/'), want.words);
    await page.evaluate(() => document.querySelectorAll('#doc p')[2010].scrollIntoView());
    await until(page, () => [2009, 2012].every((i) => document.querySelectorAll('#doc p')[i].querySelectorAll('[data-marxy-name]').length === 3));
    const got = await page.evaluate(() => {
      const sel = getSelection();
      const at = document.createRange();
      at.setStart(sel.anchorNode, sel.anchorOffset);
      return { words: sel.toString(), backwards: at.comparePoint(sel.focusNode, sel.focusOffset) < 0 };
    });
    assert.deepEqual(got, { words: want.words, backwards: true });
  }));

test('Find lands on a name that is told only as it lands, and keeps the match', () =>
  atFar('/r/far.md', async (page) => {
    await page.evaluate((end) => window.__marxyHandle.panes().panes[0].view.mountThrough(end), FAR['/r/far.md'].length - 5);
    const words = `what ${FAR_NAMES(2010)[0]} is for`;
    await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+f`);
    await until(page, () => document.querySelector('.marxy-find input') !== null);
    await page.keyboard.type(words);
    await until(page, () => document.querySelector('.marxy-find-count')?.textContent === '1 of 1');
    await until(page, () => document.querySelectorAll('#doc p')[2010].querySelectorAll('[data-marxy-name]').length === 3);
    await until(page, (w) => {
      const p = document.querySelectorAll('#doc p')[2010].getBoundingClientRect();
      const found = window.CSS?.highlights ? [...(CSS.highlights.get('marxy-find-current') ?? [])].map((r) => r.toString().replace(/\s+/g, ' ')) : [w];
      return p.top > 0 && p.bottom < innerHeight && found.length === 1 && found[0] === w;
    }, words);
  }));

test('a report’s tables have their names told before they are cut into pieces, however far away', () =>
  withApp({ files, open: [DOC] }, async (page) => {
    const got = await page.evaluate(async () => {
      const { createPageMarks } = await import('/src/view/page-marks.ts');
      const { mountProgressively } = await import('/src/render/progressive.ts');
      const host = document.createElement('div');
      let kind = 'report';
      let sets = 0;
      const marks = createPageMarks(host, () => kind, () => true, async () => void sets++, () => undefined);
      const put = (html) => {
        const alone = document.createDocumentFragment();
        const holder = document.createElement('div');
        mountProgressively(holder, html, { thresholdBytes: Infinity });
        alone.append(...holder.childNodes);
        marks.entering(alone, true);
        host.append(alone);
      };
      const table = '<table><tr><td>src/app-one.ts:12</td></tr></table>';
      const names = () => [...host.querySelectorAll('[data-marxy-name]')].map((e) => `${e.textContent} ${e.querySelectorAll('.marxy-name').length}`);
      put(table);
      put('<p>In docs/plan.md.</p>');
      const out = { first: names() };
      marks.late.before([host.querySelector('p')]);
      out.then = names();
      // A page that turns out to be a report while a table of it is still to be told.
      host.replaceChildren();
      kind = null;
      put(table);
      out.none = names();
      kind = 'report';
      await marks.kindChanged();
      out.changed = names();
      return { ...out, sets };
    });
    assert.deepEqual(got, { first: ['src/app-one.ts:12 2'], then: ['src/app-one.ts:12 2', 'docs/plan.md 0'], none: [], changed: ['src/app-one.ts:12 2'], sets: 1 });
  }));

// Rows and lines are made again each time they come back to the screen. Each is a file of more than the screens it draws.
const LOG_LINES = 70_000;
const LINES = Array.from({ length: LOG_LINES }, (_, i) => `2026-12-24T09:00:00Z ERROR src/app.ts:${(i % 300) + 1} failed, see docs/plan.md and src/lost${i}.ts`);
const WINDOWED = {
  '/r/build.log': { text: `${LINES.join('\n')}\n`, row: '.marxy-lines-row' },
  '/r/runs.csv': { text: `run,where,also\n${Array.from({ length: 9000 }, (_, i) => `${i},src/app.ts:${(i % 300) + 1},docs/plan.md and src/lost${i}.ts`).join('\n')}\n`, row: '.marxy-reading-table tbody tr[data-marxy-s]' },
};
for (const [path, { text, row }] of Object.entries(WINDOWED)) {
  test(`a path in a row that scrolled away is a link each time it is back: ${path}`, () =>
    withApp({ files: { ...files, [path]: text }, open: [path] }, async (page, app) => {
      const first = row === '.marxy-lines-row' ? `${row}[data-marxy-s="0"]` : `${row}:has(td:first-child)[data-marxy-s="${'run,where,also\n'.length}"]`;
      const isMarked = (s) => [...document.querySelectorAll(`${s} [data-marxy-name]`)].map((e) => `${e.textContent} ${e.getAttribute('data-marxy-name')}`).join() === 'src/app.ts:1 one,docs/plan.md one,src/lost0.ts ';
      await app.until(isMarked, first);
      const scroll = (to) => page.evaluate((y) => { window.__marxyHandle.panes().panes[0].view.scroller.scrollTop = y; }, to);
      for (let back = 0; back < 3; back++) {
        await scroll(90_000 + back * 9_000);
        await app.absent(first);
        await app.until((s) => document.querySelector(`${s} [data-marxy-name="one"]`), row);
        await page.evaluate(([s, body]) => {
          window.__drawn = null;
          new MutationObserver((_, self) => {
            const el = document.querySelector(s);
            if (el === null) return;
            self.disconnect();
            window.__drawn = el.querySelectorAll('[data-marxy-name="one"][role="link"]').length;
          }).observe(document.querySelector(body), { childList: true });
        }, [first, row === '.marxy-lines-row' ? '[data-marxy-lines]' : '.marxy-reading-table tbody']);
        await scroll(0);
        await app.until(() => window.__drawn !== null);
        assert.equal(await page.evaluate(() => window.__drawn), 2, 'marked in the task that draws it');
      }
      const held = await page.evaluate(() => document.querySelectorAll('#doc [data-marxy-name]').length);
      assert.ok(held < 900, `${held} names on the page, of ${text.split('\n').length} rows`);
      // A file that comes is a link in the rows on the page, and in those drawn again.
      await page.evaluate(async () => {
        await window.__marxyHandle.shell.writeFileAtomic('/r/src/lost0.ts', new TextEncoder().encode('x\n'));
        window.__marxyHandle.index.applyEvents([{ kind: 'created', path: '/r/src/lost0.ts' }]);
      });
      await app.until((s) => document.querySelectorAll(`${s} [data-marxy-name="one"]`).length === 3, first);
      await page.locator(`${first} [data-marxy-name="one"]`).first().click();
      await opened(app, [path, '/r/src/app.ts']);
      // The page is half as wide now and draws its rows again. Its top is brought back here and not by the click: a scroll
      // seen after the menu is up closes it.
      await scroll(0);
      await app.until((s) => {
        const row = document.querySelector(s);
        window.__frames = row !== null && row === window.__row ? window.__frames + 1 : 0;
        window.__row = row;
        return window.__frames > 10;
      }, first);
      await page.locator(`${first} [data-marxy-name="one"]`).nth(1).click({ button: 'right' });
      await app.present('.marxy-verb-menu');
      assert.equal((await menu(page)).head, 'docs/plan.md');
    }));
}

test('a table drawn whole and then sorted keeps its names, and asks only for those near the screen', () => {
  const rows = Array.from({ length: 1500 }, (_, i) => `${i},src/app.ts:${(i % 300) + 1}`);
  return withApp({ files: { ...files, '/r/some.csv': `run,where\n${rows.join('\n')}\n` }, open: ['/r/some.csv'] }, async (page, app) => {
    const at = (n) => app.until((n) => { const tr = [...document.querySelectorAll('.marxy-reading-table tbody tr[data-marxy-s]')].at(n); return tr?.querySelector('[data-marxy-name="one"]')?.textContent; }, n).then(() => page.evaluate((n) => [...document.querySelectorAll('.marxy-reading-table tbody tr[data-marxy-s]')].at(n).cells[0].textContent, n));
    assert.equal(await at(0), '0');
    await page.locator('.marxy-reading-table thead th').first().click();
    await app.until(() => document.querySelector('.marxy-reading-table tbody tr[data-marxy-s]').cells[0].textContent === '1499');
    assert.equal(await at(0), '1499');
    const count = await page.evaluate(() => [document.querySelectorAll('#doc [data-marxy-name]').length, document.querySelectorAll('#doc [data-marxy-name="one"]').length]);
    assert.ok(count[0] === 1500 && count[1] < 400, count.join());
    await page.evaluate(() => { const { scroller } = window.__marxyHandle.panes().panes[0].view; scroller.scrollTop = scroller.scrollHeight; });
    assert.equal(await at(-1), '0');
  });
});

test('a table drawn whole with long cells, and the names in its head, are marked as any other', () => {
  const rows = Array.from({ length: 900 }, (_, i) => `${i},src/app.ts:${(i % 300) + 1},${'words of the day '.repeat(18)}`);
  return withApp({ files: { ...files, '/r/long.csv': `run,src/app.ts,docs/plan.md\n${rows.join('\n')}\n` }, open: ['/r/long.csv'] }, async (page, app) => {
    const row = (n) => app.until((n) => [...document.querySelectorAll('.marxy-reading-table tbody tr[data-marxy-s]')].at(n)?.querySelector('[data-marxy-name="one"]')?.textContent, n);
    assert.equal(await row(0), 'src/app.ts:1');
    await app.until(() => document.querySelectorAll('.marxy-reading-table thead [data-marxy-name="one"]').length === 2);
    const told = await page.evaluate(() => document.querySelectorAll('#doc tbody [data-marxy-name]').length);
    assert.ok(told < 600, `${told} names told, of 900 rows`);
    await page.evaluate(() => { const { scroller } = window.__marxyHandle.panes().panes[0].view; scroller.scrollTop = scroller.scrollHeight; });
    assert.equal(await row(-1), 'src/app.ts:300');
  });
});
