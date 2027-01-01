// What another program changed while the file was open, as the reader meets it, in WebKit over the memory shell: the word
// in the head, the key that marks the changes where they stand and walks through them, and the page of two sides. The
// page never moves by itself, nothing is written, and a rewrite never hides the one before it.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip } from './support/frame.mjs';
import { elapsed, openBrowser } from './support/kit.mjs';
import { bootTwoPanes } from './support/two-pane.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const PLAN = '/r/plan.md';
const paragraph = (i, words = 'as it was, with enough said here that the page is a long one to scroll') => `Paragraph ${i} ${words}.`;
const plan = (changes = {}) => `# Plan\n\n${Array.from({ length: 80 }, (_, i) => changes[i] ?? paragraph(i)).filter((t) => t !== '').join('\n\n')}\n`;

async function withApp(files, fn, { open = [PLAN], viewport = { width: 1200, height: 800 }, ...context } = {}) {
  const browser = await openBrowser();
  try {
    const page = await (await browser.newContext({ viewport, ...context })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.stack));
    await bootTwoPanes(page, { files, open, guard: true, full: true });
    await page.waitForSelector('[data-marxy-head="0"]');
    await fn(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

const CHIP = (slot = 0) => `[data-marxy-head="${slot}"] [data-marxy-chip="changed"]:not([hidden])`;
const chip = (page, slot = 0) => page.evaluate((s) => document.querySelector(`${s} > span`)?.textContent ?? null, CHIP(slot));
const chipSays = (page, text, slot = 0) => page.waitForFunction(([s, t]) => document.querySelector(`${s} > span`)?.textContent === t, [CHIP(slot), text]);
const noChip = (page) => page.waitForFunction((s) => document.querySelector(s) === null, CHIP());
const outside = (page, path, text) => page.evaluate(([p, t]) => window.__outside(p, t), [path, text]);
/** The page shows the file as another program left it. */
const shows = (page, text, slot = 0) =>
  page.waitForFunction(([s, t]) => new TextDecoder().decode(window.__marxyHandle.panes().panes[s].content.store().snapshot().buffer.bytes) === t, [slot, text]);
const rewrite = async (page, path, text) => {
  await outside(page, path, text);
  await shows(page, text);
};
/** The bars, each as its kind and the text of the block it stands beside. */
const marks = (page, slot = 0) =>
  page.evaluate((slot) => {
    const { host, article } = window.__marxyHandle.panes().panes[slot];
    return [...host.querySelectorAll('.marxy-since-mark')].map((m) => {
      const box = m.getBoundingClientRect();
      const y = box.top + Math.max(box.height, 24) / 2;
      const el = [...article.querySelectorAll('p,li,tr,.marxy-line')].find((e) => { const r = e.getBoundingClientRect(); return r.top <= y && r.bottom >= y; });
      return `${m.getAttribute('data-marxy-since')}${m.hasAttribute('data-marxy-since-at') ? '*' : ''} ${el?.textContent.replace(/\s+/g, ' ').trim().slice(0, 12).trim() ?? '?'}`;
    });
  }, slot);
/** The bars become `want`: they are drawn on the frame after the key. */
const marksAre = async (page, want, slot = 0) => {
  let now = await marks(page, slot);
  for (let i = 0; i < 100 && now.join() !== want.join(); i++) {
    await elapsed(page, 50);
    now = await marks(page, slot);
  }
  assert.deepEqual(now, want);
};
const cursor = (page) => page.evaluate(() => document.querySelector('.marxy-cursor')?.textContent.trim().slice(0, 12) ?? null);
const written = (page) => page.evaluate(() => window.__appWrites.map((w) => w.path).filter((p) => p.startsWith('/r/')));
const inView = (page, text) =>
  page.waitForFunction((t) => {
    const el = [...document.querySelectorAll('.marxy-article p')].find((p) => p.textContent.startsWith(t));
    const r = el?.getBoundingClientRect();
    return r !== undefined && r.top > 60 && r.bottom < innerHeight;
  }, text);

test('two rewrites in a row by another program, one key, and the changes of both are marked', () =>
  withApp({ [PLAN]: plan() }, async (page) => {
    assert.equal(await chip(page), null);
    await rewrite(page, PLAN, plan({ 2: 'Second, by the first.' }));
    await rewrite(page, PLAN, plan({ 2: 'Second, by the first.', 4: 'Fourth, by the next.' }));
    await chipSays(page, 'Changed · 2 places');
    assert.deepEqual(await marks(page), [], 'nothing is marked until it is asked for');
    await page.keyboard.press('w');
    await marksAre(page, ['changed* Second, by t', 'changed Fourth, by t']);
    assert.equal(await chip(page), 'Changed · 1 of 2');
    assert.equal(await cursor(page), 'Second, by t', 'the cursor is on it, for its verbs');
    await page.keyboard.press('w');
    await marksAre(page, ['changed Second, by t', 'changed* Fourth, by t']);
    await page.keyboard.press('w');
    await marksAre(page, []);
    assert.equal(await chip(page), null, 'seen, so the word is gone');
    // Asked again, they come back; Escape puts them away and leaves the cursor, a second one clears it.
    await page.keyboard.press('w');
    await chipSays(page, 'Changed · 1 of 2');
    await page.keyboard.press('Escape');
    await marksAre(page, []);
    assert.equal(await cursor(page), 'Second, by t');
    await page.keyboard.press('Escape');
    assert.equal(await cursor(page), null);
    assert.deepEqual(await written(page), []);
  }));

test('both keys are learnt where they are met: on the word, on the button beside it, and in the list of every shortcut', () =>
  withApp({ [PLAN]: plan() }, async (page) => {
    await rewrite(page, PLAN, plan({ 2: 'Second.' }));
    await chipSays(page, 'Changed · 1 place');
    const caps = () => page.evaluate(() => [...document.querySelectorAll('[data-marxy-head="0"] .marxy-head-chip:not([hidden]) > kbd')].filter((k) => k.getClientRects().length > 0).map((k) => k.textContent));
    assert.deepEqual(await caps(), ['w']);
    // Help's Keyboard shortcuts opens this list.
    await page.keyboard.press('ControlOrMeta+Shift+P');
    await page.fill('#marxy-palette .marxy-palette-query', 'changed on disk');
    for (const [id, key] of [['changed.next', 'W'], ['compare.since-reload', 'Shift+W']])
      await page.waitForFunction(([id, k]) => document.querySelector(`#marxy-palette [data-row-key="${id}"] .marxy-palette-key`)?.textContent.replace('⇧', 'Shift+') === k, [id, key]);
    await page.keyboard.press('Escape');
    // The closed list lets go of the keys a moment later in WebKit.
    await page.waitForFunction(() => !document.activeElement?.classList.contains('marxy-palette-query'));
    await page.keyboard.press('w');
    await chipSays(page, 'Changed · 1 of 1');
    assert.deepEqual(await caps(), ['w', 'W']);
  }));

test('in the middle of a long page nothing moves, and the walk goes to the change below first, then the one above', () =>
  withApp({ [PLAN]: plan() }, async (page) => {
    await page.evaluate(() => {
      const { view } = window.__marxyHandle.panes().focused;
      view.mountThrough(1e9);
      [...document.querySelectorAll('.marxy-article p')].find((p) => p.textContent.startsWith('Paragraph 40 ')).scrollIntoView({ block: 'center' });
    });
    const topOf40 = () => page.evaluate(() => Math.round([...document.querySelectorAll('.marxy-article p')].find((p) => p.textContent.startsWith('Paragraph 40 ')).getBoundingClientRect().top));
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.view.position().byteOffset > 2000);
    const was = await topOf40();
    await rewrite(page, PLAN, plan({ 3: `${'Above, and far longer than it was. '.repeat(12)}`.trim(), 70: 'Below the screen.' }));
    await chipSays(page, 'Changed · 2 places');
    assert.ok(Math.abs((await topOf40()) - was) <= 1, `the line being read stayed at ${was}: ${await topOf40()}`);
    await page.keyboard.press('w');
    await chipSays(page, 'Changed · 2 of 2');
    await inView(page, 'Below the screen.');
    await page.keyboard.press('w');
    await chipSays(page, 'Changed · 1 of 2');
    await inView(page, 'Above, and');
  }));

test('what was taken out is a tick where it stood, said in words, and a change on screen does not move the page', () =>
  withApp({ [PLAN]: plan() }, async (page) => {
    await rewrite(page, PLAN, plan({ 2: '' }));
    await chipSays(page, 'Changed · 1 place');
    await page.keyboard.press('w');
    await marksAre(page, ['removed* Paragraph 3']);
    assert.equal(await chip(page), 'Changed · 1 of 1 · 1 line taken out');
    assert.equal(await page.evaluate(() => scrollY), 0);
  }));

test('a log that grows says nothing, however often; begun again, it says so', () => {
  const LOG = '/r/app.log';
  const line = (i) => `2026-12-24T10:00:${String(i).padStart(2, '0')}Z INFO worker line ${i}\n`;
  const log = (n) => Array.from({ length: n }, (_, i) => line(i)).join('');
  return withApp({ [LOG]: log(20) }, async (page) => {
    for (const n of [21, 25, 40]) await rewrite(page, LOG, log(n));
    assert.equal(await page.evaluate((p) => window.__marxyHandle.panes().since.of(p), LOG), null);
    assert.equal(await chip(page), null);
    await page.keyboard.press('w');
    await page.waitForFunction(() => document.body.textContent.includes('Nothing has changed on disk since you opened this file'));
    await rewrite(page, LOG, `begun again\n${line(1)}`);
    await page.waitForSelector(CHIP());
  }, { open: [LOG] });
});

test('the reader’s own save is no outside change', () =>
  withApp({ [PLAN]: plan() }, async (page) => {
    await rewrite(page, PLAN, plan({ 2: 'Theirs.' }));
    await chipSays(page, 'Changed · 1 place');
    const offered = () =>
      page.evaluate(async () => {
        const { buildAppContext } = await import('/src/selection/bind.ts');
        const h = window.__marxyHandle;
        return h.commands().find((c) => c.id === 'compare.since-reload').when(buildAppContext(h));
      });
    assert.equal(await offered(), true);
    await page.evaluate(async () => {
      const store = window.__marxyHandle.document();
      await store.apply({ range: { start: 0, end: 0 }, replacement: 'Mine.\n\n', label: 'edit' });
      await store.save();
    });
    await noChip(page);
    assert.equal(await offered(), false);
  }));

test('the same file in two panes is marked in both, and only the focused one moves', () =>
  withApp({ [PLAN]: plan() }, async (page) => {
    const other = () => page.evaluate(() => window.__marxyHandle.panes().panes[1].host.scrollTop);
    await rewrite(page, PLAN, plan({ 2: 'Second.', 60: 'Sixtieth.' }));
    await chipSays(page, 'Changed · 2 places', 0);
    await chipSays(page, 'Changed · 2 places', 1);
    await page.evaluate(() => { const p = window.__marxyHandle.panes(); p.focus(p.panes[0]); });
    const was = await other();
    await page.click(CHIP(0));
    await chipSays(page, 'Changed · 1 of 2', 0);
    await chipSays(page, 'Changed · 1 of 2', 1);
    await page.waitForFunction(() => window.__marxyHandle.panes().panes.every((p) => p.host.querySelector('[data-marxy-since-at]')));
    await page.click(CHIP(0));
    await chipSays(page, 'Changed · 2 of 2', 0);
    await inView(page, 'Sixtieth.');
    assert.equal(await other(), was);
  }, { open: [PLAN, PLAN] }));

test('by touch: the word is a button that does what the key does, with both sides beside it, and it is said aloud once', () =>
  withApp({ [PLAN]: plan() }, async (page) => {
    const aloud = () => page.evaluate(() => document.querySelector('[data-marxy-head="0"] .marxy-since-spoken').textContent);
    await page.evaluate(() => {
      window.__aloud = [];
      const el = document.querySelector('[data-marxy-head="0"] .marxy-since-spoken');
      new MutationObserver(() => window.__aloud.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true });
    });
    await rewrite(page, PLAN, plan({ 2: 'Second.' }));
    await chipSays(page, 'Changed · 1 place');
    for (const n of [3, 4, 5]) await rewrite(page, PLAN, plan(Object.fromEntries(Array.from({ length: n - 1 }, (_, i) => [i + 2 + i, `New ${i}.`]))));
    await chipSays(page, 'Changed · 4 places');
    assert.deepEqual(await page.evaluate(() => window.__aloud), ['Another program changed this file. w shows where']);
    await page.tap(CHIP());
    await chipSays(page, 'Changed · 1 of 4');
    assert.equal(await aloud(), 'Change 1 of 4, changed');
    await page.tap('[data-marxy-head="0"] [data-marxy-chip="both-sides"]');
    await page.waitForFunction(() => window.__marxyHandle.currentPath().startsWith('untitled'));
    const text = await page.evaluate(() => new TextDecoder().decode(window.__marxyHandle.document().snapshot().buffer.bytes));
    assert.match(text, /The comparison you asked for: the file as you last saw it/);
    assert.ok(text.includes(`\n-${paragraph(2)}\n+New 0.\n`), text);
    assert.deepEqual(await written(page), []);
  }, { hasTouch: true }));

