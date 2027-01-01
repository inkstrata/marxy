// Search and Transforms in WebKit: Find with Aa, .* and word over this file, its folder or
// every place; ticks; J K walking the matches with the page following; Enter on a hit; staging a replace across files,
// each file its own undo, nothing written; the patch peeked first; saved searches; the transforms' counts, Selection,
// staging, the page marks, the invisible characters asked about.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { drawerShows, fileText, skip, withFrame } from './support/frame.mjs';
import { holdBudget, idle } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const PLAN = '/w/plans/tidemark-1.0-release-plan.md';
const PATCH = '/w/patches/0002-watcher-debounce.patch';
const JSONF = '/w/data/services.json';
const LOG = '/w/logs/indexer-2026-10-14.log';
const TALK = '/w/transcripts/2026-10-14-session.jsonl';
const VEND = '/w/vendor/vendor-drop-notes.md';
const BIN = '/w/data/blob.bin';

const VEND_TEXT = [
  '# Vendor drop notes\r\n',
  '\r\n',
  'The runner takes the drop at nine.\r\n',
  '\r\n',
  'A runner​ checks the seal.\r\n',
  '\n',
  '## Steps\n',
  '\n',
  '1. Load the runner.\n',
  '2. Sign the sheet.\n',
  '\n',
  'The second runner waits  \n',
  'at the gate.\t\n',
  '\n',
  '## After\n',
  '\n',
  'Pay the fee.\n',
  '\n',
  'The last runner leaves.   \n',
  'Done. ',
].join('');

const FILES = {
  '/w/.git/HEAD': 'ref: refs/heads/main\n',
  [PLAN]: [
    '# Tidemark 1.0 release plan',
    '',
    'The watcher debounce is set by max_wait_ms in the config.',
    '',
    '## Watcher',
    '',
    'Watcher settings: max_wait_ms = 250 and max_wait_ms_floor = 10.',
    'Raise max_wait_ms only after the soak.',
    '',
    '- keep max_wait_ms under the budget',
    '- the maximum is 1 s; max is a hard cap',
    '',
    'Rollback: put max_wait_ms back.',
    '',
  ].join('\n'),
  [PATCH]: '--- a/src/watcher.ts\n+++ b/src/watcher.ts\n@@ -1,3 +1,3 @@\n-const max_wait_ms = 100;\n+const max_wait_ms = 250;\n export { max_wait_ms };\n',
  [JSONF]: '{\n  "watcher": { "max_wait_ms": 250 },\n  "indexer": { "max_wait_ms": 500 },\n  "notes": "max_wait_ms is in ms"\n}\n',
  [LOG]: '2026-10-14T08:00:00Z INFO watcher start max_wait_ms=250\n2026-10-14T08:00:01Z WARN burst over max_wait_ms\n2026-10-14T08:00:02Z INFO done\n',
  [TALK]: '{"role":"user","text":"why is max_wait_ms 250?"}\n{"role":"assistant","text":"the Watcher"}\n',
  [VEND]: VEND_TEXT,
  [BIN]: '\u0000\u0001\u0002binary\u0000',
};
const PATHS = [PLAN, PATCH, JSONF, LOG, TALK, VEND];

/** Lines holding a match, counted by hand over every text file. */
const byHand = (src, flags) => {
  const re = new RegExp(src, flags);
  let n = 0;
  for (const p of PATHS) for (const l of FILES[p].split(/\r\n|\n|\r/)) if (re.test(l)) n++;
  return n;
};
const diffLines = (a, b) => {
  const x = a.split('\n');
  const y = b.split('\n');
  const out = [];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) out.push(i);
  return out;
};

const show = (page, id, arg) => page.evaluate(([id, arg]) => window.__marxyHandle.frame().left.show(id, arg), [id, arg]);
const search = async (page, q, scope) => {
  await show(page, 'search', { q, scope });
  await drawerShows(page, 'search');
};
/** The count the list's head says, as [matches, files]; [0, 0] when it says none. */
const countNow = () => {
  const s = document.querySelector('.marxy-drawer .marxy-l-body .marxy-l-sec span');
  const m = s && /^([\d,]+) match(?:es)? in ([\d,]+) file/.exec(s.textContent);
  return m ? [Number(m[1].replace(/,/g, '')), Number(m[2])] : [0, 0];
};
const count = (page) => page.evaluate(countNow);
/** The count once it says `want`: the search reads files after the list is drawn. */
async function countIs(page, want, what) {
  await page
    .waitForFunction(([src, want]) => JSON.stringify(new Function(`return (${src})()`)()) === want, [countNow.toString(), JSON.stringify(want)])
    .catch(() => {});
  assert.deepEqual(await count(page), want, what);
}
const opt = (page, label) => page.locator('.marxy-drawer .marxy-l-opt button', { hasText: label }).click();
const cur = (page) => page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-prow.marxy-l-cur')?.dataset.marxyLeftRow ?? null);
const blur = (page) => page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
/** The panel's keys, then j until the cursor rests on row `k`. */
async function goRow(page, k, from = 'start') {
  if (from === 'start') await page.evaluate(() => document.querySelector('.marxy-drawer').focus());
  for (let i = 0; i < 80 && (await cur(page)) !== k; i++) await page.keyboard.press('j');
  assert.equal(await cur(page), k, `the cursor reaches ${k}`);
}
/** Each file's text as the app holds it now (its store, else disk), and its disk bytes. */
const texts = (page) =>
  page.evaluate(async (paths) => {
    const h = window.__marxyHandle;
    const out = {};
    for (const p of paths) {
      const s = h.panes().stores.held(p);
      const disk = new TextDecoder().decode(await h.shell.readFile(p));
      out[p] = { text: s ? new TextDecoder().decode(s.snapshot().buffer.bytes) : disk, disk };
    }
    return out;
  }, PATHS);
const undoIn = (page, path) => page.evaluate((p) => window.__marxyHandle.panes().stores.held(p)?.undo(), path);
const notices = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent).join(' | '));
const asOf = (page, k) =>
  page.evaluate((k) => {
    const r = document.querySelector(`.marxy-drawer [data-marxy-left-row="${CSS.escape(k)}"]`);
    return r ? { as: r.querySelector('.marxy-l-as')?.textContent ?? '', dim: r.classList.contains('marxy-l-dim') } : null;
  }, k);
/** Transforms shown, its counts worked out. */
async function transforms(page) {
  await show(page, 'transforms');
  await drawerShows(page, 'transforms');
  await page.waitForFunction(() => {
    const rows = [...document.querySelectorAll('.marxy-drawer .marxy-l-prow[data-marxy-left-row^="t:"] .marxy-l-as')];
    return rows.length > 0 && rows.every((r) => r.textContent !== '…');
  });
}
const vendText = (page) => page.evaluate((p) => new TextDecoder().decode(window.__marxyHandle.panes().stores.held(p).snapshot().buffer.bytes), VEND);

test('Search: max_wait_ms everywhere is 14 matches in 5 files, the open file first', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await search(page, 'max_wait_ms', 'grep');
    await countIs(page, [14, 5], 'matches and files');
    const s = await page.evaluate(() => ({
      subject: document.querySelector('.marxy-drawer .marxy-l-subject').textContent,
      groups: [...document.querySelectorAll('.marxy-drawer .marxy-l-prow')].map((r) => r.dataset.marxyLeftRow).filter((k) => k.startsWith('g:')).map((k) => k.slice(2)),
      focus: document.activeElement.dataset.marxyLeftField,
      marks: [...document.querySelectorAll('.marxy-drawer .marxy-l-hit mark')].map((m) => m.textContent),
    }));
    assert.equal(s.subject, 'w', 'the head names where it searches');
    assert.equal(s.groups.length, 5, 'five file rows');
    assert.equal(s.groups[0], PLAN, 'the open file comes first');
    assert.equal(s.focus, 'search-q', 'the Find field has the focus');
    assert.ok(s.marks.length > 0 && s.marks.every((m) => m === 'max_wait_ms'), 'the matched words are marked');
  });
});

