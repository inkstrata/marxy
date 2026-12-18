// What the view does around the typesetter: no whole block list built for a Markdown page (its geometry table answers,
// through the app's own paths), the reading position searched in place and
// following the page, and a page that is thrown away left as it was set. Counted, not timed. WebKit, over the shipped
// skeleton and the memory shell.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test as nodeTest } from 'node:test';
import { harnessBase, routeSkeleton } from './support/two-pane.mjs';
import { elapsed, frames, openBrowser, quiet, skip } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 400_000 }, fn);

const sentence = (n) => `Sentence ${n} of the reader keeps a place on the page while paragraphs are set line by line and the rag is balanced.`;

/** Prose with a heading, a list, a quote and a piece of code among it, `blocks` top-level blocks long. */
function markdown(blocks) {
  const out = [];
  for (let n = 0; n < blocks; n++) {
    out.push(
      n % 30 === 0 ? `## Part ${n / 30 + 1}`
        : n % 13 === 0 ? `- ${sentence(n)}\n- ${sentence(n + 1)} ${sentence(n + 2)}`
        : n % 19 === 0 ? `> ${sentence(n)} ${sentence(n + 1)}`
        : n % 23 === 0 ? '```js\nconst x = 1;\nconst y = 2;\n```'
        : Array.from({ length: 4 }, (_, i) => sentence(n + i)).join(' '),
    );
  }
  return `${out.join('\n\n')}\n`;
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="317"><rect width="300" height="317" fill="#888"/></svg>';
const MATHS = ['$$', String.raw`\sum_{k=1}^{n} k = \frac{n(n+1)}{2}`, '$$'].join('\n');
const CODE = ['```js', 'const x = 1;', 'const y = 2;', '```'].join('\n');

/** Prose with images, maths, code and lists among it: every kind of block that changes height after it is first drawn. */
function mixed() {
  const out = [];
  for (let n = 0; n < 700; n++) {
    out.push(
      n % 30 === 0 ? `## Part ${n}`
        : n % 37 === 0 ? `![pic](./pic${n}.svg)`
        : n % 41 === 0 ? MATHS
        : n % 13 === 0 ? `- ${sentence(n)}\n- ${sentence(n + 1)} ${sentence(n + 2)}`
        : n % 23 === 0 ? CODE
        : n % 29 === 0 ? `Inline maths $E = mc^2$ here. ${sentence(n)} ${sentence(n + 1)}`
        : Array.from({ length: 4 }, (_, i) => sentence(n + i)).join(' '),
    );
  }
  return `${out.join('\n\n')}\n`;
}

async function boot(page, files, first) {
  const base = await harnessBase();
  await routeSkeleton(page, base);
  await page.goto(`${base}app.html`);
  await page.waitForFunction(() => typeof window.marxyApp?.start === 'function');
  await page.evaluate(async ({ files, first }) => {
    const { createMemoryShell } = await import('/src/shell/memory.ts');
    const { startApp } = await import('/src/app.ts');
    const bytes = Object.fromEntries(Object.entries(files).map(([path, text]) => [path, new TextEncoder().encode(text)]));
    window.__typesetDone = false;
    const shell = createMemoryShell(bytes);
    const mark = shell.mark.bind(shell);
    shell.mark = async (name, t, data) => {
      if (name === 'typeset_done') window.__typesetDone = true;
      return mark(name, t, data);
    };
    const handle = await startApp(shell, { argv: [first] });
    window.__marxyHandle = handle;
    await handle.ready;
  }, { files, first });
}

async function openMarkdown(page, files, first) {
  await boot(page, files, first);
  await page.evaluate(() => window.__marxyHandle.contentComplete());
  await page.waitForFunction(() => window.__typesetDone, null, { timeout: 300_000, polling: 250 });
  await page.evaluate(() => document.fonts.ready);
}

test('a Markdown page builds no whole block list through colour, images, maths, chunks, a width change, a splice, Source and another open, and its place follows the reader', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const files = { '/r/long.md': mixed() };
    for (let n = 0; n < 700; n++) if (n % 37 === 0) files[`/r/pic${n}.svg`] = SVG;
    files['/r/ref.md'] = readFileSync(new URL('../../../fixtures/corpus/32-long-reference.md', import.meta.url), 'utf8');
    const base = await harnessBase();
    await routeSkeleton(page, base);
    await page.goto(`${base}app.html`);
    await page.waitForFunction(() => typeof window.marxyApp?.start === 'function');
    // Every whole list the view builds for a Markdown page is counted, with where it was asked from.
    await page.evaluate(async () => {
      const { listStats } = await import('/src/view/rendered-view.ts');
      window.__listStats = listStats;
      window.__builtFrom = [];
      listStats.onBuild = () => window.__builtFrom.push((new Error().stack ?? '').split('\n').slice(1, 6).join(' | '));
    });
    await page.evaluate(async ({ files }) => {
      const { createMemoryShell } = await import('/src/shell/memory.ts');
      const { startApp } = await import('/src/app.ts');
      const bytes = Object.fromEntries(Object.entries(files).map(([path, text]) => [path, new TextEncoder().encode(text)]));
      const handle = await startApp(createMemoryShell(bytes), { argv: ['/r/long.md'] });
      window.__marxyHandle = handle;
      await handle.ready;
    }, { files });
    const places = [];
    const scrollThrough = async () => {
      for (let i = 0; i < 30; i++) {
        await page.evaluate(() => {
          window.__marxyHandle.panes().panes[0].view.scroller.scrollTop += 1400;
        });
        await frames(page, 4);
      }
      places.push(await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.position().byteOffset));
    };
    await scrollThrough();
    await quiet(page, { still: 60 });
    await page.setViewportSize({ width: 820, height: 900 });
    await scrollThrough();
    await quiet(page, { still: 60 });
    await page.setViewportSize({ width: 1400, height: 900 });
    await scrollThrough();
    await quiet(page, { still: 60 });
    await page.evaluate(async () => {
      const handle = window.__marxyHandle;
      await handle.contentComplete();
      const path = handle.currentPath();
      const text = new TextDecoder().decode(await handle.shell.readFile(path));
      const added = 'A new paragraph an outside editor wrote, long enough to wrap a line or two on the page when it is set.\n\n';
      await handle.shell.writeFileAtomic(path, new TextEncoder().encode(text.replace('## Part 300\n', `${added}## Part 300\n`)));
      handle.shell.emit([{ kind: 'modified', path }]);
    });
    await page.waitForFunction(() => document.getElementById('doc').textContent.includes('an outside editor wrote'), null, { timeout: 30_000 });
    await scrollThrough();
    await quiet(page, { still: 60 });
    await page.evaluate(async () => {
      const view = window.__marxyHandle.panes().panes[0].view;
      await view.toggleMode();
      await view.toggleMode();
    });
    await scrollThrough();
    await quiet(page, { still: 60 });
    await page.evaluate(() => window.__marxyHandle.open('/r/ref.md'));
    await page.evaluate(() => window.__marxyHandle.contentComplete());
    await page.evaluate(() => { window.__marxyHandle.panes().panes[0].view.scroller.scrollTop = 0; });
    await scrollThrough();
    await quiet(page, { still: 60 });
    const r = await page.evaluate(() => ({ built: window.__listStats.built, from: window.__builtFrom.slice(0, 3) }));
    console.log(`whole block lists built: ${r.built}; places read: ${places.join(', ')}`);
    assert.equal(r.built, 0, `the view built the whole block list ${r.built} times, first from: ${r.from.join(' || ')}`);
    // The place was read from the table all along: each scroll through ended past the top of the file.
    assert.ok(places.every((p) => p > 0), `every place after a scroll is past the top: ${places.join(', ')}`);
  } finally {
    await browser.close();
  }
});

