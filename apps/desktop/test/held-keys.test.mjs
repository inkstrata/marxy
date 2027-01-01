// A held key runs a one-shot action once: the second and later events of a held key (`repeat: true`) do not run what
// the first did. One case per handler of its own: the Tray's `d`, a tab's Delete, the column page's `.`, Fit's Space,
// the verb menu's Enter, the Line's summoning chord and Mod+., and a row's verbs and ticks in the left section. Playwright WebKit over the memory shell.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { showPanel, skip, withFrame } from './support/frame.mjs';
import { idle } from './support/kit.mjs';
import { openLook } from './support/look-kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

/** A key held down: the press, then `more` auto-repeats of it (the browser sets `repeat` on each), then release. */
const hold = async (page, key, more = 3) => {
  for (let i = 0; i <= more; i++) await page.keyboard.down(key);
  await page.keyboard.up(key);
};
/** One auto-repeat event of a chord, sent to where the focus is, as the browser would after the first press. */
const repeatOf = (page, init) =>
  page.evaluate((init) => {
    const target = document.activeElement ?? document.body;
    const ev = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, repeat: true, ...init });
    target.dispatchEvent(ev);
    return ev.defaultPrevented;
  }, init);

test('a held d on the Tray removes one piece', async () => {
  const ROW = '[data-marxy-app-page="tray"] .marxy-piece';
  await withFrame({ files: { '/docs/a.md': '# A\n\nSome words.\n' }, open: ['/docs/a.md'] }, async (page) => {
    await page.evaluate(async () => {
      const { collect } = await import('/src/tray/tray.ts');
      for (let n = 1; n <= 5; n++) collect({ path: '/docs/a.md', first: n, last: n, text: `Piece ${n}.`, note: '' });
      window.__marxyHandle.open('marxy:tray');
    });
    await page.waitForFunction((r) => document.querySelectorAll(r).length === 5, ROW);
    await page.focus(`${ROW}[data-marxy-piece="0"]`);
    await hold(page, 'd');
    await page.waitForFunction((r) => document.querySelectorAll(r).length === 4, ROW);
    await idle(page);
    assert.equal(await page.locator(ROW).count(), 4, 'one piece went, not one per repeat');
  });
});

test('a held Delete on a tab closes one tab', async () => {
  const files = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((n) => [`/r/${n}.txt`, `${n}\n`]));
  await withFrame({ files, open: ['/r/a.txt'] }, async (page) => {
    for (const n of ['b', 'c', 'd', 'e']) {
      await page.evaluate((p) => window.__marxyHandle.open(p), `/r/${n}.txt`);
      await page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, `/r/${n}.txt`);
    }
    const tabs = '.marxy-tabbar .marxy-tab';
    assert.equal(await page.locator(tabs).count(), 5);
    await page.focus(`${tabs}[data-marxy-tab-path="/r/b.txt"]`);
    await hold(page, 'Delete');
    await page.waitForFunction((t) => document.querySelectorAll(t).length === 4, tabs);
    await idle(page);
    assert.equal(await page.locator(tabs).count(), 4, 'one tab closed, not one per repeat');
  });
});

test('a held . in the columns flips hidden names once', async () => {
  const DOCS = '/Users/ada/Documents';
  const files = { [`${DOCS}/a.txt`]: 'plain\n', [`${DOCS}/.secret`]: 'hidden\n' };
  await withFrame({ files, open: [`${DOCS}/a.txt`] }, async (page) => {
    await page.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await page.evaluate((a) => window.__marxyHandle.open(a), `marxy:files:${DOCS}`);
    const body = `[data-marxy-ex-col="${DOCS}"] .marxy-ex-body`;
    await page.waitForSelector(`[data-marxy-ex-col="${DOCS}"][data-marxy-ex-state="ready"] [role="option"]`);
    await page.focus(body);
    const count = () => page.locator(`[data-marxy-ex-col="${DOCS}"] [role="option"]`).count();
    assert.equal(await count(), 1);
    await hold(page, '.');
    await page.waitForFunction((d) => document.querySelectorAll(`[data-marxy-ex-col="${d}"] [role="option"]`).length === 2, DOCS);
    await idle(page);
    assert.equal(await count(), 2, 'shown once; the repeats did not hide them again');
  });
});