test('Search: This file gives 5 for the release plan; the In control widens it again', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await search(page, 'max_wait_ms', 'find');
    await countIs(page, [5, 1], 'This file');
    assert.equal(await page.textContent('.marxy-drawer .marxy-l-subject'), 'tidemark-1.0-release-plan.md');
    await page.locator('.marxy-drawer .marxy-l-sg button', { hasText: 'plans/' }).click();
    await countIs(page, [5, 1], 'its folder');
    await page.locator('.marxy-drawer .marxy-l-sg button', { hasText: /^w$/ }).click();
    await countIs(page, [14, 5], 'every place again');
  });
});

test('Search: Aa, word and .* each change the count as a hand count says', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await search(page, 'watcher', 'grep');
    const anyCase = byHand('watcher', 'i');
    const exact = byHand('watcher', '');
    assert.notEqual(anyCase, exact, 'the sample has watcher in more than one case');
    const lines = async (want) => {
      await page.waitForFunction(([src, want]) => new Function(`return (${src})()`)()[0] === want, [countNow.toString(), want]).catch(() => {});
      return (await count(page))[0];
    };
    assert.equal(await lines(anyCase), anyCase, 'watcher, any case');
    await opt(page, 'Aa');
    assert.equal(await lines(exact), exact, 'watcher with Aa');
    await search(page, 'max', 'grep');
    const loose = byHand('max', 'i');
    const word = byHand('\\bmax\\b', 'i');
    assert.notEqual(loose, word);
    await countIs(page, [loose, 5], 'max anywhere');
    await opt(page, 'word');
    await countIs(page, [word, 1], 'max as a word');
    await search(page, 'max.wait', 'grep');
    assert.equal(await page.waitForFunction(() => /Nothing in w holds that/.test(document.querySelector('.marxy-drawer .marxy-l-body').textContent)).then(() => true), true, 'max.wait as plain text is in no file');
    await opt(page, '.*');
    await countIs(page, [14, 5], 'max.wait as a regular expression');
  });
});

test('Search: a press on word while the result lands still turns word on', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await search(page, 'max', 'find');
    await countIs(page, [6, 1], 'max anywhere in this file');
    const word = page.locator('.marxy-drawer .marxy-l-opt button', { hasText: 'word' });
    const box = await word.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    // The panel draws again between the press and the release, as it does when a search's result arrives.
    await page.evaluate(() => window.__marxyHandle.frame().left.draw());
    await page.mouse.up();
    assert.equal(await word.getAttribute('aria-pressed'), 'true', 'the press was not lost');
    await countIs(page, [1, 1], 'max as a word in this file');
  });
});

test('Search: the log and the transcript start unticked; Space on a file row flips it', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await search(page, 'max_wait_ms', 'grep');
    await countIs(page, [14, 5]);
    const ck = () =>
      page.evaluate(() =>
        Object.fromEntries([...document.querySelectorAll('.marxy-drawer .marxy-l-prow')].filter((r) => r.dataset.marxyLeftRow.startsWith('g:')).map((r) => [r.dataset.marxyLeftRow.slice(2), r.querySelector('.marxy-l-ck').classList.contains('marxy-l-on')])),
      );
    const a = await ck();
    assert.deepEqual([a[PLAN], a[PATCH], a[JSONF], a[LOG], a[TALK]], [true, true, true, false, false], 'plan, patch, json ticked; log, transcript not');
    assert.equal(await page.evaluate(() => /Stage \d/.test(document.querySelector('.marxy-drawer').textContent)), false, 'no Replace section while Replace is empty');
    const rowText = (path) => page.evaluate((p) => document.querySelector(`.marxy-drawer [data-marxy-left-row="g:${p}"]`).textContent, path);
    assert.match(await rowText(LOG), /a log: Replace leaves it alone until ticked/, 'an unticked log says why');
    assert.match(await rowText(TALK), /JSON Lines: Replace leaves it alone until ticked/, 'so does a transcript');
    assert.doesNotMatch(await rowText(PLAN), /leaves it alone/, 'a ticked file says nothing');
    await goRow(page, `g:${LOG}`);
    await page.keyboard.press('Space');
    await page.waitForFunction((p) => document.querySelector(`.marxy-drawer [data-marxy-left-row="g:${p}"] .marxy-l-ck.marxy-l-on`), LOG);
    assert.equal((await ck())[LOG], true, 'Space ticked the log');
    assert.doesNotMatch(await rowText(LOG), /leaves it alone/, 'ticked, the reason goes');
  });
});

test('Search: an open credential file is not searched in the scope of its folder', async () => {
  const NPM = '/w/plans/.npmrc';
  await withFrame({ files: { ...FILES, [NPM]: '//registry.example/:_authToken=max_wait_ms\n' }, open: [PLAN] }, async (page) => {
    await page.evaluate(async (p) => {
      const panes = window.__marxyHandle.panes();
      await panes.openIn('other', p);
      panes.focus(panes.panes[0]);
    }, NPM);
    await search(page, 'max_wait_ms', 'find');
    await countIs(page, [5, 1], 'This file');
    await page.locator('.marxy-drawer .marxy-l-sg button', { hasText: 'plans/' }).click();
    await countIs(page, [5, 1], 'its folder leaves the open .npmrc out');
  });
});

test('Search: J on the hits opens each file at its line, lit, and the panel keeps the focus', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await search(page, 'max_wait_ms', 'grep');
    await countIs(page, [14, 5]);
    await page.keyboard.press('ArrowDown');
    const first = (await page.evaluate((p) => [...document.querySelectorAll('.marxy-drawer .marxy-l-prow')].map((r) => r.dataset.marxyLeftRow).find((k) => k.startsWith(`h:${p}:`)), PLAN));
    await goRow(page, first, 'here');
    const line = Number(first.split(':').pop());
    await page.waitForFunction(() => window.__marxyHandle.selection.state().selection.kind !== 'none');
    const on = await page.evaluate(() => {
      const h = window.__marxyHandle;
      const sel = h.selection.state().selection;
      const src = sel.kind === 'node' ? sel.node.src : sel.range;
      const bytes = h.document().snapshot().buffer.bytes;
      const lineOf = (b) => bytes.subarray(0, b).filter((x) => x === 10).length;
      return [lineOf(src.start), lineOf(Math.max(src.start, src.end - 1))];
    });
    assert.ok(on[0] <= line && line <= on[1], `the page cursor holds line ${line + 1}: ${on}`);
    for (let i = 0; i < 20 && !(await cur(page))?.startsWith(`h:${PATCH}`); i++) await page.keyboard.press('j');
    assert.ok((await cur(page))?.startsWith(`h:${PATCH}`), 'reached a hit in the patch');
    await page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, PATCH);
    await idle(page);
    const s = await page.evaluate(() => ({ q: document.querySelector('.marxy-find-input')?.value ?? null, inDrawer: !!document.activeElement?.closest('.marxy-drawer') }));
    assert.equal(s.q, 'max_wait_ms', 'the find is lit on the page');
    assert.equal(s.inDrawer, true, 'focus stayed in the panel');
  });
});