test('the reading position is searched where the list stands, not in a copy of it, and follows the page moving under it', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await openMarkdown(page, { '/r/long.md': markdown(300) }, '/r/long.md');
    const r = await page.evaluate(async () => {
      const view = window.__marxyHandle.panes().panes[0].view;
      const article = document.getElementById('doc');
      const frame = () => new Promise((res) => requestAnimationFrame(res));
      document.documentElement.scrollTop = 4000;
      await frame();
      await frame();
      let copies = 0;
      const map = Array.prototype.map;
      Array.prototype.map = function (...args) {
        if (this.length > 100) copies++;
        return map.apply(this, args);
      };
      const first = view.position();
      Array.prototype.map = map;
      // The page moves under the reader in the same task: the next answer is for the page as it stands.
      const spacer = document.createElement('div');
      spacer.style.height = '600px';
      article.before(spacer);
      const moved = view.position();
      spacer.remove();
      return { copies, first: first.byteOffset, moved: moved.byteOffset };
    });
    assert.equal(r.copies, 0, `the position copied the block list ${r.copies} times`);
    assert.ok(r.moved < r.first, `after 600 px came in above the page the position is earlier (${r.first} to ${r.moved})`);
  } finally {
    await browser.close();
  }
});

test('opening another document leaves the paragraphs it replaces as they were set: no write inside them first', async () => {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await openMarkdown(page, { '/r/long.md': markdown(300), '/r/other.md': '# Other\n\nA short page.\n' }, '/r/long.md');
    await page.evaluate(async () => {
      const article = document.getElementById('doc');
      const set = article.querySelectorAll('.marxy-set').length;
      const records = [];
      const observer = new MutationObserver((list) => records.push(...list));
      observer.observe(article, { subtree: true, childList: true, characterData: true, attributes: true });
      await window.__marxyHandle.open('/r/other.md');
      window.__typesetProbe = { article, set, records, observer };
    });
    // The span in which the old page would have been put back, paragraph by paragraph.
    await elapsed(page, 300);
    const r = await page.evaluate(() => {
      const { article, set, records, observer } = window.__typesetProbe;
      records.push(...observer.takeRecords());
      observer.disconnect();
      return { set, inside: records.filter((rec) => rec.target !== article).length, title: article.querySelector('h1')?.textContent ?? null };
    });
    assert.ok(r.set > 100, `${r.set} paragraphs set before the open`);
    assert.equal(r.title, 'Other');
    // Putting every paragraph back would be a write inside each of them: hundreds of records.
    assert.ok(r.inside <= 20, `${r.inside} writes inside the old page while it was replaced`);
  } finally {
    await browser.close();
  }
});
