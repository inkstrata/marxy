// The explorer's glance (Space on a file in the column page): a read-only look at the file in the Side with the focus kept in
// the columns, following the cursor on rest, and giving the Side back as it was. Playwright WebKit over the memory shell.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { pathsShown, skip, tabsOf, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const DIR = '/Users/ada/Glance';
const SIDE = '/Users/ada/Documents/notes.md';
const BIG = Buffer.alloc(3 * 1024 * 1024, 'abcdefghij\n');
const files = {
  [SIDE]: '# Notes\n\nBeside.\n',
  '/Users/ada/Documents/a.txt': 'plain\n',
  [`${DIR}/a.md`]: '# Alpha\n\nfirst words\n',
  [`${DIR}/b.txt`]: 'bravo text\nsecond\n',
  [`${DIR}/c.txt`]: 'charlie\n',
  [`${DIR}/d-big.txt`]: BIG,
  [`${DIR}/g-line.txt`]: Buffer.from('x'.repeat(2 * 1024 * 1024)),
  [`${DIR}/e.bin`]: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]),
  [`${DIR}/f-cloud.txt`]: 'remote words\n',
  [`${DIR}/sub/inner.txt`]: 'deeper\n',
};

const col = (dir) => `[data-marxy-ex-col="${dir}"]`;
const ready = (p, dir) => p.waitForSelector(`${col(dir)}[data-marxy-ex-state="ready"] [role="option"]`);
const cursor = (p) => p.evaluate((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent ?? null, DIR);
const focusedCol = (p) => p.evaluate(() => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col') ?? null);
const glanceText = (p) => p.evaluate(() => document.querySelector('[data-marxy-app-page="glance"] .marxy-gl-text')?.textContent ?? null);
const glanceState = (p) => p.evaluate(() => document.querySelector('[data-marxy-glance]')?.getAttribute('data-marxy-glance') ?? null);
const reads = (p) => p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'readRest').map((c) => c.args[0]));
const shown = (p) => pathsShown(p);

/** Boots on a macOS laptop with the explorer in the focused pane at DIR and its first column focused. */
async function atGlance(p, address = `marxy:files:${DIR}`) {
  await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
  await p.evaluate((a) => window.__marxyHandle.open(a), address);
  await p.waitForSelector('[data-marxy-app-page="files"]');
  await ready(p, DIR);
  await p.focus(`${col(DIR)} .marxy-ex-body`);
  await p.evaluate(() => {
    const shell = window.__marxyHandle.shell;
    window.__marked = [];
    const mark = shell.markOpened.bind(shell);
    shell.markOpened = (path, as) => (window.__marked.push(path), mark(path, as));
  });
}
/** The cursor on `name` in the column, and the keys in it. */
const on = async (p, name) => {
  await p.click(`${col(DIR)} [role="option"]:has-text("${name}")`);
  await p.focus(`${col(DIR)} .marxy-ex-body`);
};
const withGlance = (fn, opts = {}) => withFrame({ files, open: ['/Users/ada/Documents/a.txt'], ...opts }, fn);

test('Space opens the file in the Side, read-only, and the focus stays in the columns', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'a.md');
    await p.keyboard.press('Space');
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2);
    await p.waitForFunction(() => document.querySelector('[data-marxy-app-page="glance"] .marxy-gl-text'));
    assert.equal(await glanceText(p), '# Alpha\n\nfirst words\n');
    assert.equal(await focusedCol(p), DIR, 'the focus is still in the columns');
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().focused.slot), 0);
    assert.equal(await p.textContent('.marxy-gl-name'), 'a.md');
    assert.match(await p.textContent('.marxy-gl-line'), /\d/, 'the facts are a line in its head');
    assert.equal(await p.locator('.marxy-ex-facts').count(), 0, 'the facts column gives its room to the columns');
    assert.deepEqual(await p.evaluate(() => window.__marked), [], 'nothing is marked opened for the glance');
  });
});

test('nothing can be typed into the glance', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'a.md');
    await p.keyboard.press('Space');
    await p.waitForSelector('[data-marxy-app-page="glance"] .marxy-gl-text');
    assert.equal(await p.locator('[data-marxy-app-page="glance"] :is(input, textarea, [contenteditable="true"])').count(), 0);
    await p.click('[data-marxy-app-page="glance"] .marxy-gl-body');
    await p.keyboard.type('zzz');
    assert.equal(await glanceText(p), '# Alpha\n\nfirst words\n');
    assert.equal(await p.evaluate(() => window.__marxyHandle.document()?.snapshot().path ?? null), null, 'the glance holds no document to edit');
  });
});

test('the glance follows the cursor on rest: ten arrow steps open at most the last file', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'a.md');
    await p.keyboard.press('Space');
    await p.waitForSelector('[data-marxy-app-page="glance"] .marxy-gl-text');
    const before = (await reads(p)).length;
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowDown', 'ArrowUp', 'ArrowDown', 'ArrowDown']) await p.keyboard.press(key);
    const last = await cursor(p);
    await p.waitForFunction((t) => document.querySelector('.marxy-gl-name')?.textContent === t, last);
    await p.waitForTimeout(400);
    const now = (await reads(p)).slice(before);
    assert.deepEqual(now, [`${DIR}/${last}`], `one read, for the file the cursor rests on: ${now.join(' ')}`);
    assert.equal((await tabsOf(p)).filter((t) => t.glance).length, 1, 'one glance tab, reused');
    assert.equal(await focusedCol(p), DIR);
  });
});