test('Search: staging a replace changes exactly the ticked files, each match, and writes nothing', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await search(page, 'max_wait_ms', 'grep');
    await countIs(page, [14, 5]);
    await page.fill('.marxy-drawer input[data-marxy-left-field="search-r"]', 'max_burst_ms');
    await page.waitForFunction(() => /^Stage/.test(document.querySelector('.marxy-drawer .marxy-l-btns button.marxy-l-pri')?.textContent ?? ''));
    assert.equal(await page.textContent('.marxy-drawer .marxy-l-btns button.marxy-l-pri'), 'Stage 11 places in 3 files', 'the button says what it will stage');
    const before = await texts(page);
    await page.click('.marxy-drawer .marxy-l-btns button.marxy-l-pri');
    await page.waitForFunction(() => /Staged/.test([...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent).join(' ')));
    const after = await texts(page);
    const touched = [PLAN, PATCH, JSONF];
    for (const p of PATHS) {
      const want = touched.includes(p) ? before[p].text.replace(/max_wait_ms/g, 'max_burst_ms') : before[p].text;
      assert.equal(after[p].text, want, `${p}: ${touched.includes(p) ? 'replaced as by hand' : 'unchanged'}`);
      assert.equal(after[p].disk, before[p].disk, `${p}: nothing written`);
    }
    assert.match(await notices(page), /Staged 11 places in 3 files.*The files are not changed until (Ctrl\+S|⌘S)/, 'the notice says the files are not changed until Save');
    for (const p of touched) {
      await undoIn(page, p);
      assert.equal((await texts(page))[p].text, before[p].text, `${p}: one undo step gives its bytes back`);
    }
  });
});

test('Search: U in each staged file restores it; a file no pane showed opens with its staged change', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page, { mod }) => {
    await search(page, 'max_wait_ms', 'grep');
    await countIs(page, [14, 5]);
    await page.fill('.marxy-drawer input[data-marxy-left-field="search-r"]', 'max_burst_ms');
    const before = await texts(page);
    await page.click('.marxy-drawer .marxy-l-btns button.marxy-l-pri');
    await page.waitForFunction(() => /Staged/.test([...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent).join(' ')));
    assert.match(await page.textContent('.marxy-drawer .marxy-l-body'), /3 files have unsaved changes/, 'the panel says how many files have unsaved changes');
    for (const p of [PATCH, PLAN]) {
      // Leaving a staged file asks nothing: its store is kept, changes and all.
      await page.evaluate((p) => window.__marxyHandle.open(p), p);
      await page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, p);
      assert.equal(await page.evaluate(() => document.querySelectorAll('.marxy-notice-text').length > 0 && /without saving/.test(document.body.textContent)), false, 'no unsaved-changes question');
      assert.ok((await page.evaluate((p) => new TextDecoder().decode(window.__marxyHandle.panes().focused.content.store().snapshot().buffer.bytes), p)).includes('max_burst_ms'), `${p} opens with its staged change`);
      await blur(page);
      // u is the Markdown cursor's undo; the patch is a reading of its own, where the window's undo is Mod+Z.
      await page.keyboard.press(p === PLAN ? 'u' : `${mod}+z`);
      await page.waitForFunction(([p, t]) => new TextDecoder().decode(window.__marxyHandle.panes().stores.held(p).snapshot().buffer.bytes) === t, [p, before[p].text]);
    }
    // The json no pane shows: its group's u.
    await show(page, 'search', { q: 'max_burst_ms', scope: 'grep' });
    await countIs(page, [3, 1], 'only the json still says max_burst_ms');
    await goRow(page, `g:${JSONF}`);
    await page.keyboard.press('u');
    await page.waitForFunction(([p, t]) => new TextDecoder().decode(window.__marxyHandle.panes().stores.held(p)?.snapshot().buffer.bytes ?? new Uint8Array()) === t || window.__marxyHandle.panes().stores.held(p) === null, [JSONF, before[JSONF].text]);
    assert.equal((await texts(page))[JSONF].text, before[JSONF].text, 'the json is back to its bytes');
    assert.equal(await page.evaluate((p) => window.__marxyHandle.panes().stores.held(p), JSONF), null, 'and, clean again, no longer held');
  });
});

test('Search: Enter on one hit replaces that line only, staged', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await search(page, 'max_wait_ms', 'grep');
    await countIs(page, [14, 5]);
    await page.fill('.marxy-drawer input[data-marxy-left-field="search-r"]', 'max_burst_ms');
    const before = await texts(page);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('j');
    const k = await cur(page);
    assert.ok(k?.startsWith(`h:${PLAN}:`), `on the first hit of the plan: ${k}`);
    await idle(page);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => /Replaced on line/.test([...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent).join(' ')));
    const after = await texts(page);
    const l = Number(k.split(':').pop());
    assert.deepEqual(diffLines(before[PLAN].text, after[PLAN].text), [l], "one line changed, the hit's");
    assert.ok(after[PLAN].text.split('\n')[l].includes('max_burst_ms'));
    assert.deepEqual(PATHS.filter((p) => p !== PLAN && before[p].text !== after[p].text), [], 'no other file changed');
    assert.equal(after[PLAN].disk, before[PLAN].disk, 'nothing written');
  });
});

test('Search: a replace on the vendor notes keeps CRLF lines and the missing final newline', async () => {
  await withFrame({ files: FILES, open: [VEND] }, async (page) => {
    await search(page, 'runner', 'find');
    await countIs(page, [5, 1], 'runner in the vendor notes');
    await page.fill('.marxy-drawer input[data-marxy-left-field="search-r"]', 'builder');
    await page.waitForSelector('.marxy-drawer .marxy-l-btns button.marxy-l-pri');
    await page.click('.marxy-drawer .marxy-l-btns button.marxy-l-pri');
    await page.waitForFunction(() => /Staged/.test([...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent).join(' ')));
    const after = await vendText(page);
    assert.equal(after, VEND_TEXT.replace(/runner/g, 'builder'), 'every byte as a replace by hand');
    assert.equal((after.match(/\r\n/g) ?? []).length, 5, 'CRLF endings kept');
    assert.equal(/[\r\n]$/.test(after), false, 'still no final newline');
    assert.equal(await fileText(page, VEND), VEND_TEXT, 'nothing written');
  });
});

test('Search: Peek the patch shows the change and stages nothing', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await search(page, 'max_wait_ms', 'grep');
    await countIs(page, [14, 5]);
    await page.fill('.marxy-drawer input[data-marxy-left-field="search-r"]', 'max_burst_ms');
    const before = await texts(page);
    await page.locator('.marxy-drawer .marxy-l-btns button', { hasText: 'Peek the patch' }).click();
    await page.waitForSelector('.marxy-drawer .marxy-l-hit ins');
    const after = await texts(page);
    assert.deepEqual(PATHS.filter((p) => before[p].text !== after[p].text), [], 'no file changed');
    assert.equal(await page.evaluate((p) => window.__marxyHandle.panes().stores.held(p).snapshot().canUndo, PLAN), false, 'and no undo step');
    const s = await page.evaluate(() => ({
      ins: [...document.querySelectorAll('.marxy-drawer .marxy-l-hit ins')].map((x) => x.textContent),
      del: [...document.querySelectorAll('.marxy-drawer .marxy-l-hit del')].map((x) => x.textContent),
      btn: [...document.querySelectorAll('.marxy-drawer .marxy-l-btns button')].map((b) => b.textContent),
    }));
    assert.ok(s.ins.length >= 3 && s.ins.every((x) => /burst/.test(x)), `inserted words say burst: ${s.ins}`);
    assert.ok(s.del.length >= 3 && s.del.every((x) => /wait/.test(x)), `struck words say wait: ${s.del}`);
    assert.ok(s.btn.includes('Hide the patch'));
  });
});

test('Search: a saved search is kept in collection.toml and restores the query, toggles and scope', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await search(page, 'max', 'find');
    await opt(page, 'word');
    await countIs(page, [1, 1], 'max as a word in this file');
    const menu = async (title) => {
      await page.click('.marxy-drawer .marxy-l-hb');
      await page.locator('[role="menu"] [role="menuitem"]', { hasText: title }).first().click();
    };
    await menu('Save this search');
    await page.waitForFunction(() => /Saved in collection\.toml/.test([...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent).join(' ')));
    assert.match(await fileText(page, '/collection.toml'), /name = ['"]Search: max · this file · word['"]/);
    await menu('Clear');
    await page.waitForFunction(() => !document.querySelector('.marxy-drawer .marxy-l-body .marxy-l-sec'));
    assert.deepEqual(await count(page), [0, 0], 'cleared');
    await menu('this file · word');
    await countIs(page, [1, 1], 'the same count');
    assert.equal(await page.inputValue('.marxy-drawer input[data-marxy-left-field="search-q"]'), 'max');
    assert.equal(await page.getAttribute('.marxy-drawer .marxy-l-opt button:text-is("word")', 'aria-pressed'), 'true');
  });
});