test('words cut from the end of a line, and a note written in the middle of the file, are marked where they show', () => {
  const page_ = ({ para = 'Keep this. And drop this.', item = 'one with a note', head = 'A long title', note = 'As it was.', last = 'Three.' } = {}) =>
    `# ${head}\n\n${para}\n\n- ${item}\n- two\n\nCalled here[^a].\n\n[^a]: ${note}\n\nTwo.\n\n${last}\n`;
  /** The element the current bar stands beside: its tag and how it begins. */
  const beside = (page) =>
    page.evaluate(() => {
      const y = document.querySelector('.marxy-since-mark[data-marxy-since-at]').getBoundingClientRect();
      const el = [...document.querySelectorAll('.marxy-article :is(h1, p, li)')].find((e) => Math.abs(e.getBoundingClientRect().top - y.top) < 2 && Math.abs(e.getBoundingClientRect().bottom - y.bottom) < 2);
      return el ? `${el.localName} ${el.textContent.trim().slice(0, 11)}` : null;
    });
  return withApp({ [PLAN]: page_() }, async (page) => {
    let now = {};
    for (const [change, want] of [[{ para: 'Keep this.' }, 'p Keep this.'], [{ item: 'one' }, 'li one'], [{ head: 'A long' }, 'h1 A long'], [{ last: 'Three new.' }, 'p Three new.'], [{ note: 'As it is.' }, 'li As it is.↩']]) {
      now = { ...now, ...change };
      await rewrite(page, PLAN, page_(now));
      await chipSays(page, 'Changed · 1 place');
      await page.keyboard.press('w');
      await page.waitForSelector('.marxy-since-mark[data-marxy-since-at]');
      assert.equal(await beside(page), want);
      await page.keyboard.press('w');
      await noChip(page);
    }
  });
});