test('Space or Esc gives back a Side that was there: its earlier tab, with the focus in the columns', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await p.evaluate((f) => window.__marxyHandle.open(f, { target: 'other', focus: 'stay' }), SIDE);
    await p.waitForFunction((f) => window.__marxyHandle.panes().panes[1]?.path() === f, SIDE);
    await p.focus(`${col(DIR)} .marxy-ex-body`);
    for (const key of ['Escape', 'Space']) {
      await on(p, 'a.md');
      await p.keyboard.press('Space');
      await p.waitForSelector('[data-marxy-app-page="glance"] .marxy-gl-text');
      await p.keyboard.press(key);
      await p.waitForFunction((f) => window.__marxyHandle.panes().panes[1]?.path() === f, SIDE);
      assert.equal(await p.locator('[data-marxy-app-page="glance"]').count(), 0);
      await p.waitForFunction((d) => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col') === d, DIR);
      assert.equal((await tabsOf(p)).filter((t) => t.glance).length, 0, 'the glance tab left the row');
      assert.equal(await p.locator('.marxy-ex-facts').count(), 1, 'the facts column is back');
    }
  });
});

test('with no Side before, Esc closes the Side the glance made', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'a.md');
    await p.keyboard.press('Space');
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 2);
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1);
    assert.deepEqual((await shown(p)).length, 1);
    await p.waitForFunction((d) => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col') === d, DIR);
  });
});

test('Enter and o open a real tab in the explorer’s pane, read whole, and give the Side back', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    for (const key of ['Enter', 'o']) {
      await on(p, 'a.md');
      await p.keyboard.press('Space');
      await p.waitForSelector('[data-marxy-app-page="glance"] .marxy-gl-text');
      await p.keyboard.press(key);
      await p.waitForFunction((f) => window.__marxyHandle.panes().focused.path() === f, `${DIR}/a.md`);
      assert.equal(await p.locator('[data-marxy-app-page="glance"]').count(), 0);
      assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes.length), 1);
      assert.ok(await p.evaluate(() => window.__marxyHandle.document() !== null), 'a document, which can be edited');
      await p.keyboard.press('Alt+ArrowLeft');
      await p.waitForSelector(`${col(DIR)} [role="option"]`);
    }
  });
});

test('a file longer than 2 MB is read to 2 MB and marked, and one kept online is never read: it says so and offers Fetch', async () => {
  await withGlance(async (p) => {
    await p.evaluate((dir) => window.__marxyHandle.shell.keepOnline(`${dir}/f-cloud.txt`), DIR);
    await atGlance(p);
    await p.click(`${col(DIR)} [role="option"]:has-text("d-big.txt")`);
    await p.keyboard.press('Space');
    await p.waitForSelector('[data-marxy-app-page="glance"] .marxy-gl-text');
    assert.equal(await p.textContent('.marxy-gl-cut'), 'first 2 MB');
    assert.ok((await glanceText(p)).length <= 2 * 1024 * 1024);
    await p.click(`${col(DIR)} [role="option"]:has-text("f-cloud.txt")`);
    await p.focus(`${col(DIR)} .marxy-ex-body`);
    await p.waitForFunction(() => document.querySelector('[data-marxy-glance="online"]'));
    assert.match(await p.textContent('.marxy-gl-body'), /Kept online/);
    assert.ok(!(await reads(p)).includes(`${DIR}/f-cloud.txt`), 'it is never read');
    await p.click('.marxy-gl-body button:has-text("Fetch")');
    await p.waitForFunction((f) => window.__marxyHandle.panes().focused.path() === f, `${DIR}/f-cloud.txt`);
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes.length), 1);
  });
});

test('bytes that are not text show the file card, and Open in default app marks the file opened first', async () => {
  await withGlance(async (p) => {
    await p.evaluate(() => {
      const shell = window.__marxyHandle.shell;
      window.__order = [];
      const mark = shell.markOpened.bind(shell);
      shell.markOpened = (path, as) => (window.__order.push(['mark', path]), mark(path, as));
      shell.openInSystem = async (path, how) => void window.__order.push([how, path]);
    });
    await atGlance(p);
    await p.click(`${col(DIR)} [role="option"]:has-text("e.bin")`);
    await p.keyboard.press('Space');
    await p.waitForFunction(() => document.querySelector('[data-marxy-glance="card"]'));
    assert.match(await p.textContent('.marxy-gl-body'), /PNG/);
    assert.equal(await glanceText(p), null);
    await p.click('.marxy-gl-body button:has-text("Open in default app")');
    await p.waitForFunction(() => window.__order.length === 2);
    assert.deepEqual(await p.evaluate(() => window.__order), [['mark', `${DIR}/e.bin`], ['open', `${DIR}/e.bin`]]);
  });
});