test("Search: This file counts what the page's find counts", async () => {
  await withFrame({ files: FILES, open: [VEND] }, async (page, { mod }) => {
    await search(page, 'runner', 'find');
    await countIs(page, [5, 1]);
    await blur(page);
    await page.keyboard.press(`${mod}+f`);
    await page.waitForSelector('.marxy-find-input');
    await page.fill('.marxy-find-input', 'runner');
    await page.waitForFunction(() => /\d/.test(document.querySelector('.marxy-find-count')?.textContent ?? ''));
    await idle(page);
    assert.match(await page.textContent('.marxy-find-count'), /\b5\b/);
  });
});

test('Transforms: the vendor notes say 4 lines for Trim trailing spaces, nothing for Renumber', async () => {
  await withFrame({ files: FILES, open: [VEND], can: { runPrograms: true } }, async (page) => {
    await transforms(page);
    assert.deepEqual(await asOf(page, 't:trim-trailing'), { as: '4 lines', dim: false });
    assert.deepEqual(await asOf(page, 't:renumber-list'), { as: 'nothing to change', dim: true });
    assert.deepEqual(await asOf(page, 't:eol-lf'), { as: '5 lines', dim: false });
    const secs = await page.evaluate(() => [...document.querySelectorAll('.marxy-drawer .marxy-l-body .marxy-l-sec')].map((s) => [s.querySelector('span').textContent, s.querySelector('em').textContent, s.querySelector('em').classList.contains('marxy-l-staged')]));
    assert.deepEqual(secs.map((s) => s[0]), ['Space', 'Lines', 'Markdown', 'Bytes', 'Your commands']);
    assert.deepEqual(secs[0].slice(1), ['staged · the patch shows first', true], 'the first section says it stages');
  });
});

test('Transforms: Enter stages Trim trailing spaces on exactly those lines; u restores the bytes', async () => {
  await withFrame({ files: FILES, open: [VEND] }, async (page) => {
    await transforms(page);
    await goRow(page, 't:trim-trailing');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => /staged/.test([...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent).join(' ')));
    const after = await vendText(page);
    assert.equal(after, VEND_TEXT.split(/(?<=\n)/).map((l) => l.replace(/[ \t]+(?=\r?\n?$)/, '')).join(''), 'every byte as trimmed by hand');
    assert.deepEqual(diffLines(VEND_TEXT, after), [11, 12, 18, 19], 'the four lines changed');
    assert.equal(await fileText(page, VEND), VEND_TEXT, 'nothing written');
    await page.keyboard.press('u');
    await page.waitForFunction((t) => new TextDecoder().decode(window.__marxyHandle.document().snapshot().buffer.bytes) === t, VEND_TEXT);
  });
});

test('Transforms: Selection acts only inside the selected lines', async () => {
  await withFrame({ files: FILES, open: [VEND] }, async (page) => {
    // The cursor on the paragraph of lines 12 and 13.
    await page.evaluate((t) => window.__marxyHandle.selection.cursorAt(new TextEncoder().encode(t.slice(0, t.indexOf('The second runner'))).length), VEND_TEXT);
    await transforms(page);
    await page.locator('.marxy-drawer .marxy-l-sg button', { hasText: 'Selection' }).click();
    await page.waitForFunction(() => /^On lines?/.test(document.querySelector('.marxy-drawer .marxy-l-top .marxy-l-hint')?.textContent ?? ''));
    assert.equal(await page.textContent('.marxy-drawer .marxy-l-top .marxy-l-hint'), 'On lines 12 to 13', 'the hint says what is selected');
    await page.waitForFunction(() => document.querySelector('.marxy-drawer [data-marxy-left-row="t:trim-trailing"] .marxy-l-as')?.textContent === '2 lines');
    await goRow(page, 't:trim-trailing');
    await page.keyboard.press('o');
    await page.waitForFunction(() => /staged/.test([...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent).join(' ')));
    assert.deepEqual(diffLines(VEND_TEXT, await vendText(page)), [11, 12], 'changed only inside lines 12 to 13; 19 and 20 keep their trailing spaces');
  });
});

test('Transforms: Line ends, all LF leaves no CRLF and changes no other byte', async () => {
  await withFrame({ files: FILES, open: [VEND] }, async (page) => {
    await transforms(page);
    await goRow(page, 't:eol-lf');
    await page.keyboard.press('o');
    await page.waitForFunction((t) => new TextDecoder().decode(window.__marxyHandle.document().snapshot().buffer.bytes) !== t, VEND_TEXT);
    assert.equal(await vendText(page), VEND_TEXT.replace(/\r\n/g, '\n'), 'only the five CRs went');
  });
});

test('Transforms: End the file with a newline adds exactly one byte', async () => {
  await withFrame({ files: FILES, open: [VEND] }, async (page) => {
    await transforms(page);
    assert.deepEqual(await asOf(page, 't:final-newline'), { as: '1 line', dim: false });
    await goRow(page, 't:final-newline');
    await page.keyboard.press('o');
    await page.waitForFunction((t) => new TextDecoder().decode(window.__marxyHandle.document().snapshot().buffer.bytes) !== t, VEND_TEXT);
    assert.equal(await vendText(page), `${VEND_TEXT}\n`, 'the old text and one LF, the ending most lines have');
    await page.waitForFunction(() => document.querySelector('.marxy-drawer [data-marxy-left-row="t:final-newline"] .marxy-l-as')?.textContent === 'nothing to change');
    assert.deepEqual(await asOf(page, 't:final-newline'), { as: 'nothing to change', dim: true });
  });
});

for (const [ends, eol] of [['LF', '\n'], ['CRLF', '\r\n']]) {
test(`Transforms: Alt+6 on a half-megabyte Markdown file with ${ends} line ends never stops the window for long, and every count fills in`, async () => {
  // The shape of a long page: per section a heading, a paragraph with a link, a numbered list, tasks and a table.
  let big = '';
  for (let h = 0; h < 3000; h++) big += `## Heading ${h}\n\nSome plain prose for section ${h}, with a [link](https://e.com/${h}).\n\n1. one\n3. two\n\n- [ ] task\n- [x] done\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n`.replace(/\n/g, eol);
  const BIG = '/w/notes/long-page.md';
  await withFrame({ files: { ...FILES, [BIG]: big }, open: [BIG] }, async (page) => {
    await page.waitForFunction(() => window.__marxyHandle.document()?.parsed());
    // A beat the page keeps while the counts are worked out: the longest gap between two beats is the longest the window stopped.
    await page.evaluate(() => {
      window.__beat = { last: performance.now(), worst: 0 };
      window.__beat.timer = setInterval(() => {
        const now = performance.now();
        window.__beat.worst = Math.max(window.__beat.worst, now - window.__beat.last);
        window.__beat.last = now;
      }, 10);
    });
    await page.keyboard.press('Alt+6');
    await drawerShows(page, 'transforms');
    await page.waitForFunction(
      () => {
        const rows = [...document.querySelectorAll('.marxy-drawer .marxy-l-prow[data-marxy-left-row^="t:"] .marxy-l-as')];
        return rows.length > 0 && rows.every((r) => r.textContent !== '…');
      },
      undefined,
      { timeout: 90_000 },
    );
    const worst = await page.evaluate(() => (clearInterval(window.__beat.timer), window.__beat.worst));
    // The figure is recorded; only a stop of seconds fails, since a hosted runner stops for up to half a second here. What
    // still guards the CRLF file's LF parse (once one task of 1.4 s) is the pieces check in transforms-model.test.ts.
    holdBudget(assert, `${ends} half-megabyte Transforms: the longest the window stopped`, worst, 3000);
    assert.deepEqual(await asOf(page, 't:renumber-list'), { as: '3000 lines', dim: false });
    assert.deepEqual(await asOf(page, 't:tick-all'), { as: '3000 lines', dim: false });
    assert.deepEqual(await asOf(page, 't:table-align'), { as: '9000 lines', dim: false });
  });
});
}

