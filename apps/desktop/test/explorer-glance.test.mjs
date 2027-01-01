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
  [`${DIR}/h-code.js`]: 'const answer = 42;\n',
  [`${DIR}/k.txt`]: 'x'.repeat(100 * 1024),
  [`${DIR}/k2.txt`]: 'x'.repeat(100 * 1024),
  [`${DIR}/k3.txt`]: `first line\n${'y'.repeat(70 * 1024)}\nTAIL\n`,
  [`${DIR}/l1.txt`]: Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x20, 0x61, 0x75, 0x20, 0x6c, 0x61, 0x69, 0x74, 0x0a]),
  '/data/notes.json': `${JSON.stringify({ version: 1, files: { [`${DIR}/k3.txt`]: [{ l0: 2, l1: 3, key: 'TAIL', text: 'A note on the last line' }] } }, null, 2)}\n`,
  [`${DIR}/m.md`]: `# Long\n\n${Array.from({ length: 300 }, (_, i) => `Paragraph ${i} of the long note.`).join('\n\n')}\n`,
  [`${DIR}/sub/inner.txt`]: 'deeper\n',
};

const col = (dir) => `[data-marxy-ex-col="${dir}"]`;
const ready = (p, dir) => p.waitForSelector(`${col(dir)}[data-marxy-ex-state="ready"] [role="option"]`);
const cursor = (p) => p.evaluate((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent ?? null, DIR);
const focusedCol = (p) => p.evaluate(() => document.activeElement?.closest('[data-marxy-ex-col]')?.getAttribute('data-marxy-ex-col') ?? null);
/** The Side's pane, which holds the glanced file itself: it is landed once it shows the file's own path and has drawn it. */
const landed = (p, name) => p.waitForFunction((f) => {
  const side = window.__marxyHandle.panes().panes[1];
  return side?.path() === f && side.host.querySelector('article [data-marxy-s], article .marxy-reading, article pre') !== null;
}, `${DIR}/${name}`);
/** What the Side's pane holds: its path, the heading elements it drew, and its text. */
const sideDrawn = (p) => p.evaluate(() => {
  const side = window.__marxyHandle.panes().panes[1];
  return { path: side?.path() ?? null, h1: side?.host.querySelector('h1')?.textContent ?? null, text: side?.host.querySelector('article')?.innerText ?? '' };
});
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
    await landed(p, 'a.md');
    const drawn = await sideDrawn(p);
    assert.equal(drawn.h1, 'Alpha', 'Markdown is drawn rendered: a heading element, not the text of the file');
    assert.ok(!drawn.text.includes('# Alpha'), 'the Markdown marks are not shown');
    assert.equal(await focusedCol(p), DIR, 'the focus is still in the columns');
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().focused.slot), 0);
    assert.equal((await tabsOf(p)).filter((t) => t.glance).map((t) => t.name).join(), 'a.md', 'the glance tab holds the file’s own path');
    assert.equal(await p.locator('.marxy-ex-facts').count(), 0, 'the facts column gives its room to the columns');
    assert.ok(!(await p.evaluate(() => window.__marked)).includes(`${DIR}/a.md`), 'the file is not marked opened for the glance');
  });
});

test('nothing can be typed into the glance', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'a.md');
    await p.keyboard.press('Space');
    await landed(p, 'a.md');
    const before = await sideDrawn(p);
    const box = await p.evaluate(() => { const r = window.__marxyHandle.panes().panes[1].host.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.mouse.click(box.x, box.y);
    await p.keyboard.type('zzz');
    assert.deepEqual(await sideDrawn(p), before, 'nothing typed changed what is drawn');
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes[1].content.hasUnsavedChanges()), false, 'nothing is unsaved');
    // A write asked of the glance's store is refused, said, and changes nothing.
    await p.evaluate(async () => {
      const h = window.__marxyHandle;
      h.panes().focus(h.panes().panes[1]);
      const snap = h.document().snapshot();
      await h.dispatch({ type: 'apply', range: { file: snap.path, start: 0, end: 0 }, replacement: 'EDIT ', label: 'edit', baseVersion: snap.version });
    });
    assert.equal((await sideDrawn(p)).h1, 'Alpha');
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes[1].content.hasUnsavedChanges()), false);
  });
});