test('a change the page draws nothing for says so', () =>
  withApp({ [PLAN]: '# Plan\n\n<!-- as it was -->\n\nThe end.\n' }, async (page) => {
    await rewrite(page, PLAN, '# Plan\n\n<!-- as it is -->\n\nThe end.\n');
    await chipSays(page, 'Changed · 1 place');
    await page.keyboard.press('w');
    await page.waitForFunction(() => document.body.textContent.includes('This change is in text the page does not show'));
  }));

test('changes staged into a file no pane shows, and saved from there, are no outside change on the way back', () =>
  withApp({ [PLAN]: plan(), '/r/other.md': '# Other\n' }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.open('/r/other.md'));
    await page.waitForFunction(() => window.__marxyHandle.currentPath() === '/r/other.md');
    await page.evaluate(async (path) => {
      const { storeToStage, saveHeld } = await import('/src/left/held.ts');
      const store = await storeToStage(window.__marxyHandle, path);
      await store.apply({ range: { start: 0, end: 0 }, replacement: 'Mine.\n\n', label: 'edit' });
      await saveHeld(store);
    }, PLAN);
    await page.evaluate((p) => window.__marxyHandle.open(p), PLAN);
    await page.waitForFunction(() => document.querySelector('.marxy-article')?.textContent.includes('Mine.'));
    assert.equal(await page.evaluate((p) => window.__marxyHandle.panes().since.of(p), PLAN), null);
    assert.equal(await chip(page), null);
  }));

