// A panel of the left section that comes late: its code still loading, or its own reading still going, while the reader has
// gone on to something else. It shows what it was asked for, and leaves the page, the keys and Find to what was asked since;
// waited for, it does all it was asked. The slow part is held open and let go, never waited for by the clock.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { openBrowser } from './support/kit.mjs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const para = (n) => Array.from({ length: n }, (_, i) => `Plain words of paragraph ${i + 1}, own to this page.\n\n`).join('');
const HERE = '/w/here.md';
const HIT = '/w/hit.md';
const OTHER = '/w/other.md';
const FILES = {
  '/w/.git/HEAD': 'ref: refs/heads/main\n',
  [HERE]: `# Here\n\n- [ ] a task here\n\n${para(30)}`,
  [HIT]: `# Hit\n\n${para(30)}The needle lies in this line.\n\n${para(5)}`,
  [OTHER]: `# Other\n\n- [ ] a task there\n\n${para(30)}A thimble is on this line.\n\n`,
};

/** The app on here.md, with the code of each panel in `held` not loaded until `letCode()` (of all) or `letCode(id)`. */
async function late(held, fn, opts = {}) {
  const gates = new Map((held === null ? [] : [held].flat()).map((id) => {
    let open;
    return [id, { until: new Promise((resolve) => (open = resolve)), open }];
  }));
  const letCode = (id) => gates.forEach((gate, of) => (id === undefined || of === id) && gate.open());
  const launch = async () => {
    const browser = await openBrowser();
    return {
      close: () => browser.close(),
      async newPage(o) {
        const page = await browser.newPage(o);
        for (const [id, gate] of gates) {
          await page.route(new RegExp(`/src/left/panels/${id}\\.ts`), async (route) => {
            await gate.until;
            await route.continue();
          });
        }
        return page;
      },
    };
  };
  try {
    await withFrame({ files: FILES, open: [HERE], launch, ...opts }, (page, t) => fn(page, { ...t, letCode }));
  } finally {
    letCode();
  }
}

/** What the Search panel reads to find its matches waits until `letReading`; the Line's own search does not read this way. */
const holdReading = (page) => page.evaluate(() => {
  const { shell } = window.__marxyHandle;
  const peek = shell.peekFile ?? shell.readFile;
  const gate = new Promise((go) => (window.__letReading = go));
  window.__reading = 0;
  shell.peekFile = async (path) => {
    window.__reading++;
    await gate;
    return peek.call(shell, path);
  };
});
const letReading = (page) => page.evaluate(() => window.__letReading());

const LINE = '#marxy-palette .marxy-palette-query';
/** The Line on `query`, and Tab on the row whose words hold `words`: kept in the panel that owns it. */
async function keep(page, mod, query, words) {
  await page.keyboard.press(`${mod}+KeyP`);
  await page.locator(LINE).fill(query);
  const rows = () => page.evaluate(() => [...document.querySelectorAll('#marxy-palette .marxy-palette-row')].map((r) => `${r.classList.contains('marxy-palette-selected') || r.getAttribute('aria-selected') === 'true' ? '*' : ''}${r.textContent}`));
  await page.waitForFunction((w) => [...document.querySelectorAll('#marxy-palette .marxy-palette-row')].some((r) => r.textContent.includes(w)), words);
  for (let i = 0; i < 20 && !(await rows()).some((r) => r.startsWith('*') && r.includes(words)); i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => !document.getElementById('marxy-palette').open);
}
const keepNeedle = (page, mod) => keep(page, mod, '#needle', 'needle lies');

/** Two frames, the page settled, two frames more: whatever the panel asked of the page has been done. */
const done = (page) => page.evaluate(async () => {
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await frames();
  await window.__marxyHandle.panes().focused.view.settled();
  await frames();
});
const cursorOn = (page, row) => page.waitForFunction((k) => document.querySelector('.marxy-drawer .marxy-l-prow.marxy-l-cur')?.dataset.marxyLeftRow === k, row);
/** The Search panel has found the kept hit and its cursor is on it. */
const found = async (page) => {
  await cursorOn(page, `h:${HIT}:62`);
  await done(page);
};