test('the glance follows the cursor on rest: ten arrow steps open at most the last file', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'a.md');
    await p.keyboard.press('Space');
    await landed(p, 'a.md');
    const before = (await reads(p)).length;
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowDown']) await p.keyboard.press(key);
    const last = await cursor(p);
    await landed(p, last);
    await p.waitForTimeout(400);
    const now = (await reads(p)).slice(before);
    assert.deepEqual(now, [`${DIR}/${last}`], `one read, for the file the cursor rests on: ${now.join(' ')}`);
    assert.equal((await tabsOf(p)).filter((t) => t.glance).length, 1, 'one glance tab, reused');
    assert.equal(await focusedCol(p), DIR);
  });
});

/**
 * Holds the glance's read of each file named until `release(p)`, and records what the glance opens in the Side (`opens`)
 * and how many of those opens have ended.
 */
const holdReads = (p, names) => p.evaluate(({ held, restMs }) => {
  const h = window.__marxyHandle;
  const g = (window.__glance = { opens: [], ended: 0, rests: 0, resting: new Set(), waiting: 0, release: null });
  const gate = new Promise((done) => { g.release = done; });
  const read = h.shell.readRest.bind(h.shell);
  h.shell.readRest = async (path, max) => {
    // The facts column reads the first lines of the same file, a few KB of it: that read goes through.
    if (held.includes(path) && max === 2 * 1024 * 1024) {
      g.waiting++;
      await gate;
    }
    return read(path, max);
  };
  const panes = h.panes();
  const open = panes.openIn.bind(panes);
  panes.openIn = async (slot, path, opts) => {
    if (slot === 1) g.opens.push(path);
    try {
      return await open(slot, path, opts);
    } finally {
      if (slot === 1) g.ended++;
    }
  };
  // Timers as long as the cursor's rest: how many ran and which are still to run, so a test waits for the rest itself. Others
  // in the app are as long, so a rest is over once one ran and none is left.
  const [set, clear] = [window.setTimeout, window.clearTimeout];
  window.setTimeout = (fn, ms, ...rest) => {
    if (ms !== restMs) return set.call(window, fn, ms, ...rest);
    const id = set.call(window, (...a) => { g.resting.delete(id); fn(...a); g.rests++; }, ms, ...rest);
    g.resting.add(id);
    return id;
  };
  window.clearTimeout = (id) => { g.resting.delete(id); clear.call(window, id); };
}, { held: names.map((n) => `${DIR}/${n}`), restMs: 150 });
/** Does `act`, which leaves the cursor on `name`, and waits until the cursor has rested there. */
async function restAfter(p, act, name) {
  const before = await p.evaluate(() => window.__glance.rests);
  await act();
  assert.equal(await cursor(p), name);
  await p.waitForFunction((n) => window.__glance.rests > n && window.__glance.resting.size === 0, before);
}
/** Lets the held reads go, and waits until every open the glance made has ended with none begun after it. */
async function release(p) {
  await p.evaluate(() => window.__glance.release());
  await p.waitForFunction(() => window.__glance.opens.length > 0 && window.__glance.ended === window.__glance.opens.length);
  return p.evaluate(() => window.__glance.opens.map((f) => f.split('/').at(-1)));
}

test('back on a file while it is still opening: it is the one in the Side, and the file passed is never opened', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'c.txt');
    await holdReads(p, ['c.txt']);
    await restAfter(p, () => p.keyboard.press('Space'), 'c.txt');
    await p.waitForFunction(() => window.__glance.waiting === 1);
    await restAfter(p, () => p.keyboard.press('ArrowUp'), 'b.txt');
    await restAfter(p, () => p.keyboard.press('ArrowDown'), 'c.txt');
    const opened = await release(p);
    assert.equal((await sideDrawn(p)).path, `${DIR}/c.txt`, `the Side shows the file under the cursor; opened: ${opened.join(' ')}`);
    assert.deepEqual(opened, ['c.txt']);
    assert.match((await sideDrawn(p)).text, /charlie/);
    assert.equal((await tabsOf(p)).filter((t) => t.glance).map((t) => t.name).join(), 'c.txt');
  });
});

test('Space, Space, Space on a file that is still opening: the glance is up, and Esc gives the Side back', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'c.txt');
    await holdReads(p, ['c.txt']);
    await restAfter(p, () => p.keyboard.press('Space'), 'c.txt');
    await p.waitForFunction(() => window.__glance.waiting === 1);
    await p.keyboard.press('Space');
    await restAfter(p, () => p.keyboard.press('Space'), 'c.txt');
    await p.evaluate(() => window.__glance.release());
    await p.waitForFunction(() => window.__glance.ended === 2);
    await landed(p, 'c.txt');
    assert.equal(await p.locator('.marxy-ex-facts').count(), 0, 'the facts give their room to the glance');
    await p.focus(`${col(DIR)} .marxy-ex-body`);
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1);
  });
});

