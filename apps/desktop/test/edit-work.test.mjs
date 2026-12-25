// An edit to one block of a long page, its undo and a change another program made read and write the blocks around the
// change, not every block of the page: the work is counted, and the page is on its grid after each, as a whole pass
// would leave it.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { bootTwoPanes } from './support/two-pane.mjs';
import { openBrowser, quiet, skip } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 240_000 }, fn);

/** Prose, headings, lists, tables and a fence now and then: eight top-level blocks to a section. */
const pageOf = (sections) =>
  `# Long\n\n${Array.from({ length: sections }, (_, i) =>
    [
      `## Section ${i}`,
      `Opening ${i}: ${'some words to fill the line out, *some emphasis* and `code`. '.repeat(3)}`,
      `- first item of ${i}\n- second item\n- third item`,
      `Middle ${i}: ${'more words that run over a line or two of the page. '.repeat(4)}`,
      `| name | count |\n| --- | --- |\n| row ${i} | ${i} |\n| other | 2 |`,
      `Closing ${i} with a [link](https://example.com/${i}).`,
      i % 4 === 0 ? '```js\nconst a = 1;\nconst b = 2;\nconst c = a + b;\n```' : `Last words of ${i}.`,
    ].join('\n\n'),
  ).join('\n\n')}\n`;

/**
 * Counts the elements of the page whose rectangle or scroll width is read, and those whose style is written. A table's
 * rectangle and its head's height are left out: at any scroll, one the change makes too, the lifted heads of tables
 * (`proposals/table-aids.ts`) read those of every table.
 */
async function countWork(page) {
  await page.evaluate(() => {
    const doc = document.querySelector('#doc');
    const work = (window.__work = { read: new Set(), written: new Set(), on: false });
    const note = (el, name) => {
      if (el instanceof HTMLTableElement ? name === 'getBoundingClientRect' : el instanceof HTMLTableSectionElement) return;
      if (work.on && el !== doc && doc.contains(el)) work.read.add(el);
    };
    for (const name of ['getBoundingClientRect', 'getClientRects']) {
      const was = Element.prototype[name];
      Element.prototype[name] = function () {
        note(this, name);
        return was.call(this);
      };
    }
    for (const [proto, name] of [[Element.prototype, 'scrollWidth'], [Element.prototype, 'clientWidth'], [HTMLElement.prototype, 'offsetHeight'], [HTMLElement.prototype, 'offsetTop']]) {
      const was = Object.getOwnPropertyDescriptor(proto, name);
      Object.defineProperty(proto, name, { ...was, get() {
        note(this, name);
        return was.get.call(this);
      } });
    }
    work.take = (records) => {
      if (work.on) for (const { target } of records) if (target !== doc) work.written.add(target);
    };
    work.observer = new MutationObserver(work.take);
    work.observer.observe(doc, { subtree: true, attributes: true, attributeFilter: ['style'] });
  });
}

/** Runs `change` in the page and answers how many elements were read and written until the passes after it are done. */
async function workOf(page, change, arg) {
  await page.evaluate(() => {
    const { calls } = window.__marxyHandle.shell;
    window.__passes = () => calls.filter((c) => c.method === 'mark' && c.args[0] === 'highlight_ms').length;
    window.__before = window.__passes();
    window.__repaints = performance.getEntriesByName('marxy:repaint').length;
    Object.assign(window.__work, { on: true, read: new Set(), written: new Set() });
  });
  await page.evaluate(change, arg);
  await page.waitForFunction(() => window.__passes() > window.__before && performance.getEntriesByName('marxy:repaint').length > window.__repaints, null, { timeout: 60_000 });
  await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.settled());
  // The hold on the reader's place ends, with a pass of its own, once the type is set.
  await quiet(page);
  return page.evaluate(() => {
    const work = window.__work;
    work.take(work.observer.takeRecords());
    work.on = false;
    const doc = document.querySelector('#doc');
    const unit = parseFloat(getComputedStyle(doc).lineHeight) / 2;
    const origin = doc.getBoundingClientRect().top;
    const off = [...doc.children].filter((el) => {
      const at = (el.getBoundingClientRect().top - origin) / unit;
      return Math.abs(at - Math.round(at)) * unit > 0.75;
    });
    return {
      read: work.read.size,
      written: work.written.size,
      how: performance.getEntriesByName('marxy:repaint').at(-1).detail.how,
      blocks: doc.children.length,
      off: off.map((el) => el.textContent.slice(0, 40)).slice(0, 5),
    };
  });
}

/** An edit that makes a paragraph a line longer, its undo, a paragraph taken out, and a change on disk: the work of each. */
async function edits(browser, sections, at) {
  const text = pageOf(sections);
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  await bootTwoPanes(page, { files: { '/c/long.md': text }, open: ['/c/long.md'] });
  await page.waitForFunction(() => document.querySelector('#doc [data-marxy-s]') !== null);
  await page.evaluate(() => window.__marxyHandle.contentComplete());
  await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.settled());
  await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'mark' && c.args[0] === 'highlight_ms'));
  await page.evaluate((section) => {
    [...document.querySelectorAll('#doc > h2')].find((h) => h.textContent === `Section ${section}`).scrollIntoView();
  }, at);
  await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.settled());
  await quiet(page);
  await countWork(page);
  const apply = ({ find, put }) => {
    const h = window.__marxyHandle;
    const { buffer, version } = h.document().snapshot();
    const start = new TextEncoder().encode(new TextDecoder().decode(buffer.bytes).split(find)[0]).length;
    return h.dispatch({ type: 'apply', range: { start, end: start + find.length }, replacement: put, label: 'edit', baseVersion: version });
  };
  const undo = () => window.__marxyHandle.dispatch({ type: 'undo' });
  const longer = { find: `Middle ${at}: `, put: `Middle ${at}: ${'words that were put in here to make it longer. '.repeat(3)}` };
  const work = {};
  work.edit = await workOf(page, apply, longer);
  work.undo = await workOf(page, undo);
  // Above the reading line, where the reader's place is held while the page moves under it.
  work.above = await workOf(page, apply, { find: `Middle ${at - 2}: `, put: longer.put.replace(`${at}`, `${at - 2}`) });
  work.aboveBack = await workOf(page, undo);
  work.taken = await workOf(page, apply, { find: `Closing ${at} with a [link](https://example.com/${at}).\n\n`, put: '' });
  work.back = await workOf(page, undo);
  work.reload = await workOf(page, async ({ find, put }) => {
    const { shell } = window.__marxyHandle;
    const text = new TextDecoder().decode(await shell.readFile('/c/long.md'));
    await shell.writeFileAtomic('/c/long.md', new TextEncoder().encode(text.replace(find, put)));
    shell.emit([{ kind: 'modified', path: '/c/long.md' }]);
  }, longer);
  await page.close();
  return work;
}

test('an edit, its undo and a reload read and write the blocks around the change, however long the page, and leave it on its grid', async () => {
  const browser = await openBrowser();
  try {
    const short = await edits(browser, 60, 30);
    const long = await edits(browser, 240, 30);
    const count = (work) => Object.entries(work).map(([name, w]) => `${name} ${w.read}/${w.written}`).join(', ');
    console.log(`read/written: ${short.edit.blocks} blocks: ${count(short)}; ${long.edit.blocks} blocks: ${count(long)}`);
    for (const [name, now] of Object.entries(long)) {
      assert.equal(now.how, 'replaced', `${name}: the page was patched, not set whole`);
      assert.deepEqual(now.off, [], `${name}: every block is on the grid`);
      assert.ok(now.read <= short[name].read + 60, `${name}: ${now.read} elements read on a page of ${now.blocks} blocks, ${short[name].read} on one of ${short[name].blocks}`);
      assert.ok(now.written <= short[name].written + 60, `${name}: ${now.written} elements written on a page of ${now.blocks} blocks, ${short[name].written} on one of ${short[name].blocks}`);
    }
  } finally {
    await browser.close();
  }
});