test('changes staged into the file beside one not yet looked at, and saved after leaving it: only the other program’s is marked', () =>
  withApp({ [PLAN]: plan(), '/r/other.md': '# Other\n' }, async (page) => {
    await rewrite(page, PLAN, plan({ 4: 'Theirs.' }));
    await chipSays(page, 'Changed · 1 place');
    await page.evaluate(async ([path, text]) => {
      const { storeToStage } = await import('/src/left/held.ts');
      window.__staged = await storeToStage(window.__marxyHandle, path);
      await window.__staged.commitSource(text);
    }, [PLAN, plan({ 1: 'Mine, above.', 4: 'Theirs.', 6: 'Mine, below.' })]);
    await page.evaluate(() => window.__marxyHandle.open('/r/other.md'));
    await page.waitForFunction(() => window.__marxyHandle.currentPath() === '/r/other.md');
    await page.evaluate(async () => (await import('/src/left/held.ts')).saveHeld(window.__staged));
    await page.evaluate((p) => window.__marxyHandle.open(p), PLAN);
    await chipSays(page, 'Changed · 1 place');
    await page.keyboard.press('w');
    await marksAre(page, ['changed* Theirs.']);
  }));

test('in Source the word puts the caret on the change', () =>
  withApp({ [PLAN]: plan() }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.panes().focused.view.setMode('source'));
    await page.waitForSelector('.cm-content');
    await rewrite(page, PLAN, plan({ 50: 'Fiftieth.' }));
    await chipSays(page, 'Changed · 1 place');
    await page.click(CHIP());
    await page.waitForFunction(() => document.querySelector('.cm-activeLine')?.textContent === 'Fiftieth.' || getSelection()?.anchorNode?.textContent === 'Fiftieth.');
    await chipSays(page, 'Changed · 1 of 1');
  }));