test('a glance whose column was closed by itself comes back on the same file with Space', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'a.md');
    await p.keyboard.press('Space');
    await landed(p, 'a.md');
    await p.evaluate(async () => { const panes = window.__marxyHandle.panes(); await panes.close(panes.panes[1]); });
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1);
    await p.focus(`${col(DIR)} .marxy-ex-body`);
    await p.keyboard.press('Space');
    await landed(p, 'a.md');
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
      await landed(p, 'a.md');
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

test('Enter gives the Side back from a glance whose file is drawn and whose opening is not over yet', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await p.evaluate(() => {
      const panes = window.__marxyHandle.panes();
      const open = panes.openIn.bind(panes);
      panes.openIn = async (...args) => {
        const pane = await open(...args);
        await new Promise((done) => { window.__settle = done; });
        return pane;
      };
    });
    await on(p, 'a.md');
    await p.keyboard.press('Space');
    await landed(p, 'a.md');
    // Past the rest that follows Space, which asks for the same file again.
    await p.waitForTimeout(400);
    await p.keyboard.press('Enter');
    await p.evaluate(() => window.__settle());
    await p.waitForFunction((f) => window.__marxyHandle.panes().panes.length === 1 && window.__marxyHandle.panes().focused.path() === f, `${DIR}/a.md`);
  });
});

test('Enter before the cursor has rested opens the file, and no glance comes up after it', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'b.txt');
    await p.keyboard.press('Space');
    await landed(p, 'b.txt');
    await holdReads(p, []);
    // The open that Enter asks for is slow, so the columns still stand when the cursor has rested.
    await p.evaluate((f) => {
      const shell = window.__marxyHandle.shell;
      const read = shell.readFile.bind(shell);
      const gate = new Promise((done) => { window.__glance.release = done; });
      shell.readFile = async (path, ...rest) => (path === f ? (await gate, read(path, ...rest)) : read(path, ...rest));
    }, `${DIR}/c.txt`);
    await restAfter(p, async () => { await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); }, 'c.txt');
    await p.evaluate(() => window.__glance.release());
    await p.waitForFunction((f) => window.__marxyHandle.panes().focused.path() === f, `${DIR}/c.txt`);
    assert.deepEqual(await p.evaluate(() => window.__glance.opens), [], 'nothing is glanced at once Enter has given the glance up');
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes.length), 1);
  });
});

test('Enter and o open a real tab in the explorer’s pane, read whole, and give the Side back', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    for (const key of ['Enter', 'o']) {
      await on(p, 'a.md');
      await p.keyboard.press('Space');
      await landed(p, 'a.md');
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
    await landed(p, 'd-big.txt');
    await p.waitForFunction(() => document.body.innerText.includes('first 2 MB'));
    const rest = await p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'readRest' && c.args[0].endsWith('d-big.txt')));
    assert.deepEqual(rest.map((c) => c.args[1]), [2 * 1024 * 1024], 'it asked for at most 2 MB');
    assert.equal(await p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'readFile' && c.args[0].endsWith('d-big.txt')).length), 0, 'the file was never read whole');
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
      shell.allow({ openFiles: true, reveal: true });
      shell.openInSystem = async (path, how) => void window.__order.push([how, path]);
    });
    await atGlance(p);
    await p.click(`${col(DIR)} [role="option"]:has-text("e.bin")`);
    await p.keyboard.press('Space');
    await p.waitForFunction(() => document.querySelector('[data-marxy-glance="card"]'));
    assert.match(await p.textContent('.marxy-gl-body'), /PNG/);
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

test('a file the system would not let be read says so in the glance', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await p.evaluate((dir) => window.__marxyHandle.shell.deny(`${dir}/c.txt`), DIR);
    await on(p, 'c.txt');
    await p.keyboard.press('Space');
    await p.waitForFunction((f) => window.__marxyHandle.panes().panes[1]?.path() === f && /could not be opened/i.test(window.__marxyHandle.panes().panes[1].host.innerText), `${DIR}/c.txt`);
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
    // The document's own writes: Marxy's state files (positions.json, layout.json) are written when they will.
    const writes = () => p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => /^write/.test(c.method) && !String(c.args[0]).startsWith('/data/')).length);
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

test('code is drawn highlighted, not as plain text', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'h-code.js');
    await p.keyboard.press('Space');
    await p.waitForFunction(() => window.__marxyHandle.panes().panes[1]?.host.querySelector('article .marxy-tok-keyword') !== null);
    assert.equal(await p.evaluate(() => window.__marxyHandle.panes().panes[1].host.querySelector('article .marxy-tok-keyword').textContent), 'const');
  });
});