test('a held Space in Fit answers one round', async () => {
  const para = (n) => `Paragraph ${n} of the plan runs long enough to wrap more than once in a column, so that Fit has a passage to set.`;
  const plan = ['# Plan', '', ...[1, 2, 3, 4, 5, 6].flatMap((n) => [para(n), ''])].join('\n');
  const files = { '/r/plan.md': plan, '/look.toml': 'on = true\nlook = "paper"\nmode = "day"\n' };
  await withFrame({ files, open: ['/r/plan.md'] }, async (page) => {
    await openLook(page);
    await page.locator('.marxy-lk-tryrow', { hasText: 'Fit' }).click();
    await page.waitForSelector('.marxy-lk-fit .marxy-lk-fit-step');
    const q = () => page.evaluate(() => document.querySelector('.marxy-lk-fit-q')?.textContent ?? null);
    const first = await q();
    await page.keyboard.press('Space');
    await page.waitForFunction((was) => document.querySelector('.marxy-lk-fit-q')?.textContent !== was, first);
    const second = await q();
    await page.keyboard.press('Backspace');
    await page.waitForFunction((was) => document.querySelector('.marxy-lk-fit-q')?.textContent === was, first);
    // Held, Space answers the round once: the question after the hold is the one after a single press.
    await hold(page, 'Space');
    await page.waitForFunction((was) => document.querySelector('.marxy-lk-fit-q')?.textContent === was, second);
    await idle(page);
    assert.equal(await q(), second, 'one round answered, not one per repeat');
  });
});

test('a held Enter in the verb menu runs nothing more, and a fresh press runs the row once', async () => {
  await withFrame({ files: { '/r/a.md': '# A\n\nWords.\n' }, open: ['/r/a.md'] }, async (page) => {
    await page.evaluate(async () => {
      const { openVerbMenu } = await import('/src/selection/verb-menu.ts');
      const { buildAppContext } = await import('/src/selection/bind.ts');
      window.__ran = 0;
      openVerbMenu({ x: 200, y: 200 }, buildAppContext(), { registered: [], allActions: () => {}, label: 'Test', rows: [{ command: null, title: 'Copy code', key: 'copy', run: () => { window.__ran++; } }] });
    });
    await page.waitForSelector('.marxy-verb-menu');
    await repeatOf(page, { key: 'Enter', code: 'Enter' });
    await idle(page);
    assert.equal(await page.evaluate(() => window.__ran), 0, 'a repeat of the Enter that opened it runs nothing');
    assert.equal(await page.locator('.marxy-verb-menu').count(), 1, 'and the menu stays');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__ran === 1);
  });
});

test('a held Mod+Shift+P leaves the Line open, and a held Mod+. pins once', async () => {
  await withFrame({ files: { '/r/a.md': '# A\n\nWords.\n' }, open: ['/r/a.md'] }, async (page, { mod }) => {
    const modInit = mod === 'Meta' ? { metaKey: true } : { ctrlKey: true };
    const isOpen = () => page.evaluate(() => document.querySelector('#marxy-palette')?.open === true);
    await page.keyboard.press(`${mod}+Shift+KeyP`);
    await page.waitForFunction(() => document.querySelector('#marxy-palette')?.open === true);
    assert.equal(await repeatOf(page, { key: 'P', code: 'KeyP', shiftKey: true, ...modInit }), true, 'a repeat is swallowed');
    await idle(page);
    assert.equal(await isOpen(), true, 'a repeat did not close it');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('#marxy-palette')?.open !== true);
    // Mod+. pins the selected hit; held, it pins it once and does not take the pin off again.
    await page.keyboard.press(`${mod}+KeyP`);
    await page.waitForFunction(() => document.querySelector('#marxy-palette')?.open === true);
    await page.keyboard.type('a');
    await page.waitForFunction(() => document.querySelectorAll('#marxy-palette .marxy-palette-row').length > 0 && document.querySelector('#marxy-palette .marxy-palette-row[aria-selected="true"]'));
    const pinned = () => page.evaluate(() => window.__marxyPalette.session.pinned.length);
    //x, await page.evaluate(() => JSON.stringify(window.__marxyPalette.session)), await page.evaluate(() => document.querySelectorAll('#marxy-palette .marxy-palette-row').length));
    const before = await pinned();
    await page.keyboard.press(`${mod}+Period`);
    await page.waitForFunction((n) => window.__marxyPalette.session.pinned.length !== n, before);
    const after = await pinned();
    await repeatOf(page, { key: '.', code: 'Period', ...modInit });
    await repeatOf(page, { key: '.', code: 'Period', ...modInit });
    await idle(page);
    assert.equal(await pinned(), after, 'repeats left the pin as the first press made it');
  });
});

/** Counts the Enter repeats that reach the page below the window (what Source or the view would hear), once the file is open. */
const spyRepeats = (page) =>
  page.evaluate(() => {
    window.__repeats = 0;
    document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === 'O') && e.repeat) window.__repeats++; });
  });