test('Transforms: a JSON file shows the JSON group and not the Markdown group', async () => {
  await withFrame({ files: FILES, open: [JSONF] }, async (page) => {
    await transforms(page);
    const secs = await page.evaluate(() => [...document.querySelectorAll('.marxy-drawer .marxy-l-body .marxy-l-sec span')].map((s) => s.textContent));
    assert.ok(secs.includes('JSON') && !secs.includes('Markdown'), secs.join(', '));
    assert.ok(await asOf(page, 't:json-minify'), 'Minify JSON is a row');
  });
});

test('Both panels draw on a file read as bytes and on an empty query without failing', async () => {
  await withFrame({ files: FILES, open: [BIN] }, async (page) => {
    await show(page, 'transforms');
    await drawerShows(page, 'transforms');
    await page.waitForSelector('.marxy-drawer .marxy-l-body .marxy-l-empty');
    const a = await page.textContent('.marxy-drawer .marxy-l-body');
    assert.match(a, /Transforms acts on text you can change/, 'Transforms says nothing changes it');
    await show(page, 'search', '');
    await drawerShows(page, 'search');
    await page.waitForSelector('.marxy-drawer .marxy-l-body .marxy-l-empty');
    assert.match(await page.textContent('.marxy-drawer .marxy-l-body'), /^Searches the text of all \d+ files in .+, as it is now\.$/, 'Search says what it searches');
    assert.doesNotMatch(a + (await page.textContent('.marxy-drawer .marxy-l-body')), /could not be drawn/);
  });
});

test('Transforms: Remove invisible characters asks which, and removes only that kind', async () => {
  await withFrame({ files: FILES, open: [VEND] }, async (page) => {
    await transforms(page);
    await goRow(page, 't:invisible');
    await page.keyboard.press('o');
    await page.waitForSelector('[role="menu"]');
    const items = await page.$$eval('[role="menu"] [role="menuitem"]', (els) => els.map((e) => e.textContent));
    assert.ok(items.some((t) => t.startsWith('Zero-width characters')) && items.some((t) => t.startsWith('No-break spaces, made plain spaces')) && items.some((t) => t.startsWith('All of these')), items.join(' | '));
    await page.locator('[role="menu"] [role="menuitem"]', { hasText: 'Zero-width characters' }).click();
    await page.waitForFunction((t) => new TextDecoder().decode(window.__marxyHandle.document().snapshot().buffer.bytes) !== t, VEND_TEXT);
    assert.equal(await vendText(page), VEND_TEXT.replace(/​/g, ''), 'only the zero-width space went');
  });
});

test('Transforms: resting on a row marks on the page and the spine the lines it would change; leaving it takes them off', async () => {
  await withFrame({ files: FILES, open: [VEND] }, async (page) => {
    await transforms(page);
    // Showing the panel puts its cursor on the first row without the page following; a key move does.
    await goRow(page, 't:tabs-to-spaces');
    await page.keyboard.press('k');
    await page.waitForFunction(() => document.querySelectorAll('[data-marxy-pane="0"] [data-marxy-tx-wash]').length > 0);
    const washed = await page.evaluate(() => [...document.querySelectorAll('[data-marxy-pane="0"] [data-marxy-tx-wash]')].map((el) => el.textContent.trim().slice(0, 20)));
    assert.ok(washed.some((t) => t.startsWith('The second runner')) && washed.some((t) => t.startsWith('The last runner')), washed.join(' | '));
    // The spine draws its marks on its next full redraw.
    await page.waitForFunction(() => document.querySelectorAll('.marxy-spine-mark[data-marxy-mark="transform"]').length === 4);
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => document.querySelectorAll('[data-marxy-tx-wash], [data-marxy-mark="transform"]').length === 0);
  });
});

test('Transforms: p peeks the patch and stages nothing; Your commands lists config.toml\'s', async () => {
  const config = '[[command]]\nname = "Wrap at 72"\nrun = ["fold", "-s", "-w", "72"]\n';
  await withFrame({ files: FILES, open: [VEND], config, can: { runPrograms: true } }, async (page) => {
    await transforms(page);
    await goRow(page, 't:trim-trailing');
    await page.keyboard.press('p');
    await page.waitForSelector('.marxy-drawer .marxy-l-hit del');
    const s = await page.evaluate(() => ({
      del: [...document.querySelectorAll('.marxy-drawer .marxy-l-hit del')].map((x) => x.textContent),
      ins: [...document.querySelectorAll('.marxy-drawer .marxy-l-hit ins')].map((x) => x.textContent),
    }));
    assert.deepEqual(s.del, ['The second runner waits  ', 'at the gate.\t', 'The last runner leaves.   ', 'Done. ']);
    assert.deepEqual(s.ins, ['The second runner waits', 'at the gate.', 'The last runner leaves.', 'Done.']);
    assert.equal(await vendText(page), VEND_TEXT, 'nothing staged');
    await page.waitForSelector('.marxy-drawer [data-marxy-left-row="c:Wrap at 72"]');
    assert.equal(await page.textContent('.marxy-drawer [data-marxy-left-row="c:Wrap at 72"] .marxy-l-nm'), 'Wrap at 72');
  });
});

test('Search: This file on a second README.md shows its own hits, not the first one\'s', async () => {
  const A = '/w/a/README.md';
  const B = '/w/b/README.md';
  const files = { '/w/.git/HEAD': 'ref: refs/heads/main\n', [A]: '# A\n\nneedle in a\n', [B]: '# B\n\none\ntwo\nneedle in b\n' };
  await withFrame({ files, open: [A] }, async (page) => {
    await search(page, 'needle', 'find');
    await page.waitForSelector(`.marxy-drawer [data-marxy-left-row="h:${A}:2"]`);
    await page.evaluate((p) => window.__marxyHandle.open(p), B);
    await page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, B);
    await page.evaluate(() => window.__marxyHandle.frame().left.draw());
    await page.waitForSelector(`.marxy-drawer [data-marxy-left-row="h:${B}:4"]`, { timeout: 5000 });
    assert.equal(await page.locator(`.marxy-drawer [data-marxy-left-row="h:${A}:2"]`).count(), 0, 'the first README\'s hit is gone');
  });
});

test('Search: Stage while a changed query is still reading stages nothing', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await search(page, '/max_wait_(ms)/', 'find');
    await countIs(page, [5, 1], 'the regular expression');
    await page.fill('.marxy-drawer input[data-marxy-left-field="search-r"]', '$1');
    await page.waitForFunction(() => /^Stage/.test(document.querySelector('.marxy-drawer .marxy-l-btns button.marxy-l-pri')?.textContent ?? ''));
    const before = await texts(page);
    // .* off, then Stage in the same task: the new search has not read yet and the old matches are still drawn.
    const drawn = await page.evaluate(() => {
      document.querySelector('.marxy-drawer .marxy-l-opt button[aria-pressed="true"][title^="A regular"]').click();
      const stage = document.querySelector('.marxy-drawer .marxy-l-btns button.marxy-l-pri');
      stage?.click();
      return stage !== null;
    });
    assert.equal(drawn, true, 'the old result and its Stage were still drawn');
    await page.waitForFunction(() => /Still searching/.test([...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent).join(' ')));
    const after = await texts(page);
    for (const p of PATHS) assert.equal(after[p].text, before[p].text, `${p}: unchanged`);
  });
});