test('in Source with typing above it, the word still puts the caret on the change', () =>
  withApp({ [PLAN]: plan() }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.panes().focused.view.setMode('source'));
    await page.waitForSelector('.cm-content');
    await rewrite(page, PLAN, plan({ 50: 'Fiftieth.' }));
    await chipSays(page, 'Changed · 1 place');
    await page.evaluate(async () => {
      const { view } = (await import('/src/source/editor.ts')).activeSourceEditor();
      view.dispatch({ changes: { from: 0, insert: 'Typed above.\n\n'.repeat(20) } });
    });
    assert.equal(await page.evaluate(() => window.__marxyHandle.hasUnfoldedSource()), true);
    await page.click(CHIP());
    await page.waitForFunction(() => document.querySelector('.cm-activeLine')?.textContent === 'Fiftieth.' || getSelection()?.anchorNode?.textContent === 'Fiftieth.');
  }));

test('words typed in Source above and below a change: back on the page it is still new, and is the one place marked', () =>
  withApp({ [PLAN]: plan() }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.panes().focused.view.setMode('source'));
    await page.waitForSelector('.cm-content');
    await rewrite(page, PLAN, plan({ 4: 'Theirs.' }));
    await chipSays(page, 'Changed · 1 place');
    await page.evaluate(async () => {
      const { view } = (await import('/src/source/editor.ts')).activeSourceEditor();
      for (const i of [1, 6]) {
        const from = view.state.doc.toString().indexOf(`Paragraph ${i} `);
        view.dispatch({ changes: { from, to: from + 'Paragraph'.length, insert: 'My own' } });
      }
    });
    await page.evaluate(() => window.__marxyHandle.panes().focused.view.setMode('rendered'));
    await page.waitForFunction(() => document.querySelector('.marxy-article')?.textContent.includes('My own 6'));
    await chipSays(page, 'Changed · 1 place');
    await page.keyboard.press('w');
    await marksAre(page, ['changed* Theirs.']);
    await chipSays(page, 'Changed · 1 of 1');
  }));