test('a held Enter that opens a file from the Line takes its repeats with it', async () => {
  const files = { '/r/a.md': '# A\n\nWords.\n', '/r/beta.txt': 'beta\n' };
  await withFrame({ files, open: ['/r/a.md'] }, async (page, { mod }) => {
    await spyRepeats(page);
    await page.keyboard.press(`${mod}+KeyP`);
    await page.waitForFunction(() => document.querySelector('#marxy-palette')?.open === true);
    await page.keyboard.type('beta');
    await page.waitForFunction(() => /beta/.test(document.querySelector('#marxy-palette .marxy-palette-row[aria-selected="true"]')?.textContent ?? ''));
    await page.keyboard.down('Enter');
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.path() === '/r/beta.txt');
    await page.waitForFunction(() => document.querySelector('#marxy-palette')?.open !== true);
    for (let i = 0; i < 3; i++) await page.keyboard.down('Enter');
    await idle(page);
    assert.equal(await page.evaluate(() => window.__repeats), 0, 'the repeats did not reach what took focus');
    await page.keyboard.up('Enter');
    // Released, the hold is over: the next Enter is the reader's again.
    await page.keyboard.press('Enter');
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    assert.equal(await page.evaluate(() => window.__repeats), 1, 'a hold that began on the file is its own');
  });
});

test('a held Enter that opens a file on the column page takes its repeats with it', async () => {
  const DOCS = '/Users/ada/Documents';
  const files = { [`${DOCS}/a.txt`]: 'plain\n', [`${DOCS}/b.txt`]: 'other\n' };
  await withFrame({ files, open: [`${DOCS}/a.txt`] }, async (page) => {
    await page.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await page.evaluate((a) => window.__marxyHandle.open(a), `marxy:files:${DOCS}`);
    const col = `[data-marxy-ex-col="${DOCS}"]`;
    await page.waitForSelector(`${col}[data-marxy-ex-state="ready"] [role="option"]`);
    await page.focus(`${col} .marxy-ex-body`);
    // The cursor starts on no row: one step down is a.txt (already open), two is b.txt.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await spyRepeats(page);
    await page.keyboard.down('Enter');
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.path() === '/Users/ada/Documents/b.txt');
    for (let i = 0; i < 3; i++) await page.keyboard.down('Enter');
    await idle(page);
    assert.equal(await page.evaluate(() => window.__repeats), 0, 'the repeats did not reach the file opened');
    await page.keyboard.up('Enter');
  });
});

test('a held Shift+O that opens a file beside on the column page takes its repeats with it', async () => {
  const DOCS = '/Users/ada/Documents';
  const files = { [`${DOCS}/a.txt`]: 'plain\n', [`${DOCS}/b.txt`]: 'other\n' };
  await withFrame({ files, open: [`${DOCS}/a.txt`] }, async (page) => {
    await page.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await page.evaluate((a) => window.__marxyHandle.open(a), `marxy:files:${DOCS}`);
    const col = `[data-marxy-ex-col="${DOCS}"]`;
    await page.waitForSelector(`${col}[data-marxy-ex-state="ready"] [role="option"]`);
    await page.focus(`${col} .marxy-ex-body`);
    // The cursor starts on no row: one step down is a.txt (already open), two is b.txt.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await spyRepeats(page);
    await page.keyboard.down('Shift');
    await page.keyboard.down('O');
    await page.waitForFunction(() => window.__marxyHandle.panes().panes.some((p) => p.path() === '/Users/ada/Documents/b.txt'));
    for (let i = 0; i < 3; i++) await page.keyboard.down('O');
    await idle(page);
    assert.equal(await page.evaluate(() => window.__repeats), 0, 'the repeats did not reach the file opened');
    await page.keyboard.up('O');
    await page.keyboard.up('Shift');
  });
});

const BODY = '.marxy-drawer .marxy-l-body';
const rowKey = (page) => page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-prow.marxy-l-cur')?.dataset.marxyLeftRow ?? null);
/** Shows `panel` and walks its cursor by `j` to the first row whose key starts with `prefix`. */
async function goPanelRow(page, panel, prefix) {
  await showPanel(page, panel);
  await page.focus(BODY);
  for (let i = 0; i < 40 && !(await rowKey(page))?.startsWith(prefix); i++) await page.keyboard.press('j');
  assert.ok((await rowKey(page))?.startsWith(prefix), `the cursor is on a row of ${prefix}`);
}