test('Search: a clean open file changed on disk drops its old hits', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    await search(page, 'Rollback', 'find');
    await page.waitForSelector(`.marxy-drawer [data-marxy-left-row="h:${PLAN}:12"]`);
    await page.evaluate(async (path) => {
      const h = window.__marxyHandle;
      const count = () => h.shell.calls.filter((c) => c.method === 'mark' && c.args[0] === 'live_reload').length;
      const was = count();
      await h.shell.writeFileAtomic(path, new TextEncoder().encode('Rollback comes first now.\n\nNothing else.\n'));
      h.shell.emit([{ kind: 'modified', path }]);
      for (let i = 0; i < 100 && count() === was; i++) await new Promise((r) => setTimeout(r, 50));
      h.frame().left.draw();
    }, PLAN);
    await page.waitForSelector(`.marxy-drawer [data-marxy-left-row="h:${PLAN}:0"]`, { timeout: 5000 });
    assert.equal(await page.locator(`.marxy-drawer [data-marxy-left-row="h:${PLAN}:12"]`).count(), 0, 'the line that is gone is no hit');
  });
});

test('Search: Stage on an open file whose bytes are not UTF-8 changes nothing and says why', async () => {
  await withFrame({ files: FILES, open: [PLAN] }, async (page) => {
    const bytesNow = () => page.evaluate((p) => [...window.__marxyHandle.panes().stores.held(p).snapshot().buffer.bytes], PLAN);
    await page.evaluate(async (p) => {
      const s = window.__marxyHandle.panes().stores.held(p);
      const snap = s.snapshot();
      await s.apply({ range: { file: p, start: 0, end: 0 }, replacement: new Uint8Array([0xff, 0x0a]), label: 'a bad byte', baseVersion: snap.version });
    }, PLAN);
    const before = await bytesNow();
    await search(page, 'max_wait_ms', 'find');
    await countIs(page, [5, 1], 'the plan');
    await page.fill('.marxy-drawer input[data-marxy-left-field="search-r"]', 'max_burst_ms');
    await page.waitForFunction(() => /^Stage/.test(document.querySelector('.marxy-drawer .marxy-l-btns button.marxy-l-pri')?.textContent ?? ''));
    await page.click('.marxy-drawer .marxy-l-btns button.marxy-l-pri');
    await page.waitForFunction(() => /not UTF-8 text here/.test([...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent).join(' ')));
    assert.deepEqual(await bytesNow(), before, 'not a byte changed');
  });
});

test('Search: a file over 4 MB is not read, and the note says how many were left out', async () => {
  const BIG = '/w/logs/huge.log';
  const big = `${'x'.repeat(5 * 1024 * 1024)}\nmax_wait_ms here\n`;
  await withFrame({ files: { ...FILES, [BIG]: big }, open: [PLAN] }, async (page) => {
    const readsOfBig = () => page.evaluate((p) => window.__marxyHandle.shell.calls.filter((c) => c.method === 'readFile' && c.args[0] === p).length, BIG);
    const before = await readsOfBig();
    const note = () => page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-body .marxy-l-sec')?.textContent ?? '');
    await search(page, 'max_wait_ms', 'grep');
    await countIs(page, [14, 5], 'the big file is not searched');
    assert.match(await note(), /1 file over 4 MB not searched/);
    await opt(page, '.*');
    await countIs(page, [14, 5], 'nor by a regular expression');
    assert.match(await note(), /1 file over 4 MB not searched/);
    assert.equal(await readsOfBig(), before, 'its bytes never crossed');
  });
});

/** The Line on `#q`, on its hit in `path`, chosen with `key`: Enter goes to it, Tab keeps it in Search. */
async function chooseInLine(page, mod, q, path, key) {
  await page.keyboard.press(`${mod}+KeyP`);
  const input = page.locator('#marxy-palette .marxy-palette-query');
  await input.fill('');
  await input.fill(`#${q}`);
  // The rows are the shell's hits, in its order.
  const at = await page.evaluate(async ([q, path]) => {
    const { index, shell } = window.__marxyHandle;
    const { hits } = await shell.searchContent(index.entries().map((e) => e.path), q, { roots: index.roots(), limit: 200 });
    return hits.findIndex((h) => h.path === path);
  }, [q, path]);
  assert.ok(at >= 0, `the Line finds ${path}`);
  await page.waitForFunction((n) => document.querySelectorAll('#marxy-palette .marxy-palette-hit').length > n, at);
  for (let i = 0; i < at; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press(key);
  await page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, path);
}
/** The page's cursor on its last block, which holds `words`, and that block in view. */
const landedOnLast = (page, words) =>
  page.waitForFunction((words) => {
    const el = document.querySelector('.marxy-article').lastElementChild;
    if (!el?.classList.contains('marxy-selected') || !el.textContent.includes(words)) return false;
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight;
  }, words);

test('Search: Tab onto a match in the Line puts the page’s cursor where Enter does, in every kind of block', async () => {
  // Each kind of block with the match in it, and the part the cursor goes on.
  const long = (before, after) => `${'words in a line of it\n  '.repeat(300)}${before}landfall\n  ${'and more words\n  '.repeat(100)}${after}`;
  const lines = Array.from({ length: 340 }, (_, i) => (i === 300 ? 'x landfall' : `l ${i}`));
  const within = (mark, of) => of.map((line) => `${mark}${line}`).join('\n');
  const address = `https://example.invalid/${'x'.repeat(240)}`;
  const links = `a line with [a link](${address}) in it\n`.repeat(8);
  const KINDS = {
    'fence-taller-than-the-window': [`One.\n\n\`\`\`js\n${long('', '')}\n\`\`\`\n`, 'node:codeBlock'],
    'item-taller-than-the-window': [`- one\n- ${long('a ', 'end')}\n`, 'node:listItem'],
    'html-taller-than-the-window': [`One.\n\n<pre>\n${long('', 'end')}\n</pre>\n`, 'node:htmlBlock'],
    // The marks of a quote and the indent of an item are before every line, and are not in the block's text.
    'fence-in-a-quote': [`One.\n\n${within('> ', ['```', ...lines, '```'])}\n`, 'node:codeBlock'],
    'fence-in-an-item': [`- one\n\n${within('    ', ['```', ...lines, '```'])}\n`, 'node:codeBlock'],
    'pre-in-a-quote': [`One.\n\n${within('> ', ['<pre>', ...lines, '</pre>'])}\n`, 'node:htmlBlock'],
    // An address, a tag and a comment are written and not drawn: they say nothing of how far down the match is.
    'links-in-a-tall-paragraph': [`One.\n\n${links}the landfall here\n${'and more words\n'.repeat(200)}end\n`, 'node:paragraph'],
    'links-under-the-match': [`One.\n\n${'and more words\n'.repeat(100)}the landfall here\n${links.repeat(20)}end\n`, 'node:paragraph'],
    'tags-in-tall-html': [`One.\n\n<div>\n${`<b title="${address}">a word</b> <!-- ${address} --><br>\n`.repeat(20)}the landfall here<br>\n${'and more words<br>\n'.repeat(200)}</div>\n`, 'node:htmlBlock'],
    paragraph: ['One.\n\nA landfall here.\n', 'node:paragraph'],
    item: ['- one\n- a landfall item\n- three\n', 'node:listItem'],
    'item-of-two-lines': ['- one\n  and a landfall\n- three\n', 'node:listItem'],
    'item-in-item': ['- one\n  - inner\n  - a landfall\n- three\n', 'node:listItem'],
    'loose-item': ['- one\n\n- a landfall item\n', 'node:paragraph'],
    'item-in-quote': ['> - one\n> - a landfall\n', 'node:listItem'],
    task: ['- [ ] one\n- [x] a landfall task\n', 'node:listItem'],
    cell: ['| a | b |\n| - | - |\n| x | landfall |\n', 'node:tableCell'],
    heading: ['One.\n\n## A landfall heading\n\nWords.\n', 'section:heading'],
    'heading-in-quote': ['> ## A landfall heading\n>\n> Words.\n', 'node:heading'],
    fence: ['One.\n\n```js\nconst a = 1;\nconst landfall = 2;\n```\n', 'node:codeBlock'],
    'front-matter': ['---\ntitle: T\nlandfall: yes\n---\n\nWords.\n', 'node:frontmatter'],
    footnote: ['One[^1].\n\n[^1]: The landfall note.\n', 'node:paragraph'],
    caption: ['One.\n\n![A landfall picture](a.png)\n', 'node:paragraph'],
    math: ['One.\n\n$$\nlandfall = 1\n$$\n', 'node:mathBlock'],
    html: ['One.\n\n<div>\nlandfall\n</div>\n', 'node:htmlBlock'],
  };
  const HOME = '/w/home.md';
  const files = { '/w/.git/HEAD': 'ref: refs/heads/main\n', [HOME]: '# Home\n', ...Object.fromEntries(Object.entries(KINDS).map(([k, [text]]) => [`/w/${k}.md`, text])) };
  await withFrame({ files, open: [HOME] }, async (page, { mod }) => {
    await page.waitForFunction((n) => window.__marxyHandle.index.entries().length >= n, Object.keys(KINDS).length + 1);
    const landed = async (kind, key) => {
      await page.evaluate((home) => window.__marxyHandle.open(home), HOME);
      await page.evaluate(() => window.__marxyHandle.panes().focus(window.__marxyHandle.panes().focused));
      await chooseInLine(page, mod, 'landfall', `/w/${kind}.md`, key);
      // Nothing selected is what the fault looks like: the wait ends, and the comparison says which kind.
      await page.waitForFunction(() => window.__marxyHandle.selection.state().selection.kind !== 'none', null, { timeout: 10_000 }).catch(() => {});
      // The match itself is in view, in a part taller than the window too.
      await idle(page);
      const box = await page.evaluate(() => {
        const text = document.createTreeWalker(document.querySelector('.marxy-article'), NodeFilter.SHOW_TEXT, (n) => (n.data.includes('landfall') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP));
        const node = text.nextNode();
        // Maths is a drawing, and a picture's words are not on the page.
        if (node === null) return null;
        const range = document.createRange();
        range.setStart(node, node.data.indexOf('landfall'));
        range.setEnd(node, range.startOffset + 'landfall'.length);
        const { top, bottom } = range.getBoundingClientRect();
        return { top, bottom, room: innerHeight };
      });
      assert.ok(box === null || (box.top >= 0 && box.bottom <= box.room), `${key}: the match is in view: ${kind} ${JSON.stringify(box)}`);
      return page.evaluate(() => {
        const s = window.__marxyHandle.selection.state().selection;
        const node = s.kind === 'node' ? s.node : s.kind === 'section' ? s.heading : null;
        return node ? `${s.kind}:${node.type}@${node.src.start}` : s.kind;
      });
    };
    for (const [kind, [, part]] of Object.entries(KINDS)) {
      const enter = await landed(kind, 'Enter');
      assert.equal(enter.split('@')[0], part, `Enter: ${kind}`);
      assert.equal(await landed(kind, 'Tab'), enter, `Tab: ${kind}`);
      assert.match(await cur(page), new RegExp(`^h:/w/${kind}\\.md:`), `Search keeps its cursor on the match: ${kind}`);
    }
  });
});

