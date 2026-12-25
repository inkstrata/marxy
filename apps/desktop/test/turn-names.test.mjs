// A name in a session's turn, and in a line of a big file read as Lines, is followed as one on a page is: it opens beside
// at its line, by a click or from the keyboard, with a file's menu. A session's names are read from the folder its own lines
// say it was working in, when that is one of the reader's places. Only what is near the screen is asked about, and what is
// found, copied and drawn is the text alone. Booted on the shipped skeleton over the memory shell; where a name leads is
// names/follow.test.ts's.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const code = Array.from({ length: 300 }, (_, i) => `export const n${i + 1} = ${i + 1};`).join('\n') + '\n';
const SESSION = '/logs/p/0b1c.jsonl';
const project = {
  '/r/.git/HEAD': 'ref: refs/heads/main\n',
  '/r/src/app.ts': code,
  '/r/pkg/src/app.ts': code,
  '/r/docs/plan.md': '# Plan\n\nOne line.\n',
  '/r/a/index.ts': code,
  '/r/b/index.ts': code,
  // The index leaves `dist` out.
  '/r/dist/app.js': code,
  '/logs/p/notes.md': '# Notes\n',
};
const said = (role, cwd, content) => JSON.stringify({ type: role, ...(cwd === null ? {} : { cwd }), message: { role, content } });
const text = (t) => [{ type: 'text', text: t }];
const session = (cwd) => [
  said('user', cwd, 'Why does src/app.ts:40 fail?\nSee docs/plan.md and /r/src/app.ts:7 too.'),
  said('assistant', cwd, [...text('The fault is in `src/app.ts:212`, and `index.ts` hides it. `gone.ts:3` and `dist/app.js:3` are no help.\n\n```\nsrc/app.ts\n```\n\nSee [the plan](docs/plan.md).'), { type: 'tool_use', id: 't1', name: 'Read', input: { file_path: '/r/src/app.ts' } }, { type: 'thinking', thinking: 'Perhaps docs/plan.md:3 says.' }]),
  said('user', cwd, [{ type: 'tool_result', tool_use_id: 't1', content: 'src/app.ts' }]),
  said('assistant', cwd === null ? null : `${cwd}/pkg`, text('In the package it is src/app.ts:100.')),
].join('\n') + '\n';

const NAMES = '#doc [data-marxy-name]';
const marks = (page) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => [e.textContent, e.getAttribute('data-marxy-name')]), NAMES);
const name = (page, t, nth = 0) => page.locator(NAMES, { hasText: t }).nth(nth);
const opened = (app, want) => app.until((w) => JSON.stringify(window.__marxyHandle.panes().panes.map((p) => p.path())) === w, JSON.stringify(want));
const lineAt = (page, slot) =>
  page.evaluate((s) => {
    const view = window.__marxyHandle.panes().panes[s].view;
    const { bytes } = view.store().snapshot().buffer;
    return new TextDecoder().decode(bytes.subarray(0, view.position().byteOffset)).split('\n').length;
  }, slot);
const nearLine = async (page, app, want) => {
  await app.until(() => window.__marxyHandle.panes().panes[1].view.scroller.scrollTop > 200);
  await app.scrollSettled();
  const line = await lineAt(page, 1);
  assert.ok(Math.abs(line - want) < 15, `at line ${line}, not ${want}`);
};
const menu = (page) => page.evaluate(() => ({ head: document.querySelector('.marxy-verb-menu')?.getAttribute('aria-label'), rows: [...document.querySelectorAll('.marxy-verb-menu-item')].map((e) => e.querySelector('.marxy-verb-menu-title')?.textContent ?? e.textContent) }));
/** The app on `path`, in a window that holds a session and a second column, with `/r` one of the reader's places unless `place` is false. */
const over = (path, body, fn, { place = true, ...more } = {}) =>
  withApp({ files: { ...project, [path]: body }, open: [path], viewport: { width: 1800, height: 900 }, ...more }, async (page, app) => {
    if (place) await page.evaluate(() => window.__marxyHandle.index.ensureRoot('/r', { recent: true }));
    await fn(page, app);
  });
const copied = (page) => page.evaluate(() => {
  const data = new DataTransfer();
  document.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true }));
  return data.getData('text/plain');
});
const marked = (app, n) => app.until(([s, n]) => document.querySelectorAll(`${s}:not([data-marxy-name=""])`).length === n, [NAMES, n]);