const now = (page) => page.evaluate(() => {
  const h = window.__marxyHandle;
  const at = document.activeElement;
  const find = document.querySelector('.marxy-find-input');
  return {
    path: h.panes().focused.path(),
    top: Math.round(document.scrollingElement.scrollTop),
    selected: document.querySelector('.marxy-article .marxy-selected')?.textContent ?? null,
    keys: at?.closest('.marxy-drawer') ? 'panel' : at?.closest('.marxy-find') ? 'find' : at?.closest('#marxy-palette') ? 'line' : 'page',
    find: find ? find.value : null,
    /** Blocks a lens leaves out of the page. */
    hidden: [...document.querySelectorAll('.marxy-pane[data-marxy-focus] .marxy-article > [data-marxy-s], .marxy-article > [data-marxy-s]')].filter((el) => el.getClientRects().length === 0).length,
  };
});
const UNTOUCHED = { path: HERE, top: 0, selected: null, find: null, hidden: 0 };
const landed = (page, path) => page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p && document.title.includes(p.split('/').pop()), path);

/** The two ways a panel is late: each is held before the reader asks, and let go after what they did next. */
const LATE = [
  ['its code still loading', 'search', async () => {}, async (_page, letCode) => letCode()],
  ['its reading still going', null, holdReading, letReading],
];

for (const [how, held, hold, go] of LATE) {
  /** Tab keeps the hit, `then` is done while the panel is late, and the panel is let go and answers. */
  const kept = (then, opts) => late(held, async (page, { mod, letCode }) => {
    await hold(page);
    await keepNeedle(page, mod);
    if (!held) await page.waitForFunction(() => window.__reading > 0);
    await then(page, { mod, answer: async () => { await go(page, letCode); await found(page); } });
  }, opts);

  test(`Search, ${how}: waited for, the page goes to the hit, Find has its words and the panel the keys`, () => kept(async (page, { answer }) => {
    await answer();
    await landed(page, HIT);
    await page.waitForFunction(() => document.querySelector('.marxy-article .marxy-selected') !== null);
    const at = await now(page);
    assert.match(at.selected, /needle lies/);
    assert.ok(at.top > 0, 'the hit is far down its page');
    assert.deepEqual([at.keys, at.find], ['panel', 'needle']);
  }));

  test(`Search, ${how}: after Escape the page stays and has the keys`, () => kept(async (page, { answer }) => {
    await page.keyboard.press('Escape');
    await answer();
    assert.deepEqual(await now(page), { ...UNTOUCHED, keys: 'page' });
    await page.waitForFunction(() => document.querySelector('.marxy-drawer input[data-marxy-left-field="search-q"]')?.value === 'needle');
  }));

  test(`Search, ${how}: Find opened meanwhile keeps the page, the keys and its own words`, () => kept(async (page, { mod, answer }) => {
    await page.keyboard.press(`${mod}+KeyF`);
    await page.waitForSelector('.marxy-find-input');
    await page.keyboard.type('paragraph 2');
    await answer();
    await page.keyboard.type('1');
    const { path, keys, find } = await now(page);
    assert.deepEqual({ path, keys, find }, { path: HERE, keys: 'find', find: 'paragraph 21' });
  }));

  test(`Search, ${how}: the Line opened meanwhile keeps the keys, and the page stays`, () => kept(async (page, { mod, answer }) => {
    await page.keyboard.press(`${mod}+KeyP`);
    await page.locator(LINE).fill('oth');
    await answer();
    await page.keyboard.type('er');
    assert.equal(await page.locator(LINE).inputValue(), 'other');
    assert.deepEqual(await now(page), { ...UNTOUCHED, keys: 'line' });
  }));

  test(`Search, ${how}: the Line opened and closed again meanwhile, the page stays`, () => kept(async (page, { mod, answer }) => {
    await page.keyboard.press(`${mod}+KeyP`);
    await page.waitForFunction(() => document.getElementById('marxy-palette').open);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('marxy-palette').open);
    await answer();
    // The Line gives the keys back to what had them: the panel's rows, but not a panel that was not there yet.
    assert.deepEqual(await now(page), { ...UNTOUCHED, keys: held ? 'page' : 'panel' });
  }));

  test(`Search, ${how}: a press on the page keeps the page and the keys`, () => kept(async (page, { answer }) => {
    await page.click('.marxy-article p >> nth=2');
    await answer();
    const { path, top, keys, find } = await now(page);
    assert.deepEqual({ path, top, keys, find }, { path: HERE, top: 0, keys: 'page', find: null });
  }));

  test(`Search, ${how}: a tab changed and changed back keeps the page and the keys`, () => kept(async (page, { answer }) => {
    for (const path of [OTHER, HERE]) {
      await page.evaluate((p) => window.__marxyHandle.open(p), path);
      await landed(page, path);
    }
    await answer();
    const { path, selected, find } = await now(page);
    assert.deepEqual({ path, selected, find }, { path: HERE, selected: null, find: null });
  }));

  test(`Search, ${how}: the other pane focused meanwhile, neither pane is moved`, () => kept(async (page, { mod, answer }) => {
    await page.keyboard.press(`${mod}+Alt+ArrowRight`);
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.slot === 1);
    await answer();
    const shown = () => page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => p.path()));
    assert.deepEqual(await shown(), [HERE, OTHER]);
    assert.equal((await now(page)).keys, 'page');
  }, { open: [HERE, OTHER] }));
}