test('Search: Tab onto a match in a file the panel leaves out keeps its cursor on it, and brings the page to it', async () => {
  const DOT = '/w/.github/notes.md';
  const BIG = '/w/logs/huge.md';
  const files = {
    ...FILES,
    [DOT]: `# Notes\n\n${'Words.\n\n'.repeat(200)}A breakwater for the runner.\n`,
    // Its length is in a comment, which the page does not draw: the size is what Search goes by.
    [BIG]: `# Huge\n\n<!--\n${`${'x'.repeat(78)}\n`.repeat(56_000)}-->\n\n${'Words.\n\n'.repeat(200)}The breakwater at the end.\n`,
  };
  await withFrame({ files, open: [PLAN] }, async (page, { mod }) => {
    await page.waitForFunction((ps) => ps.every((p) => window.__marxyHandle.index.entries().some((e) => e.path === p)), [DOT, BIG]);
    // The dot folder's file is searched with the rest; the long one is not read, and the row says so.
    for (const [path, words, says] of [[DOT, 'A breakwater for', (n) => `${n}A breakwater for the runner.`], [BIG, 'The breakwater at', (n) => `huge.md:${n} over 4 MB: not searched`]]) {
      const line = files[path].split('\n').findIndex((l) => l.includes(words));
      await chooseInLine(page, mod, 'breakwater', path, 'Tab');
      await landedOnLast(page, words);
      // The list is drawn again as the file opens: the match keeps its row, and the keys.
      await idle(page);
      assert.equal(await cur(page), `h:${path}:${line}`);
      assert.equal(await page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-prow.marxy-l-cur').textContent), says(line + 1));
      assert.ok(await page.evaluate(() => document.activeElement.closest('.marxy-drawer') !== null), 'the keys are in Search');
      await page.evaluate((p) => window.__marxyHandle.open(p), PLAN);
      await page.waitForFunction((p) => window.__marxyHandle.panes().focused.path() === p, PLAN);
    }
    // The row is there to go back by.
    const row = page.locator('.marxy-drawer .marxy-l-prow.marxy-l-cur');
    await row.click();
    await landedOnLast(page, 'The breakwater at');
  });
});

test('Search: a match kept from the Line has a row of its own only until the list has shown it or its text has changed', async () => {
  const A = '/w/a.md';
  const DOT = '/w/.github/notes.md';
  const files = { ...FILES, [A]: '# A\n\nA breakwater here.\n', [DOT]: '# Notes\n\nA breakwater, there.\n' };
  await withFrame({ files, open: [PLAN] }, async (page, { mod }) => {
    await page.waitForFunction((ps) => ps.every((p) => window.__marxyHandle.index.entries().some((e) => e.path === p)), [A, DOT]);
    const rows = () => page.evaluate(() => [...document.querySelectorAll('.marxy-drawer .marxy-l-prow')].map((r) => r.dataset.marxyLeftRow).filter((k) => k.startsWith('h:')));
    const said = (what) => page.waitForFunction((what) => document.querySelector('.marxy-drawer').textContent.includes(what), what);
    // The second is searched only while it is kept.
    for (const path of [A, DOT]) {
      await chooseInLine(page, mod, 'breakwater', path, 'Tab');
      await said('1 match in 1 file');
      await idle(page);
      assert.deepEqual(await rows(), [`h:${path}:2`], 'the search found it: one row');
      // Replaced: the search finds nothing, and does not say it never did.
      await page.fill('.marxy-drawer input[data-marxy-left-field="search-r"]', 'mole');
      await page.locator('.marxy-drawer button', { hasText: 'Stage 1 place in 1 file' }).click();
      await said('Nothing in w holds that.');
      assert.deepEqual(await rows(), [], `no row for what was replaced: ${path}`);
    }
  });
});

test('Search: Tab onto a match in a file with unsaved changes goes to where the match is now, or says it is lost', async () => {
  const A = '/w/a.md';
  const files = { ...FILES, [A]: `# A\n\nFirst.\n\n${'Words.\n\n'.repeat(100)}A breakwater here.\n\n${'More.\n\n'.repeat(100)}Last.\n` };
  await withFrame({ files, open: [A] }, async (page, { mod }) => {
    await page.waitForFunction((p) => window.__marxyHandle.index.entries().some((e) => e.path === p), A);
    const edit = (from, to) =>
      page.evaluate(([from, to]) => {
        const store = window.__marxyHandle.panes().focused.content.store();
        const { path: file, version, buffer } = store.snapshot();
        const start = new TextDecoder().decode(buffer.bytes).indexOf(from);
        return store.apply({ range: { file, start, end: start + from.length }, replacement: to, label: 'Edit', baseVersion: version });
      }, [from, to]);
    const matches = () => page.evaluate(() => [...document.querySelectorAll('.marxy-drawer .marxy-l-prow')].filter((r) => /^(h|lost):/.test(r.dataset.marxyLeftRow)).map((r) => r.textContent));
    // Above the match and below it, unsaved: the Line reads the file as it is on the disk.
    await edit('First.', `First, and more.\n\n${'New.\n\n'.repeat(10)}`);
    await edit('Last.', 'The last.');
    await chooseInLine(page, mod, 'breakwater', A, 'Tab');
    await page.waitForFunction(() => document.querySelector('.marxy-article .marxy-selected')?.textContent === 'A breakwater here.');
    await idle(page);
    const now = await page.evaluate(() => new TextDecoder().decode(window.__marxyHandle.panes().focused.content.store().snapshot().buffer.bytes).split('\n').indexOf('A breakwater here.'));
    assert.equal(await cur(page), `h:${A}:${now}`);
    assert.deepEqual(await matches(), [`${now + 1}A breakwater here.`], 'the match has one row, the list’s');
    // The match itself is rewritten: no other line is given for it.
    await edit('A breakwater here.', 'A mole here.');
    await chooseInLine(page, mod, 'breakwater', A, 'Tab');
    await page.waitForFunction((k) => document.querySelector('.marxy-drawer .marxy-l-prow.marxy-l-cur')?.dataset.marxyLeftRow === k, `lost:${A}`);
    await idle(page);
    assert.deepEqual(await matches(), ['a.md line 205 on the disk: not found in the document as it is open']);
    assert.equal(await cur(page), `lost:${A}`);
    assert.ok(await page.evaluate(() => document.activeElement.closest('.marxy-drawer') !== null), 'the keys are in Search');
  });
});

test('Enter in the Line on a match in a file with unsaved changes goes to where the match is now, or opens the file and says it is not found', async () => {
  const A = '/w/a.md';
  const files = { ...FILES, [A]: `# A\n\nFirst.\n\n${Array.from({ length: 100 }, (_, n) => `Words ${n}.\n\n`).join('')}A breakwater here.\n\n${'More.\n\n'.repeat(100)}Last.\n` };
  await withFrame({ files, open: [A] }, async (page, { mod }) => {
    await page.waitForFunction((p) => window.__marxyHandle.index.entries().some((e) => e.path === p), A);
    const here = () => page.evaluate(() => document.querySelector('.marxy-article .marxy-selected')?.textContent ?? null);
    const lost = page.locator('.marxy-notice', { hasText: 'a.md, line 205 on the disk: not found in the document as it is open' });
    // Typed in Source above the match, and not in the document yet when the Line is asked.
    await page.evaluate(() => window.__marxyHandle.panes().focused.view.setMode('source'));
    await page.waitForSelector('.cm-content');
    await page.evaluate(async () => {
      const { activeSourceEditor } = await import('/src/source/editor.ts');
      const { view } = activeSourceEditor(window.__marxyHandle.panes().focused.parts.source);
      const from = view.state.doc.toString().indexOf('First.');
      view.dispatch({ changes: { from, insert: 'New.\n\n'.repeat(30) }, userEvent: 'input.type' });
    });
    await chooseInLine(page, mod, 'breakwater', A, 'Enter');
    await idle(page);
    const line = await page.evaluate(() => {
      const { view } = window.__marxyHandle.panes().focused;
      const { byteOffset } = view.position();
      return new TextDecoder().decode(view.store().snapshot().buffer.bytes.subarray(byteOffset)).split('\n')[0];
    });
    assert.equal(line, 'A breakwater here.', 'in Source, the match is on the reading line');
    await page.evaluate(() => window.__marxyHandle.panes().focused.view.setMode('rendered'));
    await idle(page);
    await chooseInLine(page, mod, 'breakwater', A, 'Enter');
    await page.waitForFunction(() => document.querySelector('.marxy-article .marxy-selected') !== null);
    assert.equal(await here(), 'A breakwater here.');
    assert.equal(await lost.count(), 0);
    // The match itself is rewritten: the page stays where it is, and the reader is told.
    await page.evaluate(() => {
      const store = window.__marxyHandle.panes().focused.content.store();
      const { path: file, version, buffer } = store.snapshot();
      const from = 'A breakwater here.';
      const start = new TextDecoder().decode(buffer.bytes).indexOf(from);
      return store.apply({ range: { file, start, end: start + from.length }, replacement: 'A mole here.', label: 'Edit', baseVersion: version });
    });
    await chooseInLine(page, mod, 'breakwater', A, 'Enter');
    await lost.waitFor();
    await idle(page);
    assert.ok(!/^Words|^More/.test(await here() ?? ''), 'no other line is given for it');
    const text = await page.evaluate(() => new TextDecoder().decode(window.__marxyHandle.panes().focused.content.store().snapshot().buffer.bytes));
    assert.ok(text.includes('A mole here.') && text.includes('New.\n\nFirst.'), 'what was typed is kept');
  });
});

/** Pane `slot`'s document with `from` written as `to`, unsaved. */
const rewrite = (page, slot, from, to) =>
  page.evaluate(({ slot, from, to }) => {
    const store = window.__marxyHandle.panes().panes[slot].content.store();
    const { path: file, version, buffer } = store.snapshot();
    const { bytes } = buffer;
    const start = new TextEncoder().encode(new TextDecoder().decode(bytes).split(from)[0]).length;
    return store.apply({ range: { file, start, end: start + new TextEncoder().encode(from).length }, replacement: to, label: 'Edit', baseVersion: version });
  }, { slot, from, to });

test('Mod+Enter in the Line on a match that is not found in the file the other pane shows goes to that pane and says so', async () => {
  const [A, B] = ['/w/a.md', '/w/b.md'];
  const files = { ...FILES, [A]: '# A\n\nA breakwater here.\n', [B]: '# B\n\nWords.\n' };
  await withFrame({ files, open: [A, B] }, async (page, { mod }) => {
    await page.waitForFunction((p) => window.__marxyHandle.index.entries().some((e) => e.path === p), A);
    await rewrite(page, 0, 'A breakwater here.', 'A mole here.');
    await page.evaluate(() => window.__marxyHandle.panes().focus(window.__marxyHandle.panes().panes[1]));
    await chooseInLine(page, mod, 'breakwater', A, `${mod}+Enter`);
    await page.locator('.marxy-notice', { hasText: 'a.md, line 3 on the disk: not found in the document as it is open' }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => p.path())), [A, B], 'both panes show what they did');
  });
});