test('a held u on a row of Transforms undoes one edit, and a second press the next', async () => {
  await withFrame({ files: { '/r/a.md': '# A\n\nWords.\n' }, open: ['/r/a.md'] }, async (page) => {
    const lines = () => page.evaluate(() => new TextDecoder().decode(window.__marxyHandle.panes().stores.held('/r/a.md').snapshot().buffer.bytes).split('\n').filter((l) => /^E\d$/.test(l)));
    await page.evaluate(async () => {
      const store = window.__marxyHandle.panes().stores.held('/r/a.md');
      for (let i = 1; i <= 5; i++) {
        const now = store.snapshot();
        const end = now.buffer.bytes.length;
        await store.apply({ range: { file: '/r/a.md', start: end, end }, replacement: new TextEncoder().encode(`E${i}\n`), label: `E${i}`, baseVersion: now.version });
      }
    });
    await goPanelRow(page, 'transforms', 't:');
    await hold(page, 'u');
    await idle(page);
    assert.deepEqual(await lines(), ['E1', 'E2', 'E3', 'E4'], 'one edit undone, not one per repeat');
    await page.keyboard.press('u');
    await idle(page);
    assert.deepEqual(await lines(), ['E1', 'E2', 'E3'], 'the hold ended with its key');
  });
});

test('in the Notes panel a held d removes one piece, a held e types nothing into the field it opens, a held j walks on', async () => {
  await withFrame({ files: { '/r/a.md': '# A\n\nWords.\n' }, open: ['/r/a.md'], config: 'proposals = { notes = true }\n' }, async (page) => {
    await page.evaluate(async () => {
      const { collect } = await import('/src/tray/tray.ts');
      for (let n = 1; n <= 6; n++) collect({ path: '/r/a.md', first: n, last: n, text: `Piece ${n}.`, note: '' });
    });
    const pieces = () => page.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().map((p) => p.text));
    await goPanelRow(page, 'notes', 't|0');
    await hold(page, 'd');
    await idle(page);
    assert.deepEqual(await pieces(), [2, 3, 4, 5, 6].map((n) => `Piece ${n}.`), 'one piece went, not one per repeat');

    await goPanelRow(page, 'notes', 't|0');
    await hold(page, 'j', 2);
    assert.equal(await rowKey(page), 't|3', 'a press and two repeats are three rows');

    const FIELD = 'input[data-marxy-left-field="edit"]';
    await page.keyboard.down('e');
    await page.waitForFunction((f) => document.activeElement?.matches(f), FIELD);
    for (let i = 0; i < 3; i++) await page.keyboard.down('e');
    await page.keyboard.up('e');
    assert.equal(await page.locator(FIELD).inputValue(), '', 'the repeats of the e that opened it are not typed');
    await page.keyboard.press('e');
    assert.equal(await page.locator(FIELD).inputValue(), 'e', 'a new press is');
  });
});

test('a held Space on a row of Kits takes the kit off the rail once, and a second press puts it back', async () => {
  await withFrame({ files: { '/r/a.md': '# A\n' }, open: ['/r/a.md'] }, async (page) => {
    const rail = () => page.evaluate(() => [...document.querySelectorAll('.marxy-rail > .marxy-l-rb')].map((e) => e.dataset.marxyLeft));
    await page.click('.marxy-rail .marxy-l-rb[data-marxy-left="places"]', { button: 'right' });
    await page.locator('[role="menu"]').getByText('Arrange the rail…').click();
    await page.waitForSelector('.marxy-kits:focus');
    const before = await rail();
    for (let i = 0; i < 3; i++) await page.keyboard.press('j');
    await hold(page, 'Space');
    await idle(page);
    const off = await rail();
    assert.equal(off.length, before.length - 1, 'one press and three repeats: off, and not back on at the end');
    assert.deepEqual(off, before.filter((id) => off.includes(id)), 'the others keep their order');
    await page.keyboard.press('Space');
    await idle(page);
    assert.equal((await rail()).length, before.length, 'a new press puts it back');
  });
});

/** Shift held with `key`, which repeats `more` times: the letter's keydowns say whether they are repeats, as the browser's do. */
const holdShift = async (page, key, more) => {
  await page.keyboard.down('Shift');
  await hold(page, key, more);
  await page.keyboard.up('Shift');
};