test('the names in a session’s turns lead where its own folder says, and the rest is text', () =>
  over(SESSION, session('/r'), async (page, app) => {
    await marked(app, 6);
    assert.deepEqual(await marks(page), [
      ['src/app.ts:40', 'one'], ['docs/plan.md', 'one'], ['/r/src/app.ts:7', 'one'],
      ['src/app.ts:212', 'one'], ['index.ts', 'several'], ['gone.ts:3', ''], ['dist/app.js:3', ''], ['src/app.ts:100', 'one'],
    ], 'none in a block of code, a link or a fold’s button');
    assert.equal(await name(page, 'src/app.ts:212').getAttribute('title'), 'src/app.ts · line 212');
    assert.equal(await name(page, 'src/app.ts:100').getAttribute('title'), 'pkg/src/app.ts · line 100', 'the session had moved to another folder by then');
    // A click opens it beside at its line, and the session keeps its place and the keyboard.
    await name(page, 'src/app.ts:212').click();
    await opened(app, [SESSION, '/r/src/app.ts']);
    await nearLine(page, app, 212);
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().focused.slot), 0);
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-turn-selected')), null, 'and no turn is selected');
    // A thought unfolded says its names too.
    await page.locator('.marxy-thinking > button').click();
    await app.until(() => document.querySelector('.marxy-thinking [data-marxy-name="one"]')?.textContent === 'docs/plan.md:3');
  }));

test('a name in a turn is followed from the keyboard, and has a file’s menu, not the turn’s', () =>
  over(SESSION, session('/r'), async (page, app) => {
    await marked(app, 6);
    await name(page, 'src/app.ts:212').focus();
    await page.keyboard.press('Enter');
    await opened(app, [SESSION, '/r/src/app.ts']);
    await nearLine(page, app, 212);
    assert.equal(await page.evaluate(() => document.querySelector('.marxy-verb-menu')), null, 'and opens no menu');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'src/app.ts:212');
    await page.keyboard.press('Shift+F10');
    await app.present('.marxy-verb-menu');
    const plain = await menu(page);
    assert.equal(plain.head, 'src/app.ts');
    assert.equal(plain.rows[0], 'Go');
    assert.ok(plain.rows.some((r) => /Copy path/.test(r)) && !plain.rows.some((r) => /Copy turn/.test(r)), plain.rows.join(' | '));
    await page.keyboard.press('Escape');
    await app.absent('.marxy-verb-menu');
    await name(page, 'docs/plan.md').click({ button: 'right' });
    await app.present('.marxy-verb-menu');
    assert.equal((await menu(page)).head, 'docs/plan.md');
    await page.keyboard.press('Escape');
    await app.absent('.marxy-verb-menu');
    await page.locator('.marxy-turn h2').first().click({ button: 'right' });
    await app.present('.marxy-verb-menu');
    assert.ok((await menu(page)).rows.some((r) => /Copy turn/.test(r)), 'the turn’s own menu is where it was');
  }));

test('a session opens nothing in a folder it only claims: neither one that is no place of the reader’s, nor what the index leaves out', async () => {
  const go = async (page, app, text) => {
    await name(page, text).click({ button: 'right' });
    await app.present('.marxy-verb-menu');
    await page.keyboard.press('Enter');
    await app.until((w) => [...document.querySelectorAll('.marxy-notice-text')].some((e) => e.textContent.includes(`Nothing here is called ${w}`)), text.split(':')[0]);
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().panes.length), 1);
  };
  await over(SESSION, session('/r'), async (page, app) => {
    await marked(app, 6);
    await go(page, app, 'dist/app.js:3');
  });
  await over(SESSION, `${session('/r')}${said('assistant', '/r', text('Then notes.md.'))}\n`, async (page, app) => {
    // Without `/r` among the reader's places the names are read from beside the session, as any page's.
    await marked(app, 1);
    assert.deepEqual((await marks(page)).filter(([, how]) => how !== ''), [['notes.md', 'one']]);
    await go(page, app, 'src/app.ts:212');
    assert.ok(!(await page.evaluate(() => window.__marxyHandle.shell.calls.some((c) => String(c.args[0]).startsWith('/r/')))), 'and nothing in that folder is looked at');
  }, { place: false });
});

test('what is copied and found in a turn is its text', () =>
  over(SESSION, session('/r'), async (page, app) => {
    await marked(app, 6);
    await page.evaluate(() => getSelection().selectAllChildren(document.querySelector('.marxy-derived-plain')));
    await page.keyboard.press(`${app.mod}+c`);
    assert.equal((await copied(page)).trim().replace(/\s+/g, ' '), 'Why does src/app.ts:40 fail? See docs/plan.md and /r/src/app.ts:7 too.');
    await page.evaluate(() => getSelection().removeAllRanges());
    await page.keyboard.press(`${app.mod}+f`);
    await app.present('.marxy-find input');
    await page.keyboard.type('See docs/plan.md and');
    await app.until(() => document.querySelector('.marxy-find-count')?.textContent === '1 of 1');
  }));