test('the Line finds a match through unsaved changes in a file that is not UTF-8, on Enter and on Tab', async () => {
  const A = '/w/a.md';
  // Windows-1252: each quote and dash is one byte in the file and three on the page, so the match's byte is another in each.
  const byteOf = { '“': '\x93', '”': '\x94', '—': '\x97', '’': '\x92' };
  const bytes = (t) => Buffer.from(t.replace(/[“”—’]/g, (c) => byteOf[c]), 'latin1');
  const text = `# A\n\n${'“Quoted” — it’s here.\n\n'.repeat(100)}A breakwater here.\n\n${'More.\n\n'.repeat(100)}Last.\n`;
  await withFrame({ files: { ...FILES, [A]: bytes(text) }, open: [A] }, async (page, { mod }) => {
    await page.waitForFunction((p) => window.__marxyHandle.index.entries().some((e) => e.path === p), A);
    const onMatch = () => page.waitForFunction(() => document.querySelector('.marxy-article .marxy-selected')?.textContent === 'A breakwater here.');
    const top = () => page.evaluate(() => window.__marxyHandle.selection.cursorAt(0));
    assert.equal(await page.evaluate(() => new TextDecoder().decode(window.__marxyHandle.panes().focused.content.store().snapshot().buffer.bytes).split('\n')[2]), '“Quoted” — it’s here.');
    await chooseInLine(page, mod, 'breakwater', A, 'Enter');
    await onMatch();
    await rewrite(page, 0, 'Last.', 'The very last.');
    await top();
    await chooseInLine(page, mod, 'breakwater', A, 'Enter');
    await onMatch();
    await top();
    await chooseInLine(page, mod, 'breakwater', A, 'Tab');
    await onMatch();
    assert.equal(await cur(page), `h:${A}:202`);
  });
});