for (const name of ['g-line.txt', 'd-big.txt']) {
  test(`${name} (2 MB or more) glances within its cut and the window stays usable`, async () => {
    await withGlance(async (p) => {
      await atGlance(p);
      await on(p, name);
      const t0 = Date.now();
      await p.keyboard.press('Space');
      await landed(p, name);
      if (name === 'g-line.txt') await p.waitForFunction(() => document.body.innerText.includes('start of a very long line'));
      console.log(`glance of ${name} landed in ${Date.now() - t0} ms`);
      const held = await p.evaluate(() => window.__marxyHandle.panes().panes[1].host.innerText.length);
      assert.ok(held > 0 && held <= 2 * 1024 * 1024 + 1024, `${name}: ${held} characters drawn`);
      // The window still answers: a key in the columns moves the cursor.
      await p.focus(`${col(DIR)} .marxy-ex-body`);
      const was = await cursor(p);
      await p.keyboard.press('ArrowUp');
      await p.waitForFunction(([d, n]) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent !== n, [DIR, was]);
    });
  });
}

/** The state files Marxy wrote when the window was quit: [path, text] for each. */
const quitWrites = async (p) => {
  await p.evaluate(() => window.__marxyHandle.shell.quit(0));
  return p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'writeFileAtomic').map((c) => [c.args[0], new TextDecoder().decode(c.args[1])]));
};
/** Glances m.md, scrolls it with the wheel, and waits for the scroll to be noted. */
async function glanceAndScroll(p) {
  await atGlance(p);
  await on(p, 'm.md');
  await p.keyboard.press('Space');
  await landed(p, 'm.md');
  const box = await p.evaluate(() => { const r = window.__marxyHandle.panes().panes[1].host.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await p.mouse.move(box.x, box.y);
  await p.mouse.wheel(0, 800);
  await p.waitForFunction(() => window.__marxyHandle.panes().panes[1].view.position().byteOffset > 0);
}

test('Compare reads the file from disk, not the glance’s cut copy of it', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'k.txt');
    await p.keyboard.press('Space');
    await landed(p, 'k.txt');
    const said = await p.evaluate(async ([a, b]) => {
      const { compareTwoFiles } = await import('/src/commands/compare.ts');
      const out = [];
      await compareTwoFiles(a, b, (text) => void out.push(text));
      return out;
    }, [`${DIR}/k2.txt`, `${DIR}/k.txt`]);
    assert.match(said.join(' '), /hold the same bytes/, 'two files of the same bytes are the same, whatever the glance holds');
  });
});

test('a glance is no column and no tab in layout.json', async () => {
  await withGlance(async (p) => {
    await glanceAndScroll(p);
    const layout = (await quitWrites(p)).filter(([path]) => /layout\.json$/.test(path));
    assert.ok(layout.length > 0, 'the layout was written');
    assert.ok(!layout.at(-1)[1].includes('m.md'), `the layout names the glanced file: ${layout.at(-1)[1]}`);
  });
});

test('a glance’s scroll place is never kept in positions.json', async () => {
  await withGlance(async (p) => {
    await glanceAndScroll(p);
    const writes = await quitWrites(p);
    assert.ok(!writes.some(([path, text]) => /positions\.json$/.test(path) && text.includes('m.md')), 'positions.json names the glanced file');
  });
});

test('scrolling the glance does not keep its tab, and closing the glance removes it', async () => {
  await withGlance(async (p) => {
    await glanceAndScroll(p);
    assert.deepEqual((await tabsOf(p)).filter((t) => t.name === 'm.md').map((t) => t.glance), [true], 'still a glance tab after the wheel');
    await p.focus(`${col(DIR)} .marxy-ex-body`);
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1);
    assert.equal((await tabsOf(p)).filter((t) => t.name === 'm.md').length, 0, 'the tab left the row');
  });
});

/** The explorer in the pane m.md was open in: m.md stays a tab of the row, and its glance is asked for. */
async function glanceOfOpenTab(p) {
  await p.evaluate((f) => window.__marxyHandle.open(f), `${DIR}/m.md`);
  await p.waitForFunction((f) => window.__marxyHandle.panes().focused.path() === f, `${DIR}/m.md`);
  await atGlance(p);
  assert.equal((await tabsOf(p)).filter((t) => t.name === 'm.md').length, 1, 'm.md is a tab of the row');
  await on(p, 'm.md');
  await p.keyboard.press('Space');
  await landed(p, 'm.md');
}

