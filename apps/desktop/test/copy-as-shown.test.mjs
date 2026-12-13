// Select all then Copy takes the text as the page shows it: a table's cells set off by tabs and a line to a row, a
// verse's lines each on its own with no line numbers, and none of the note a data page opens with.
import { strict as assert } from 'node:assert';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test as nodeTest } from 'node:test';
import { build } from './support/shared-vite.mjs';
import { elapsed, openBrowser, skip } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip }, fn);

const desktopRoot = fileURLToPath(new URL('..', import.meta.url));
const outDir = mkdtempSync(join(tmpdir(), 'marxy-copy-as-shown-'));
let server;
let base;
let browser;

before(async () => {
  if (skip) return;
  await build({
    root: desktopRoot,
    logLevel: 'silent',
    build: { outDir, emptyOutDir: true, rollupOptions: { input: { paletteBoot: join(desktopRoot, 'test/palette-boot.html') } } },
  });
  const types = { '.html': 'text/html', '.ttf': 'font/ttf', '.js': 'text/javascript', '.css': 'text/css' };
  server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const path = join(outDir, pathname.endsWith('/') ? `${pathname}index.html` : pathname);
    if (!existsSync(path)) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', types[extname(path)] ?? 'application/octet-stream');
    res.end(readFileSync(path));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await openBrowser();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const files = (text, path) => ({ '/repo/.git/HEAD': 'ref: refs/heads/main\n', [path]: text });
const b64 = (all) => Object.fromEntries(Object.entries(all).map(([k, v]) => [k, Buffer.from(v, 'utf8').toString('base64')]));

async function open(text = DOC, path = '/repo/f.md') {
  const page = await browser.newPage({ viewport: { width: 960, height: 800 } });
  await page.goto(`${base}test/palette-boot.html`);
  await page.waitForFunction(() => typeof window.marxyPaletteBoot?.start === 'function');
  await page.evaluate(async ({ f, a }) => {
    const r = await window.marxyPaletteBoot.start(f, a);
    window.__h = r.handle;
  }, { f: b64(files(text, path)), a: [path] });
  // A code file's Rendered is its pieces (`pre.marxy-run`), split into plain lines (`data-marxy-done="lines"`) and then
  // swapped for their highlighted lines (`"highlight"`). Each swap replaces the code's children and drops a selection made
  // before it, so wait for the last: under load it lands after a test has selected, and the copy is then the page's text.
  await page.waitForFunction(() => (document.querySelector('#doc')?.textContent ?? '').trim().length > 0);
  await page.evaluate(() => {
    window.__copies = [];
    document.addEventListener('copy', (e) => window.__copies.push({ prevented: e.defaultPrevented, data: e.clipboardData.getData('text/plain') }));
  });
  return page;
}
const modifier = (page) => page.evaluate(() => (navigator.platform === 'MacIntel' ? 'Meta' : 'Control'));
const drained = (page) => page.evaluate(() => window.__h.panes().focused.view.serially(async () => {}));

const selectAll = async (page) => {
  await page.evaluate(() => {
    const article = document.querySelector('#doc .marxy-article') ?? document.querySelector('#doc');
    const range = document.createRange();
    range.selectNodeContents(article);
    const sel = document.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await elapsed(page, 50);
};
/** What the last Mod+C put on the clipboard: the shell's pasteboard write, else the page's own copy event. */
const copiedAfter = async (page, key) => {
  const writes = () => window.__h.shell.calls.filter((c) => c.method === 'clipboardWriteItem').length;
  const before = await page.evaluate(`(${writes})()`);
  const copies = await page.evaluate(() => window.__copies.length);
  await page.keyboard.press(key);
  // The command's write reaches the shell after an await; a key the page leaves alone is the native copy event.
  await page.waitForFunction(([w, before, copies]) => new Function(`return (${w})()`)() > before || window.__copies.length > copies, [writes.toString(), before, copies]);
  return page.evaluate((before) => {
    const calls = window.__h.shell.calls.filter((c) => c.method === 'clipboardWriteItem');
    if (calls.length > before) {
      return new TextDecoder().decode(calls.at(-1).args[0].find((r) => r.type === 'public.utf8-plain-text').bytes);
    }
    const native = window.__copies.at(-1);
    return native?.prevented ? native.data : null;
  }, before);
};

async function copyAll(text, path) {
  const page = await open(text, path);
  try {
    await selectAll(page);
    return await copiedAfter(page, `${await modifier(page)}+KeyC`);
  } finally {
    await page.close();
  }
}

test('a Markdown table copies a tab between cells and a line to a row', async () => {
  const copied = await copyAll('| a | b |\n| - | - |\n| one | two |\n| three | four |\n', '/repo/t.md');
  assert.ok(copied?.includes('a\tb\none\ttwo\nthree\tfour'), JSON.stringify(copied));
  assert.ok(!/\n\n/.test(copied.trim()), JSON.stringify(copied));
});

test('a poem as plain text copies one line each, without the line numbers or the page note', async () => {
  const stanza = ['A line of the first stanza', 'Another of the first stanza', 'The last of the first stanza'];
  const lines = [...stanza, ...stanza.map((l) => l.replace('first', 'second')), ...stanza.map((l) => l.replace('first', 'third'))];
  const copied = await copyAll(`${stanza.join('\n')}\n\n${lines.slice(3, 6).join('\n')}\n\n${lines.slice(6).join('\n')}\n`, '/repo/poem.txt');
  assert.ok(copied?.includes(lines.slice(0, 3).join('\n')) && copied.includes(lines.slice(6).join('\n')), JSON.stringify(copied));
  assert.ok(!/\d/.test(copied), `no line numbers: ${JSON.stringify(copied)}`);
});

test('a short CSV copies its cells as rows of tab-separated text', async () => {
  const copied = await copyAll('name,age\nada,36\nalan,41\n', '/repo/p.csv');
  assert.ok(copied?.includes('name\tage\nada\t36\nalan\t41'), JSON.stringify(copied));
});