test('Search, its code still loading: the pane it was asked over closed, the one that stays is not moved', () => late('search', async (page, { mod, letCode }) => {
  await keepNeedle(page, mod);
  await page.evaluate(() => window.__marxyHandle.panes().close(window.__marxyHandle.panes().focused));
  await page.waitForFunction(() => window.__marxyHandle.panes().panes.length === 1);
  letCode();
  await found(page);
  const { path, find, selected } = await now(page);
  assert.notEqual(path, HIT);
  assert.deepEqual([find, selected], [null, null]);
}, { open: [HERE, OTHER] }));

test('Search asked for twice while its code loads does the second thing asked, and only that', () => late('search', async (page, { mod, letCode }) => {
  await keepNeedle(page, mod);
  await keep(page, mod, '#thimble', 'thimble is on');
  await page.evaluate(() => {
    const opened = (window.__opened = []);
    const h = window.__marxyHandle;
    const open = h.panes().focused.content.open;
    h.panes().focused.content.open = (path, o) => (opened.push(path), open(path, o));
  });
  letCode();
  await landed(page, OTHER);
  await cursorOn(page, `h:${OTHER}:64`);
  await done(page);
  const at = await now(page);
  assert.deepEqual([at.path, at.keys, at.find], [OTHER, 'panel', 'thimble']);
  assert.ok(!(await page.evaluate(() => window.__opened)).includes(HIT), 'the first is never gone to');
}));

test('Search asked for twice, the first still reading: the second is ready first, and the first changes nothing after', () => late(null, async (page, { mod }) => {
  await holdReading(page);
  await keepNeedle(page, mod);
  await page.waitForFunction(() => window.__reading > 0);
  // The second reads at once; only the first is still held.
  await page.evaluate(() => {
    const { shell } = window.__marxyHandle;
    shell.peekFile = (path) => shell.readFile(path);
  });
  await keep(page, mod, '#thimble', 'thimble is on');
  await landed(page, OTHER);
  await cursorOn(page, `h:${OTHER}:64`);
  await done(page);
  const before = await now(page);
  await letReading(page);
  await done(page);
  assert.deepEqual(await now(page), before);
  assert.deepEqual([before.path, before.keys, before.find], [OTHER, 'panel', 'thimble']);
}));

test('Search, its reading still going: other words typed in its field are looked for, and the page stays', () => late(null, async (page, { mod }) => {
  await holdReading(page);
  await keepNeedle(page, mod);
  await page.waitForFunction(() => window.__reading > 0);
  await page.keyboard.press('/');
  await page.keyboard.type('needle lies');
  await letReading(page);
  await page.waitForFunction((k) => document.querySelector(`.marxy-drawer .marxy-l-prow[data-marxy-left-row="${k}"]`), `h:${HIT}:62`);
  await done(page);
  assert.deepEqual(await now(page), { ...UNTOUCHED, keys: 'panel' });
  assert.equal(await page.evaluate(() => document.activeElement.value), 'needle lies');
}));