test('closing the glance of a file that is already a tab leaves that tab', async () => {
  await withGlance(async (p) => {
    await glanceOfOpenTab(p);
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1);
    assert.deepEqual((await tabsOf(p)).filter((t) => t.name === 'm.md').map((t) => t.glance), [false], 'the reader’s own tab is still there');
  });
});

test('Export does not export a glance’s cut copy: it says the file is to be opened first', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'k.txt');
    await p.keyboard.press('Space');
    await landed(p, 'k.txt');
    const box = await p.evaluate(() => { const r = window.__marxyHandle.panes().panes[1].host.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.mouse.click(box.x, box.y);
    await p.evaluate(async () => void (await window.__marxyHandle.commands().find((c) => c.id === 'document.export').run({})));
    await p.waitForFunction(() => /glance at the start of a file/.test(document.querySelector('.marxy-drawer .marxy-l-body[data-marxy-left="export"]')?.textContent ?? ''));
    assert.equal(await p.locator('.marxy-drawer [data-marxy-left-row="a:raw"]').count(), 0, 'nothing is offered to export');
  });
});

test('glancing a file whose note is past the cut does not move the note or rewrite notes.json', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'k3.txt');
    await p.keyboard.press('Space');
    await landed(p, 'k3.txt');
    // Notes follow a document's text a moment after it changes; nothing is waited for to happen, so a moment is given.
    await p.waitForTimeout(1500);
    const wrote = await p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => /^write/.test(c.method) && c.args[0] === '/data/notes.json').length);
    assert.equal(wrote, 0, 'notes.json was rewritten from the glance’s cut copy');
  });
});

test('a Latin-1 file is glanced as the shell decodes it, with nothing held for the path', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    // The desktop shell guesses Latin-1 from the bytes; the in-memory one reads UTF-8 only, so it is told what the guess gives.
    await p.evaluate(() => {
      const sh = window.__marxyHandle.shell;
      const was = sh.decodeText.bind(sh);
      sh.decodeText = async (bytes, chosen) => {
        const d = await was(bytes, chosen);
        return bytes.length === 13 && bytes[3] === 0xe9 ? { ...d, text: new TextEncoder().encode('café au lait\n') } : d;
      };
    });
    await on(p, 'l1.txt');
    await p.keyboard.press('Space');
    await landed(p, 'l1.txt');
    await p.waitForFunction(() => window.__marxyHandle.panes().panes[1].host.innerText.includes('café au lait'));
    assert.equal(await p.evaluate(async (f) => (await import('/src/document/encoding.ts')).heldEncoding(f) !== null, `${DIR}/l1.txt`), false, 'the glance holds no encoding state for the whole file');
  });
});

test('Source is refused on a glance: it stays in Read, and nothing becomes unsaved', async () => {
  await withGlance(async (p) => {
    await atGlance(p);
    await on(p, 'a.md');
    await p.keyboard.press('Space');
    await landed(p, 'a.md');
    const box = await p.evaluate(() => { const r = window.__marxyHandle.panes().panes[1].host.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.mouse.click(box.x, box.y);
    await p.evaluate(async () => {
      const side = window.__marxyHandle.panes().panes[1];
      await side.view.setMode('source');
      await side.view.setMode('source');
      await window.__marxyHandle.toggleMode();
    });
    const state = await p.evaluate(() => { const side = window.__marxyHandle.panes().panes[1]; return { mode: side.view.mode, editors: side.host.querySelectorAll('.cm-content').length, dirty: side.content.hasUnsavedChanges() }; });
    assert.deepEqual(state, { mode: 'rendered', editors: 0, dirty: false });
  });
});

test('an editor over any read-only store drops what is typed and says so', async () => {
  await withGlance(async (p) => {
    const out = await p.evaluate(async () => {
      const { createSourceEditor } = await import('/src/source/editor.ts');
      const buffer = window.__marxyHandle.document().snapshot().buffer;
      const typed = async (refusal) => {
        const parent = document.createElement('div');
        document.body.append(parent);
        const editor = await createSourceEditor({ parent, buffer, refusal });
        const before = editor.docText();
        editor.view.dispatch({ changes: { from: 0, insert: 'zzz' }, userEvent: 'input.type' });
        const after = editor.docText();
        editor.destroy();
        parent.remove();
        return { before, after };
      };
      return { readOnly: await typed(() => 'This store is read-only.'), editable: await typed(() => null) };
    });
    assert.equal(out.readOnly.after, out.readOnly.before, 'a read-only store takes no typing');
    assert.equal(out.editable.after, `zzz${out.editable.before}`, 'an ordinary one does');
  });
});