test('a rewrite while the tab was behind is there on the way back, and goes with the tab', () =>
  withApp({ [PLAN]: plan(), '/r/other.md': '# Other\n' }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.open('/r/other.md'));
    await page.waitForFunction(() => window.__marxyHandle.currentPath() === '/r/other.md');
    await outside(page, PLAN, plan({ 2: 'While you were away.' }));
    await page.evaluate((p) => window.__marxyHandle.open(p), PLAN);
    await chipSays(page, 'Changed · 1 place');
    await page.keyboard.press('w');
    await marksAre(page, ['changed* While you we']);
  }));

test('a table’s row, a line of code and a page with no blocks to mark each show their change', () => {
  const rows = (n = 3) => `name,n\n${Array.from({ length: 12 }, (_, i) => `row${i},${i === 3 ? n : i}`).join('\n')}\n`;
  const code = (n = 2) => `const a = 1;\n\nfunction f() {\n  return ${n};\n}\n`;
  const html = (w = 'there') => `<h1>Hello</h1><p>${w}</p>\n`;
  return withApp({ '/r/a.csv': rows(), '/r/a.ts': code(), '/r/a.html': html() }, async (page) => {
    await rewrite(page, '/r/a.csv', rows(33));
    await chipSays(page, 'Changed · 1 place');
    await page.keyboard.press('w');
    await marksAre(page, ['changed* row333']);
    await page.evaluate(() => window.__marxyHandle.open('/r/a.ts'));
    await page.waitForSelector('.marxy-line');
    await rewrite(page, '/r/a.ts', code(20));
    await chipSays(page, 'Changed · 1 place');
    await page.keyboard.press('w');
    await marksAre(page, ['changed* return 20;']);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__marxyHandle.open('/r/a.html'));
    await page.waitForFunction(() => window.__marxyHandle.currentPath() === '/r/a.html' && window.__marxyHandle.document() !== null);
    await rewrite(page, '/r/a.html', html('where'));
    await page.waitForSelector(CHIP());
    await page.keyboard.press('w');
    await page.waitForFunction(() => window.__marxyHandle.currentPath().startsWith('untitled'));
  }, { open: ['/r/a.csv'] });
});

test('words changed in one paragraph, close together or five hundred words apart, are each marked on both sides of the page that compares them', () => {
  const long = (length, changes) => `# Long\n\n${Array.from({ length }, (_, i) => changes[i] ?? `word${i}`).join(' ')}.\n`;
  return withApp({ [PLAN]: long(200, { 150: 'before' }) }, async (page) => {
    const words = () => page.evaluate(() => [...document.querySelectorAll('.marxy-diff-del-word, .marxy-diff-add-word')].map((e) => e.textContent));
    await rewrite(page, PLAN, long(200, { 150: 'after' }));
    await page.keyboard.press('Shift+W');
    await page.waitForSelector('.marxy-diff-add-word');
    assert.deepEqual(await words(), ['before', 'after']);
    await page.evaluate((p) => window.__marxyHandle.open(p), PLAN);
    await page.waitForFunction((p) => window.__marxyHandle.currentPath() === p, PLAN);
    await rewrite(page, PLAN, long(600, { 30: 'one', 530: 'two' }));
    await chipSays(page, 'Changed · 1 place');
    await page.evaluate((p) => window.__marxyHandle.panes().since.seen(p), PLAN);
    await rewrite(page, PLAN, long(600, { 30: 'first', 530: 'second' }));
    await page.keyboard.press('Shift+W');
    await page.waitForSelector('.marxy-diff-add-word');
    assert.deepEqual(await words(), ['one', 'two', 'first', 'second']);
  });
});