for (const then of ['Escape', 'Find']) {
  test(`a step in Search to a file slow to read, then ${then}: the file opens, and Find is not given the panel's words`, () => late(null, async (page, { mod }) => {
    await keep(page, mod, '#a task', 'a task here');
    await cursorOn(page, `h:${HERE}:2`);
    await done(page);
    await page.evaluate(() => {
      const { shell } = window.__marxyHandle;
      const read = shell.readFile;
      const gate = new Promise((go) => (window.__letRead = go));
      shell.readFile = async (path) => {
        window.__asked = path;
        await gate;
        return read.call(shell, path);
      };
    });
    // Over the next file's own row to its hit.
    await page.keyboard.press('j');
    await page.keyboard.press('j');
    await page.waitForFunction((p) => window.__asked === p, OTHER);
    if (then === 'Escape') await page.keyboard.press('Escape');
    else {
      await page.keyboard.press(`${mod}+KeyF`);
      await page.waitForFunction(() => document.activeElement?.matches('.marxy-find-input'));
      await page.keyboard.type('paragraph');
    }
    await page.evaluate(() => window.__letRead());
    await landed(page, OTHER);
    await done(page);
    const { keys, find } = await now(page);
    assert.notEqual(keys, 'panel');
    assert.notEqual(find, 'a task');
  }));
}

test('a lens kept in Metadata is laid on the file it was asked for, and only there', async () => {
  await late('metadata', async (page, { mod, letCode }) => {
    await keep(page, mod, '%', 'ask');
    letCode();
    await cursorOn(page, 'l:tasks');
    const at = await now(page);
    assert.deepEqual([at.path, at.keys], [HERE, 'panel']);
    assert.ok(at.hidden > 20, `the lens leaves the blocks with no task out (${at.hidden})`);
  });
  await late('metadata', async (page, { mod, letCode }) => {
    await keep(page, mod, '%', 'ask');
    await page.evaluate((p) => window.__marxyHandle.open(p), OTHER);
    await landed(page, OTHER);
    letCode();
    await page.waitForSelector('.marxy-drawer .marxy-l-body[data-marxy-left="metadata"] .marxy-l-prow');
    await done(page);
    const at = await now(page);
    assert.deepEqual([at.path, at.hidden], [OTHER, 0], 'every block of the newer file is there');
  });
  await late('metadata', async (page, { mod, letCode }) => {
    await keep(page, mod, '%', 'ask');
    await page.keyboard.press('Escape');
    letCode();
    await page.waitForSelector('.marxy-drawer .marxy-l-body[data-marxy-left="metadata"] .marxy-l-prow');
    await done(page);
    assert.deepEqual(await now(page), { ...UNTOUCHED, keys: 'page' });
  });
});

const PANELS = ['places', 'metadata', 'outline', 'links', 'search', 'transforms', 'export', 'versions', 'notes'];
for (const [then, keys] of [['waited for', 'panel'], ['Escape', 'page'], ['Find', 'find']]) {
  test(`every panel, its code still loading, ${then}: the ${keys} has the keys`, () => late(PANELS.filter((id) => id !== 'metadata'), async (page, { mod, letCode }) => {
    for (const id of PANELS.filter((x) => x !== 'metadata')) {
      await page.focus('.marxy-pane[data-marxy-pane="0"]');
      await page.evaluate((id) => window.__marxyHandle.frame().left.show(id), id);
      if (then === 'Escape') await page.keyboard.press('Escape');
      if (then === 'Find') {
        await page.keyboard.press(`${mod}+KeyF`);
        await page.waitForFunction(() => document.activeElement?.matches('.marxy-find-input'));
      }
      letCode(id);
      await page.waitForFunction((id) => document.querySelector(`.marxy-drawer .marxy-l-body[data-marxy-left="${id}"]`)?.childElementCount > 0, id);
      await done(page);
      assert.equal((await now(page)).keys, keys, id);
    }
  }, { frame: { leftPanel: 'metadata' } }));
}

