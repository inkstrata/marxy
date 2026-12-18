// Metadata follows the explorer's cursor: the panel names the row under it and gives the listing's facts, a step of the cursor
// reads no file for it, and with the glance focused it gives the glance's own account. Playwright WebKit over the memory shell.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { showPanel, skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const DIR = '/Users/ada/Meta';
const files = {
  '/Users/ada/Documents/a.txt': 'plain\n',
  [`${DIR}/a.md`]: '# Alpha\n\nfirst words\n',
  [`${DIR}/b.txt`]: 'bravo text\nsecond\n',
  [`${DIR}/c-big.txt`]: Buffer.alloc(3 * 1024 * 1024, 'abcdefghij\n'),
  [`${DIR}/sub/inner.txt`]: 'deeper\n',
};

const col = `[data-marxy-ex-col="${DIR}"]`;
const BODY = '.marxy-drawer .marxy-l-body[data-marxy-left="metadata"]';
const account = (p) =>
  p.evaluate((sel) => {
    const body = document.querySelector(sel);
    return {
      name: body?.querySelector('.marxy-l-hero .marxy-l-k1')?.textContent ?? null,
      facts: Object.fromEntries([...(body?.querySelectorAll('.marxy-l-kv') ?? [])].map((r) => [r.children[0].textContent, r.children[1].textContent])),
    };
  }, BODY);
const named = (p, name) => p.waitForFunction(([sel, n]) => document.querySelector(`${sel} .marxy-l-hero .marxy-l-k1`)?.textContent === n, [BODY, name]);
const calls = (p, method) => p.evaluate((m) => window.__marxyHandle.shell.calls.filter((c) => c.method === m).length, method);

async function atExplorer(p) {
  await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
  await p.evaluate((a) => window.__marxyHandle.open(a), `marxy:files:${DIR}`);
  await p.waitForSelector(`${col}[data-marxy-ex-state="ready"] [role="option"]`);
  await p.click(`${col} [role="option"]:has-text("a.md")`);
  await p.focus(`${col} .marxy-ex-body`);
  await showPanel(p, 'metadata');
}

test('Metadata names the row under the cursor and follows it down the list', async () => {
  await withFrame({ files, open: ['/Users/ada/Documents/a.txt'] }, async (p) => {
    await atExplorer(p);
    await named(p, 'a.md');
    const first = await account(p);
    assert.equal(first.facts.Kind, 'Markdown');
    assert.ok(first.facts.Size, 'the size is the listing’s');
    await p.keyboard.press('ArrowDown');
    await named(p, 'b.txt');
    assert.notEqual((await account(p)).facts.Kind, undefined);
    await p.keyboard.press('ArrowDown');
    await named(p, 'c-big.txt');
    assert.match((await account(p)).facts.Size, /MB/);
  });
});

test('a step of the cursor asks the shell for no file on Metadata’s account', async () => {
  await withFrame({ files, open: ['/Users/ada/Documents/a.txt'] }, async (p) => {
    await atExplorer(p);
    await named(p, 'a.md');
    const [stats, reads] = [await calls(p, 'stat'), await calls(p, 'readFile')];
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowDown']) await p.keyboard.press(key);
    await named(p, 'c-big.txt');
    assert.equal(await calls(p, 'stat'), stats, 'no stat per step');
    assert.equal(await calls(p, 'readFile'), reads, 'no file read per step');
  });
});

test('a folder under the cursor is described as a folder', async () => {
  await withFrame({ files, open: ['/Users/ada/Documents/a.txt'] }, async (p) => {
    await atExplorer(p);
    await p.click(`${col} [role="option"]:has-text("sub")`);
    await p.focus(`${col} .marxy-ex-body`);
    await named(p, 'sub');
    assert.equal((await account(p)).facts.Kind, 'folder');
  });
});

test('with the glance focused, Metadata gives the glance’s account: what is shown of the file', async () => {
  await withFrame({ files, open: ['/Users/ada/Documents/a.txt'] }, async (p) => {
    await atExplorer(p);
    await p.keyboard.press('Space');
    await p.waitForSelector('[data-marxy-app-page="glance"] .marxy-gl-text');
    await p.click('[data-marxy-app-page="glance"] .marxy-gl-body');
    await named(p, 'a.md');
    await p.waitForFunction((sel) => /whole file/.test(document.querySelector(sel)?.textContent ?? ''), BODY);
    assert.equal((await account(p)).facts.Shown, 'the whole file, as plain text');
    // A file longer than the glance reads says how much of it is drawn.
    await p.focus(`${col} .marxy-ex-body`);
    await p.click(`${col} [role="option"]:has-text("c-big.txt")`);
    await p.click('[data-marxy-app-page="glance"] .marxy-gl-body');
    await p.waitForFunction((sel) => /first 2 MB/.test(document.querySelector(sel)?.textContent ?? ''), BODY);
    assert.equal((await account(p)).facts.Shown, 'first 2 MB, as plain text');
  });
});