test('a glance address that names no plain absolute path asks the shell for nothing', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    const before = (await reads(p)).length;
    for (const [bad, shownAs] of [['rel/one.txt', 'one.txt'], ['\\\\server\\share\\two.txt', 'two.txt'], [`${DIR}/../Documents/three.txt`, 'three.txt'], ['C:\\Users\\..\\four.txt', 'four.txt']]) {
      await p.evaluate((a) => window.__marxyHandle.open(a, { target: 'other', focus: 'stay' }), `marxy:glance:${bad}`);
      await p.waitForFunction((n) => document.querySelector('.marxy-gl-name')?.textContent === n, shownAs);
      assert.equal(await glanceState(p), 'refused', bad);
      assert.match(await p.textContent('.marxy-gl-body'), /not a file the glance can read/, bad);
    }
    assert.equal((await reads(p)).length, before, 'no read was asked for');
  });
});

test('a file the system would not let be read says No access in the glance', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await p.evaluate((dir) => window.__marxyHandle.shell.deny(`${dir}/c.txt`), DIR);
    await on(p, 'c.txt');
    await p.keyboard.press('Space');
    await p.waitForFunction(() => document.querySelector('[data-marxy-glance="denied"]'));
    assert.match(await p.textContent('.marxy-gl-body'), /No access/);
    assert.equal(await glanceText(p), null);
  });
});

test('Space on a folder says so and opens nothing', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'sub');
    await p.keyboard.press('Space');
    await p.waitForFunction(() => document.body.innerText.includes('Space glances at a file; this is not one'));
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes.length), 1);
  });
});

test('a Side with unsaved edits is never glanced over: no prompt, no save, the same tab with its edits', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await p.evaluate((f) => window.__marxyHandle.open(f, { target: 'other', focus: 'stay' }), SIDE);
    await p.waitForFunction((f) => window.__marxyHandle.panes().panes[1]?.path() === f, SIDE);
    await p.evaluate(async () => {
      const h = window.__marxyHandle;
      h.panes().focus(h.panes().panes[1]);
      const snap = h.document().snapshot();
      await h.dispatch({ type: 'apply', range: { file: snap.path, start: 0, end: 0 }, replacement: 'EDIT ', label: 'edit', baseVersion: snap.version });
      h.panes().focus(h.panes().panes[0]);
    });
    await p.focus(`${col(DIR)} .marxy-ex-body`);
    const writes = () => p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => /^write/.test(c.method)).length);
    const before = await writes();
    await on(p, 'a.md');
    await p.keyboard.press('Space');
    await p.waitForFunction(() => document.body.innerText.includes('unsaved changes'));
    assert.equal(await p.locator('[data-marxy-app-page="glance"]').count(), 0, 'no glance');
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes[1].path()), SIDE);
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes[1].content.hasUnsavedChanges()), true, 'the edits are still there');
    assert.equal(await writes(), before, 'nothing was saved');
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes[1].content.hasUnsavedChanges()), true);
  });
});

test('a 2 MB file of one line draws a bounded first chunk too', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'g-line.txt');
    await p.keyboard.press('Space');
    await p.waitForSelector('[data-marxy-app-page="glance"] .marxy-gl-text');
    const first = await p.evaluate(() => document.querySelector('.marxy-gl-text').textContent.length);
    assert.ok(first <= 70_000, `first draw: ${first} characters`);
    const ms = await p.evaluate(() => {
      const pre = document.querySelector('.marxy-gl-text');
      const text = pre.textContent;
      const t0 = performance.now();
      pre.textContent = text;
      pre.getBoundingClientRect();
      return performance.now() - t0;
    });
    console.log(`glance first draw of a one-line 2 MB file: ${ms.toFixed(1)} ms`);
    assert.ok(ms < 100, `${ms} ms`);
  });
});

test('a 2 MB glance draws a screenful first, in a few tens of ms, and the rest as it is scrolled to', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'd-big.txt');
    await p.keyboard.press('Space');
    await p.waitForSelector('[data-marxy-app-page="glance"] .marxy-gl-text');
    const first = await p.evaluate(() => document.querySelector('.marxy-gl-text').textContent.length);
    assert.ok(first < 200_000, `first draw: ${first} characters`);
    const ms = await p.evaluate(() => {
      const pre = document.querySelector('.marxy-gl-text');
      const text = pre.textContent;
      const t0 = performance.now();
      pre.textContent = text;
      pre.getBoundingClientRect();
      return performance.now() - t0;
    });
    console.log(`glance first draw of a 2 MB file: ${ms.toFixed(1)} ms`);
    assert.ok(ms < 100, `${ms} ms`);
    await p.waitForFunction(() => {
      const b = document.querySelector('.marxy-gl-body');
      b.scrollTop = b.scrollHeight;
      return document.querySelector('.marxy-gl-text').textContent.length >= 2 * 1024 * 1024 - 64;
    });
  });
});
