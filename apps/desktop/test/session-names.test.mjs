// An agent's session goes by the title it gives itself: in its tab, in the Line, in Places and in the columns, the file's
// name staying beside it, faint; one that gives none goes by its file's name. Only the end of a session is read, only for
// a row in view, and nothing is read for one at launch. The sessions are made up. The real app over the memory shell.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { closeHarness } from './support/two-pane.mjs';
import { showPanel, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);
after(() => closeHarness());

const line = (o) => `${JSON.stringify(o)}\n`;
const said = (content) => line({ type: 'user', message: { role: 'user', content }, sessionId: 's' });
const titled = (aiTitle) => line({ type: 'ai-title', aiTitle, sessionId: 's' });

const HOME = '/Users/ada/work';
const A = `${HOME}/0a1b2c3d-1111-4222-8333-444455556666.jsonl`;
const B = `${HOME}/9f8e7d6c-1111-4222-8333-444455556666.jsonl`;
const NONE = `${HOME}/5a5b5c5d-1111-4222-8333-444455556666.jsonl`;
const NOTES = `${HOME}/notes.md`;
const name = (path) => path.slice(path.lastIndexOf('/') + 1);
const files = {
  [NOTES]: '# Notes\n',
  [A]: said('Where do we begin?') + titled('Plan the move'),
  [B]: said('Fix it.') + titled('Repair the clock'),
  [NONE]: said('No title is written here.'),
};

const settled = (p) => p.evaluate(() => window.__marxyHandle.index.settled());
const tails = (p) => p.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'readTail').map((c) => c.args[0]));
const placesRow = (p, path) => p.evaluate((path) => {
  const row = document.querySelector(`.marxy-drawer .marxy-l-prow[data-marxy-left-row="f:${path}"]`);
  const nm = row?.querySelector('.marxy-l-nm');
  return nm && { name: nm.firstChild.textContent, small: nm.querySelector('small')?.textContent ?? null, title: row.title };
}, path);
const waitText = (p, sel, text) => p.waitForFunction(([sel, text]) => [...document.querySelectorAll(sel)].some((e) => e.textContent.includes(text)), [sel, text], { timeout: 15_000 });

test('a session shows its title in its tab, Places, the Line and the columns, its file\'s name beside it; one with none shows its name', () =>
  withFrame({ files, open: [NOTES] }, async (p, { mod }) => {
    await settled(p);
    // The tab, and its tip.
    await p.evaluate(async ([a, none]) => {
      await window.__marxyHandle.open(a);
      await window.__marxyHandle.open(none);
    }, [A, NONE]);
    await waitText(p, '.marxy-tabbar .marxy-tab-name', 'Plan the move');
    const tabs = await p.evaluate(() => [...document.querySelectorAll('.marxy-tabbar .marxy-tab')].map((t) => [t.dataset.marxyTabPath, t.querySelector('.marxy-tab-name').textContent, t.title]));
    assert.deepEqual(tabs.find((t) => t[0] === A)?.slice(1), ['Plan the move', `Plan the move\n${A}`]);
    assert.deepEqual(tabs.find((t) => t[0] === NONE)?.slice(1), [name(NONE), NONE]);

    // Places: the title, then the file's name.
    await showPanel(p, 'places');
    await waitText(p, '.marxy-drawer .marxy-l-nm', 'Repair the clock');
    assert.deepEqual(await placesRow(p, B), { name: 'Repair the clock', small: name(B), title: `Repair the clock\n${B}` });
    assert.equal((await placesRow(p, NONE)).name, name(NONE));
    assert.equal((await placesRow(p, NONE)).small, null);

    // The Line: a word of the title finds it, its path under it; the file's name still does.
    for (const q of ['repair', '9f8e7d6c']) {
      await p.keyboard.press(`${mod}+p`);
      await p.waitForFunction(() => document.querySelector('#marxy-palette')?.open === true);
      await p.locator('#marxy-palette input').first().fill(q);
      await waitText(p, '#marxy-palette .marxy-palette-title', 'Repair the clock');
      const sub = await p.evaluate(() => [...document.querySelectorAll('#marxy-palette .marxy-palette-row')].find((r) => r.textContent.includes('Repair the clock')).querySelector('.marxy-palette-sub').textContent);
      assert.match(sub, /9f8e7d6c/);
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => document.querySelector('#marxy-palette')?.open !== true);
    }

    // The columns.
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await p.evaluate((dir) => window.__marxyHandle.open(`marxy:files:${dir}`), HOME);
    await waitText(p, `[data-marxy-ex-col="${HOME}"] .marxy-l-nm`, 'Repair the clock');
    const rows = await p.evaluate((dir) => [...document.querySelectorAll(`[data-marxy-ex-col="${dir}"] .marxy-l-prow.marxy-ex-row`)].map((r) => [r.querySelector('.marxy-l-nm').firstChild.textContent, r.querySelector('.marxy-l-nm small')?.textContent ?? null]), HOME);
    assert.deepEqual(rows, [['Plan the move', name(A)], [name(NONE), null], ['Repair the clock', name(B)], ['notes.md', null]], 'in the order of their file names');

    // Each was read once, though every one of the four asked.
    assert.deepEqual((await tails(p)).sort(), [A, B, NONE].sort());
  }));