test('in a session of 3,000 turns only the names near the screen are asked about, wherever it is read', () => {
  const lines = Array.from({ length: 1500 }, (_, i) => `${said('user', '/r', `Prompt ${i}: src/app.ts:${(i % 300) + 1}?`)}\n${said('assistant', '/r', text(`Reply ${i}: docs/plan.md, \`index.ts\` and src/lost${i}.ts.`))}`);
  return over(SESSION, `${lines.join('\n')}\n`, async (page, app) => {
    const count = () => page.evaluate(() => ({ all: document.querySelectorAll('#doc [data-marxy-name]').length, marked: document.querySelectorAll('#doc [data-marxy-name]:not([data-marxy-name=""])').length, said: document.querySelectorAll('#doc [data-marxy-cwd]').length }));
    await app.until(() => document.querySelectorAll('#doc [data-marxy-name]').length === 6000 && document.querySelector('#doc [data-marxy-name="one"]'));
    const top = await count();
    assert.ok(top.marked > 5 && top.marked < 200, `${top.marked} marked with the first screen shown`);
    assert.ok(top.said < 200, `and ${top.said} parts told their folder`);
    await page.evaluate(() => [...document.querySelectorAll('#doc .marxy-turn')].at(-1).scrollIntoView());
    await app.until(() => [...document.querySelectorAll('#doc .marxy-turn')].at(-1).querySelector('[data-marxy-name="one"]'));
    assert.ok((await count()).marked < 500, 'and not those between');
  });
});

test('the lines an agent goes on to write have their names marked, and a file that comes changes what is', () =>
  over(SESSION, session('/r'), async (page, app) => {
    await marked(app, 6);
    await page.evaluate(async ([path, more]) => {
      const { shell } = window.__marxyHandle;
      await shell.writeFileAtomic(path, new TextEncoder().encode(more));
      shell.emit?.([{ kind: 'modified', path }]);
    }, [SESSION, `${session('/r')}${said('user', '/r', 'And src/late.ts, with docs/plan.md:3?')}\n`]);
    await marked(app, 7);
    await page.evaluate(async () => {
      await window.__marxyHandle.shell.writeFileAtomic('/r/src/late.ts', new TextEncoder().encode('x\n'));
      window.__marxyHandle.index.applyEvents([{ kind: 'created', path: '/r/src/late.ts' }]);
    });
    await app.until(() => [...document.querySelectorAll('#doc [data-marxy-name="one"]')].some((e) => e.textContent === 'src/late.ts'));
  }));

test('in a big log read as lines a path opens beside at its line, however often its row scrolls by', () => {
  const log = '/r/build.log';
  const body = Array.from({ length: 70_000 }, (_, i) => `2026-12-24T09:00:00Z ERROR src/app.ts:${(i % 300) + 1} failed, see docs/plan.md and src/lost${i}.ts`).join('\n') + '\n';
  return over(log, body, async (page, app) => {
    await app.present('.marxy-lines-row');
    const top = '.marxy-lines-row[data-marxy-s="0"]';
    await app.until((s) => document.querySelectorAll(`${s} [data-marxy-name="one"]`).length === 2, top);
    assert.deepEqual((await marks(page)).slice(0, 3), [['src/app.ts:1', 'one'], ['docs/plan.md', 'one'], ['src/lost0.ts', '']]);
    // Away and back: the row is made again, and its names with it, marked as it is drawn.
    const scroll = (to) => page.evaluate((y) => { window.__marxyHandle.panes().panes[0].view.scroller.scrollTop = y; }, to);
    await scroll(400_000);
    await app.absent(top);
    await app.until(() => document.querySelector('#doc [data-marxy-name="one"]'));
    await page.evaluate((s) => {
      window.__blank = null;
      new MutationObserver((_, self) => {
        const row = document.querySelector(s);
        if (row === null) return;
        self.disconnect();
        window.__blank = row.querySelectorAll('[data-marxy-name="one"]').length;
      }).observe(document.querySelector('[data-marxy-lines]'), { childList: true });
    }, top);
    await scroll(0);
    await app.until(() => window.__blank !== null);
    assert.equal(await page.evaluate(() => window.__blank), 2, 'marked in the task that drew it');
    const row = page.locator('.marxy-lines-row').nth(9);
    await row.locator('[data-marxy-name="one"]').first().focus();
    await page.keyboard.press('Enter');
    await opened(app, [log, '/r/src/app.ts']);
    await app.until(() => document.activeElement?.textContent === 'src/app.ts:10', undefined);
    await row.locator('[data-marxy-name="one"]').nth(1).click();
    await opened(app, [log, '/r/docs/plan.md']);
    await row.locator('[data-marxy-name="one"]').first().click({ button: 'right' });
    await app.present('.marxy-verb-menu');
    assert.equal((await menu(page)).head, 'src/app.ts');
  });
});

test('a path in a log line is one name whatever colours cut it, and what is copied and found is the line’s', () => {
  const log = '/r/colours.log';
  const [E, red, off] = ['\x1b', '\x1b[1;31m', '\x1b[0m'];
  const lines = [
    `see src/${red}other${off}/app.ts now`,
    `open src/${red}app${off}.ts`,
    // A search tool's own: the file, the colon and the line, each in its colour.
    `${E}[35msrc/app.ts${off}${E}[36m:${off}${E}[32m212${off}${E}[36m:${off}const ${red}app${off}.ts`,
    `é src/${red}app.ts:40 docs/plan.md, a${off}/index.ts`,
    `${red}src/app.ts${off} and ${red}no${off}thing/here`,
    `2026-12-24T09:00:00Z ${red}ERROR${off} src/app.ts:7`,
    'src/app.ts:9:const n = 1;',
  ];
  const body = `${lines.join('\n')}\n${'2026-12-24T09:00:00Z INFO nothing to say in this line at all\n'.repeat(90_000)}`;
  // Each piece of the cut path is a name of something else.
  const files = { ...project, '/r/app.ts': code, '/r/other/app.ts': code, '/r/src/other/app.ts': code, [log]: body };
  return over(log, body, async (page, app) => {
    await app.present('.marxy-lines-row');
    const names = () => page.evaluate(async (s) => {
      const { nameIn } = await import('/src/names/written.ts');
      return [...document.querySelectorAll(s)].map((e) => [nameIn(e), e.getAttribute('data-marxy-name'), e.getAttribute('title')]);
    }, NAMES);
    await marked(app, 10);
    assert.deepEqual(await names(), [
      ['src/other/app.ts', 'one', 'src/other/app.ts'],
      ['src/app.ts', 'one', 'src/app.ts'],
      ['src/app.ts:212', 'one', 'src/app.ts · line 212'], ['app.ts', 'one', 'r/app.ts'],
      ['src/app.ts:40', 'one', 'src/app.ts · line 40'], ['docs/plan.md', 'one', 'docs/plan.md'], ['a/index.ts', 'one', 'a/index.ts'],
      ['src/app.ts', 'one', 'src/app.ts'], ['nothing/here', '', null],
      ['src/app.ts:7', 'one', 'src/app.ts · line 7'],
      ['src/app.ts:9', 'one', 'src/app.ts · line 9'],
    ]);
    // The rows hold the file's text, sequences and all, and each piece that was cut says the bytes it holds.
    assert.deepEqual(await page.evaluate(async (path) => {
      const bytes = await window.__marxyHandle.shell.readFile(path);
      const plain = (el) => {
        const copy = el.cloneNode(true);
        for (const g of copy.querySelectorAll('.marxy-invisible-glyph')) g.remove();
        return copy.textContent;
      };
      const rows = [...document.querySelectorAll('.marxy-lines-text')].slice(0, 7);
      return {
        rows: rows.map(plain),
        wrong: rows.flatMap((r) => [...r.querySelectorAll('[data-marxy-s]')]).filter((e) => new TextDecoder().decode(bytes.subarray(+e.dataset.marxyS, +e.dataset.marxyE)) !== plain(e)).map(plain),
      };
    }, log), { rows: lines, wrong: [] });
    const selected = await page.evaluate(() => {
      const sel = getSelection();
      sel.selectAllChildren(document.querySelector('.marxy-lines-text'));
      const text = sel.toString();
      sel.removeAllRanges();
      return text;
    });
    assert.equal(selected, lines[0].replaceAll(E, ''));
    const matched = page.locator(NAMES).nth(2);
    await matched.click();
    await opened(app, [log, '/r/src/app.ts']);
    await nearLine(page, app, 212);
    await page.locator(NAMES).first().click({ button: 'right' });
    await app.present('.marxy-verb-menu');
    assert.equal((await menu(page)).head, 'src/other/app.ts');
    await page.keyboard.press('Escape');
    await app.absent('.marxy-verb-menu');
    await page.locator(NAMES).first().focus();
    await page.keyboard.press('Enter');
    await opened(app, [log, '/r/src/other/app.ts']);
    await app.scrollSettled();
    await page.keyboard.press(`${app.mod}+f`);
    await app.present('.marxy-find input');
    await page.keyboard.type('open src/');
    await app.until(() => document.querySelector('.marxy-find-count')?.textContent === '1 of 1');
  }, { files });
});