test('Tab into a panel still loading, then Escape: the page has the keys; what is typed while it loads does nothing to the page', () => late('outline', async (page, { letCode }) => {
  await page.focus('.marxy-pane[data-marxy-pane="0"]');
  await page.evaluate(() => window.__marxyHandle.frame().left.show('outline', undefined, false));
  await page.keyboard.press('Tab');
  await page.keyboard.type('jjd');
  assert.deepEqual(await now(page), { ...UNTOUCHED, keys: 'panel' });
  await page.keyboard.press('Escape');
  letCode();
  await page.waitForSelector('.marxy-drawer .marxy-l-body[data-marxy-left="outline"] .marxy-l-prow');
  await done(page);
  assert.equal((await now(page)).keys, 'page');
  // With nothing late, Escape means what it did: in the panel it gives the keys back.
  await page.keyboard.press('Tab');
  assert.equal((await now(page)).keys, 'panel');
  await page.keyboard.press('Escape');
  assert.equal((await now(page)).keys, 'page');
}));

const inPanel = (page, id) => page.waitForFunction((i) => document.querySelector(`.marxy-drawer .marxy-l-body[data-marxy-left="${i}"]`), id);
for (const [what, slow, ask] of [
  ['a panel', '/src/left/panels/transforms.ts', () => window.__marxyHandle.frame().left.show('transforms')],
  ['Settings', '/src/frame/branches/settings.ts', () => window.__marxyHandle.frame().left.openExtra('settings')],
]) {
  /** `what` asked for, and another panel shown by its name on the rail while it loads; then it arrives. */
  const reached = (id, use) => late(null, async (page) => {
    let go;
    const gate = new Promise((resolve) => (go = resolve));
    await page.route((url) => url.pathname.endsWith(slow), async (route) => {
      await gate;
      await route.continue();
    });
    const [asked] = await Promise.all([page.waitForRequest((r) => r.url().includes(slow)), page.evaluate(ask)]);
    await page.click(`.marxy-rail button[data-marxy-left="${id}"]`);
    await inPanel(page, id);
    await use(page, async () => {
      go();
      await (await asked.response()).finished();
      await done(page);
    });
  });

  test(`${what} still loading, and Outline shown by its name on the rail: the keys stay on the row pressed there`, () => reached('outline', async (page, answer) => {
    await page.click('.marxy-drawer .marxy-l-body .marxy-l-prow >> nth=0');
    assert.equal((await now(page)).keys, 'panel');
    await answer();
    assert.equal((await now(page)).keys, 'panel');
  }));

  test(`${what} still loading, and Search shown by its name on the rail: what is typed goes on into its field`, () => reached('search', async (page, answer) => {
    await page.click('.marxy-drawer input[data-marxy-left-field="search-q"]');
    await page.keyboard.type('para');
    await answer();
    await page.keyboard.type('graph');
    assert.equal(await page.inputValue('.marxy-drawer input[data-marxy-left-field="search-q"]'), 'paragraph');
  }));
}

test('a panel whose code cannot be loaded gives the keys back to the page', () => late(null, async (page) => {
  await page.route(/\/src\/left\/panels\/links\.ts/, (route) => route.abort());
  await page.focus('.marxy-pane[data-marxy-pane="0"]');
  await page.evaluate(() => window.__marxyHandle.frame().left.show('links'));
  await page.waitForFunction(() => /could not be loaded/.test(document.querySelector('.marxy-notice, [role="status"]')?.textContent ?? ''));
  assert.equal((await now(page)).keys, 'page');
}));

test('Settings still loading in the drawer: after Find it does not take the keys, waited for it has them', () => late(null, async (page, { mod }) => {
  let go;
  const gate = new Promise((resolve) => (go = resolve));
  await page.route(/\/src\/frame\/branches\/settings\.ts/, async (route) => {
    await gate;
    await route.continue();
  });
  await page.evaluate(() => window.__marxyHandle.frame().left.openExtra('settings'));
  await page.keyboard.press(`${mod}+KeyF`);
  await page.waitForFunction(() => document.activeElement?.matches('.marxy-find-input'));
  go();
  await page.waitForSelector('.marxy-drawer[data-marxy-branch="settings"] input');
  await done(page);
  assert.equal((await now(page)).keys, 'find');
  await page.evaluate(() => window.__marxyHandle.frame().left.openExtra('settings'));
  await page.waitForFunction(() => document.activeElement?.closest('.marxy-drawer .marxy-l-host') !== null);
}));