test('a title written later is shown by every name on the page, and a column row drawn before it says it', () =>
  withFrame({ files, open: [NOTES] }, async (p) => {
    await settled(p);
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await p.evaluate((a) => window.__marxyHandle.open(a), NONE);
    await p.evaluate((dir) => window.__marxyHandle.open(`marxy:files:${dir}`), HOME);
    await waitText(p, `[data-marxy-ex-col="${HOME}"] .marxy-l-nm`, 'Plan the move');
    const text = files[NONE] + titled('Named at last');
    await p.evaluate(async ([path, text]) => {
      const { shell, index } = window.__marxyHandle;
      await shell.writeFileAtomic(path, new TextEncoder().encode(text));
      index.applyEvents([{ kind: 'modified', path }]);
      await index.settled();
    }, [NONE, text]);
    await waitText(p, '.marxy-tabbar .marxy-tab-name', 'Named at last');
    await waitText(p, `[data-marxy-ex-col="${HOME}"] .marxy-l-nm`, 'Named at last');
  }));

test('no session is read before the index is done, nor one whose row is not in view', () => {
  const many = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`${HOME}/many/s${String(i).padStart(3, '0')}.jsonl`, titled(`Session ${i}`)]));
  return withFrame({ files: { ...files, ...many, '/Users/ada/loose.jsonl': titled('Not asked for') }, open: [NOTES] }, async (p) => {
    await settled(p);
    // The window opens on Places, whose rows for the three sessions beside the notes are in view.
    const atLaunch = await p.evaluate(() => {
      const { calls } = window.__marxyHandle.shell;
      return { read: calls.filter((c) => c.method === 'readTail').map((c) => c.args[0]).sort(), first: calls.findIndex((c) => c.method === 'readTail'), indexed: calls.findIndex((c) => c.method === 'mark' && c.args[0] === 'index_loaded') };
    });
    assert.deepEqual(atLaunch.read, [A, B, NONE].sort());
    assert.ok(atLaunch.indexed >= 0 && atLaunch.first > atLaunch.indexed, `read at call ${atLaunch.first}, indexed at ${atLaunch.indexed}`);
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await p.evaluate((dir) => window.__marxyHandle.open(`marxy:files:${dir}`), `${HOME}/many`);
    await waitText(p, `[data-marxy-ex-col="${HOME}/many"] .marxy-l-nm`, 'Session 0');
    await settled(p);
    const read = await tails(p);
    assert.ok(read.length > 5 && read.length < 80, `${read.length} read of 200`);
    assert.ok(!read.includes(`${HOME}/many/s199.jsonl`));
    // Outside the places a row says the file's name: no file there is read for its row.
    await p.evaluate(() => window.__marxyHandle.open('marxy:files:/Users/ada'));
    await waitText(p, '[data-marxy-ex-col="/Users/ada"][data-marxy-ex-state="ready"] .marxy-l-nm', 'loose.jsonl');
    await settled(p);
    assert.ok(!(await tails(p)).includes('/Users/ada/loose.jsonl'));
  });
});

test('in the open Line the row moved to stays chosen when a change moves it, and the top row is the best match', () => {
  const some = { [NOTES]: '# Notes\n', [`${HOME}/old-ledger-draft.md`]: 'a\n', [`${HOME}/other-ledger-of-notes.md`]: 'b\n' };
  return withFrame({ files: some, open: [NOTES] }, async (p, { mod }) => {
    await settled(p);
    await p.keyboard.press(`${mod}+p`);
    await p.waitForFunction(() => document.querySelector('#marxy-palette')?.open === true);
    await p.locator('#marxy-palette input').first().fill('ledger');
    const rows = () => p.evaluate(() => [...document.querySelectorAll('#marxy-palette .marxy-palette-row')].map((r) => [r.dataset.rowKey, r.getAttribute('aria-selected') === 'true']));
    const make = (name) => p.evaluate(async (path) => {
      const { shell, index } = window.__marxyHandle;
      await shell.writeFileAtomic(path, new TextEncoder().encode('c\n'));
      index.applyEvents([{ kind: 'created', path }]);
      await index.settled();
    }, `${HOME}/${name}`);
    await p.waitForFunction(() => document.querySelectorAll('#marxy-palette .marxy-palette-row').length >= 2);
    const before = await rows();
    assert.ok(before[0][1]);
    // Nobody chose the top row: a better match takes its place and the highlight.
    await make('ledger.md');
    await waitText(p, '#marxy-palette .marxy-palette-title', 'ledger.md');
    let now = await rows();
    assert.match(now[0][0], /\/ledger\.md/);
    assert.ok(now[0][1], JSON.stringify(now));
    // The row moved to is kept as a better match comes in above it.
    await p.keyboard.press('ArrowDown');
    const chosen = (await rows()).find((r) => r[1])[0];
    await make('ledger.txt');
    await waitText(p, '#marxy-palette .marxy-palette-title', 'ledger.txt');
    now = await rows();
    assert.ok(now.findIndex((r) => r[0] === chosen) > 1, `it moved: ${JSON.stringify(now)}`);
    assert.equal(now.find((r) => r[1])[0], chosen);
  });
});

test('two sessions of one title are told apart in the tab row', () =>
  withFrame({ files: { ...files, [B]: files[A] }, open: [A] }, async (p) => {
    await p.evaluate((b) => window.__marxyHandle.open(b), B);
    await p.waitForFunction(() => [...document.querySelectorAll('.marxy-tabbar .marxy-tab-where')].length === 2, null, { timeout: 15_000 });
    const where = await p.evaluate(() => [...document.querySelectorAll('.marxy-tabbar .marxy-tab')].map((t) => [t.querySelector('.marxy-tab-name').textContent, t.querySelector('.marxy-tab-where').textContent]));
    assert.deepEqual(where, [['Plan the move', '0a1b2c3d'], ['Plan the move', '9f8e7d6c']]);
  }));