test('Shift+J held to the end of the files in Search ticks each once, Shift+K to the start too, and Replace changes the ticked', async () => {
  // Logs start unticked. Folded, the files are the whole list: the first row and the last can both be ticked.
  const LOGS = ['/r/a.log', '/r/b.log', '/r/c.log'];
  await withFrame({ files: { '/r/note.md': '# A\n', ...Object.fromEntries(LOGS.map((p) => [p, 'INFO start max_wait_ms=250\n'])) }, open: ['/r/note.md'] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.frame().left.show('search', { q: 'max_wait_ms', scope: 'grep' }));
    await page.waitForFunction((n) => document.querySelectorAll('.marxy-drawer .marxy-l-prow[data-marxy-left-row^="g:"]').length === n, LOGS.length);
    await page.fill('.marxy-drawer input[data-marxy-left-field="search-r"]', 'max_burst_ms');
    await page.focus(BODY);
    for (const p of LOGS) {
      for (let i = 0; i < 9 && (await rowKey(page)) !== `g:${p}`; i++) await page.keyboard.press('j');
      await page.keyboard.press('h');
    }
    await page.waitForFunction((n) => document.querySelectorAll('.marxy-drawer .marxy-l-prow').length === n, LOGS.length);
    const ticks = async () => {
      await idle(page);
      return page.evaluate(() => ({
        ticked: [...document.querySelectorAll('.marxy-drawer .marxy-l-prow')].map((r) => r.querySelector('.marxy-l-ck').classList.contains('marxy-l-on')),
        stage: document.querySelector('.marxy-drawer .marxy-l-btns button.marxy-l-pri').textContent,
      }));
    };
    await page.keyboard.press('Home');
    assert.deepEqual(await ticks(), { ticked: [false, false, false], stage: 'Stage 0 places in 0 files' });
    // Six keydowns over three rows: four of them on the last, an even number.
    await holdShift(page, 'J', 5);
    assert.deepEqual(await ticks(), { ticked: [true, true, true], stage: 'Stage 3 places in 3 files' }, 'every row on the way, and the last stays ticked');
    assert.equal(await rowKey(page), `g:${LOGS[2]}`);
    await holdShift(page, 'J', 0);
    assert.deepEqual(await ticks(), { ticked: [true, true, false], stage: 'Stage 2 places in 2 files' }, 'a fresh press unticks it');
    await holdShift(page, 'K', 5);
    assert.deepEqual(await ticks(), { ticked: [false, false, true], stage: 'Stage 1 place in 1 file' }, 'each once on the way back, the first too');
    await holdShift(page, 'K', 0);
    assert.deepEqual(await ticks(), { ticked: [true, false, true], stage: 'Stage 2 places in 2 files' }, 'and a fresh press ticks it');
  });
});

test('Shift+J held over files with their matches unfolded ticks each file once and steps over its matches', async () => {
  const LOGS = ['/r/a.log', '/r/b.log', '/r/c.log'];
  await withFrame({ files: { '/r/note.md': '# A\n', ...Object.fromEntries(LOGS.map((p) => [p, 'INFO start max_wait_ms=250\n'.repeat(4)])) }, open: ['/r/note.md'] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.frame().left.show('search', { q: 'max_wait_ms', scope: 'grep' }));
    await page.waitForFunction((n) => document.querySelectorAll('.marxy-drawer .marxy-l-prow[data-marxy-left-row^="g:"]').length === n, LOGS.length);
    const ticked = async () => {
      await idle(page);
      return page.evaluate(() => [...document.querySelectorAll('.marxy-drawer .marxy-l-prow[data-marxy-left-row^="g:"] .marxy-l-ck')].map((c) => c.classList.contains('marxy-l-on')));
    };
    await page.focus(BODY);
    await page.keyboard.press('Home');
    assert.equal(await rowKey(page), `g:${LOGS[0]}`);
    assert.ok((await page.locator('.marxy-drawer .marxy-l-prow[data-marxy-left-row^="h:"]').count()) >= 3, 'the matches are drawn between the files');
    await holdShift(page, 'J', 5);
    assert.deepEqual(await ticked(), [true, true, true], 'each file once');
    assert.equal(await rowKey(page), `g:${LOGS[2]}`);
    await holdShift(page, 'K', 5);
    assert.deepEqual(await ticked(), [false, false, false], 'and each once on the way back');
    assert.equal(await rowKey(page), `g:${LOGS[0]}`);
    // On a match, the tick is its file's, and the next row is the next file's.
    for (let i = 0; i < 9 && !(await rowKey(page)).startsWith(`h:${LOGS[1]}`); i++) await page.keyboard.press('j');
    await holdShift(page, 'J', 0);
    assert.deepEqual(await ticked(), [false, true, false]);
    assert.equal(await rowKey(page), `g:${LOGS[2]}`);
    await page.keyboard.press('k');
    assert.match(await rowKey(page), /^m:\/r\/b\.log$/, 'its last row is what is not drawn');
    await holdShift(page, 'K', 0);
    assert.deepEqual(await ticked(), [false, false, false]);
    assert.equal(await rowKey(page), `g:${LOGS[0]}`, 'up from a file is the file above, not its last match');
  });
});
