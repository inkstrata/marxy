// The page's geometry table (view/mounted-set.ts) against the page. After each kind of change, once the page is quiet,
// every mounted record's top in the table is the page's, in grid units; the reading position the view reads (from the
// few blocks the table finds around the reading line) is the one a block list of the whole page gives; and the view
// puts a place back where the whole list would. Also: an open that lands deep in a long page, notes in the margin, an
// item that grows inside a list that does not, a change of a few blocks (the first, the last, one taken out, a long list
// moved down) splicing the table rather than building it again
// (only the boxes around the change read), a reader told the frame after the table moved, and a place read inside
// one long list costing the same at four times the items, and the holds (a width change, a landing, a change made in
// place) keeping the place the table last saw with the whole list emptied, and what it saw let go at the top or, while
// the page is hidden, once the reading line has left it. Every place compared is checked to have come
// from the table, not the whole list the view keeps beside it. Counted reads, and one growth in time. WebKit, over the shipped
// skeleton and the memory shell.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test as nodeTest } from 'node:test';
import { frames, quiet as stillFor, scrollSettled, skip, typesetIdle, until, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 400_000 }, fn);

const sentence = (n) => `Sentence ${n} of the reader keeps a place on the page while paragraphs are set line by line and the rag is balanced.`;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="317"><rect width="300" height="317" fill="#888"/></svg>';
const MATHS = ['$$', String.raw`\sum_{k=1}^{n} k = \frac{n(n+1)}{2}`, '$$'].join('\n');
const CODE = ['```js', 'const x = 1;', 'const y = 2;', '```'].join('\n');

/** Prose with images, maths, code, lists, quotes and link definitions among it: every kind of block that changes height after it is first drawn, and one that draws nothing. */
function mixed(count = 700) {
  const out = [];
  for (let n = 0; n < count; n++) {
    out.push(
      n % 30 === 0 ? `## Part ${n}`
        : n % 37 === 0 ? `![pic](./pic${n}.svg)`
        : n % 41 === 0 ? MATHS
        : n % 43 === 0 ? `[ref${n}]: ./elsewhere${n}.md`
        : n % 13 === 0 ? `- ${sentence(n)}\n- ${sentence(n + 1)} ${sentence(n + 2)}\n- ${sentence(n + 3)}`
        : n % 19 === 0 ? `> ${sentence(n)}\n>\n> ${sentence(n + 1)}`
        : n % 23 === 0 ? CODE
        : Array.from({ length: 4 }, (_, i) => sentence(n + i)).join(' '),
    );
  }
  return `${out.join('\n\n')}\n`;
}

/** Puts the checks on `window`: `__tableDiff()` and `__positionDiff()` list where the table, or what the view reads from it, differs from the page. */
async function install(page) {
  await page.evaluate(async () => {
    const { buildBlocks } = await import('/src/render/post.ts');
    const { currentPosition } = await import('/src/position/position.ts');
    const view = () => window.__marxyHandle.panes().panes[0].view;
    const article = document.getElementById('doc');
    window.__offset = () => {
      const scroller = view().scroller;
      return article.getBoundingClientRect().top - (scroller === document.documentElement ? 0 : scroller.getBoundingClientRect().top) + scroller.scrollTop;
    };
    /** The table against the page: each mounted record's top, in grid units from the first record's. */
    window.__tableDiff = () => {
      const set = view().mountedSet();
      const table = set.table();
      if (!table) return ['no table'];
      const first = new Map();
      for (const el of article.children) {
        const i = set.recordOf(el);
        if (i !== undefined && !first.has(i)) first.set(i, el);
      }
      const out = [];
      if (first.size === 0) return ['no record is mounted'];
      // The grid's unit, half a line: every top is on one.
      const unit = parseFloat(getComputedStyle(article).lineHeight) / 2;
      const origin = article.getBoundingClientRect().top;
      const top = (el) => el.getBoundingClientRect().top - origin;
      const zero = top(first.get(Math.min(...first.keys())));
      for (const [i, el] of first) {
        if (el.getClientRects().length === 0) continue;
        // Within a unit: a top a grid pass has not reached yet sits between two units.
        const want = Math.round((top(el) - zero) / unit);
        if (Math.abs(table.topUnits(i) - want) > 1) {
          out.push(`record ${i} (${el.tagName}): table ${table.topUnits(i)}, page ${want}`);
          if (out.length === 1) {
            // What the records just above the first difference hold, to say where it came from.
            const rows = [];
            for (let k = Math.max(0, i - 6); k <= i; k++) {
              const r = table.record(k);
              const e = first.get(k);
              rows.push(`${k}:${r.kind}/${r.units}${r.measured ? '' : '?'}/${e ? `${e.tagName}@${e.getAttribute('data-marxy-s')} ${(top(e) - zero).toFixed(1)}px` : 'none'}`);
            }
            out.push(`unit ${unit}px; ${rows.join(' | ')}`);
          }
        }
        if (!table.record(i).mounted) out.push(`record ${i} is in the page, not marked mounted`);
        if (out.length > 6) break;
      }
      return out;
    };
    /** Positions the view reads, and the places it puts back, against a block list of the whole page. */
    window.__positionDiff = (steps = 40) => {
      const v = view();
      const scroller = v.scroller;
      const path = window.__marxyHandle.currentPath();
      const whole = buildBlocks(article, v.document().nodeMap);
      const offset = window.__offset();
      const max = scroller.scrollHeight - scroller.clientHeight;
      const out = [];
      // Every place read and put back below is the table's: one it could not answer would come from the whole list.
      const asked = v.mountedSet().stats.answers;
      let calls = 0;
      for (let k = 1; k <= steps && out.length < 8; k++) {
        scroller.scrollTop = Math.round((max * k) / (steps + 1));
        const want = currentPosition(scroller, whole, path, 'rendered', offset);
        const got = v.blockPosition(path, 'rendered');
        calls += 1;
        if (want.byteOffset !== got.byteOffset || Math.abs(want.fraction - got.fraction) > 0.002 || Math.abs((want.lead ?? 0) - (got.lead ?? 0)) > 0.5) {
          out.push(`at ${scroller.scrollTop}: whole ${JSON.stringify(want)}, table ${JSON.stringify(got)}`);
          continue;
        }
        const at = scroller.scrollTop;
        scroller.scrollTop = 0;
        v.restore(want);
        calls += 1;
        if (Math.abs(scroller.scrollTop - at) > 1 && want.fraction > 0 && want.fraction < 1) out.push(`put back ${JSON.stringify(want)} at ${scroller.scrollTop}, was ${at}`);
      }
      const answered = v.mountedSet().stats.answers - asked;
      if (answered !== calls) out.push(`the table answered ${answered} of ${calls} places`);
      return out;
    };
  });
}

/** Scrolls through the page a screen at a time, as a reader would, letting each frame paint. */
async function scrollThrough(page, steps = 30) {
  for (let i = 0; i < steps; i++) {
    await page.evaluate(() => {
      window.__marxyHandle.panes().panes[0].view.scroller.scrollTop += 1400;
    });
    await frames(page, 2);
  }
}

/** Until the typesetter has gone quiet again and two frames have painted: when the table must equal the page. */
async function quiet(page) {
  await stillFor(page);
  await frames(page, 3);
}

async function agrees(page, step, { positions = true } = {}) {
  await quiet(page);
  assert.deepEqual(await page.evaluate(() => window.__tableDiff()), [], `the table after ${step}`);
  if (positions) assert.deepEqual(await page.evaluate(() => window.__positionDiff()), [], `positions after ${step}`);
}

const pictures = () => Object.fromEntries(Array.from({ length: 700 }, (_, n) => n).filter((n) => n % 37 === 0).map((n) => [`/r/pic${n}.svg`, SVG]));

test('the table equals the page, and positions read from it equal the whole page\'s, through opening, scrolling, width changes, splices, a theme, a margin-only change, Source and another document', async () => {
  await withApp({ files: { '/r/long.md': mixed(), '/r/other.md': mixed(120), ...pictures() }, open: ['/r/long.md'], full: false, viewport: { width: 1280, height: 900 } }, async (page) => {
    await typesetIdle(page);
    await install(page);
    await agrees(page, 'opening');
    await scrollThrough(page);
    await agrees(page, 'scrolling through, images sized and type set as it came near');

    await page.setViewportSize({ width: 820, height: 900 });
    await agrees(page, 'a narrower pane');
    await page.setViewportSize({ width: 1400, height: 900 });
    await agrees(page, 'a wider pane');

    // A paragraph written by an outside editor: the blocks around it are replaced and every block below moves.
    const write = (from, to) => page.evaluate(async ({ from, to }) => {
      const handle = window.__marxyHandle;
      const path = handle.currentPath();
      const text = new TextDecoder().decode(await handle.shell.readFile(path));
      await handle.shell.writeFileAtomic(path, new TextEncoder().encode(text.replace(new RegExp(from), to)));
      handle.shell.emit([{ kind: 'modified', path }]);
    }, { from, to });
    await write('## Part 300\n', 'A new paragraph an outside editor wrote, long enough to wrap a line or two on the page when it is set.\n\n## Part 300\n');
    await page.waitForFunction(() => document.getElementById('doc').textContent.includes('an outside editor wrote'));
    await agrees(page, 'a splice from outside');
    await write('A new paragraph an outside editor wrote[^\\n]*\\n\\n', '');
    await page.waitForFunction(() => !document.getElementById('doc').textContent.includes('an outside editor wrote'));
    await agrees(page, 'a block taken out');

    // A theme that changes the size of the type: every block changes size, and so does the grid unit.
    await page.evaluate(() => {
      const style = document.createElement('style');
      style.id = 'test-theme';
      style.textContent = '#doc { font-size: 19px; line-height: 30px; }';
      document.head.append(style);
    });
    await agrees(page, 'a theme change');
    // A rule that moves headings down by whole lines and changes no block's size: no block reports.
    await page.evaluate(() => {
      const style = document.createElement('style');
      style.textContent = '#doc > h2 { margin-top: 90px; }';
      document.head.append(style);
    });
    await agrees(page, 'a margin-only change');

    const units = () => page.evaluate(() => {
      const table = window.__marxyHandle.panes().panes[0].view.mountedSet().table();
      return Array.from({ length: table.count }, (_, i) => table.record(i).units);
    });
    const shown = await units();
    await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.toggleMode());
    await page.waitForFunction(() => document.body.dataset.marxyMode === 'source');
    await page.evaluate(() => document.getElementById('test-theme').remove());
    await frames(page, 3);
    // Hidden, every block reports a size of nothing: the table keeps the page as it was last shown.
    assert.deepEqual(await units(), shown, 'the table while the page is hidden for Source');
    await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.toggleMode());
    await page.waitForFunction(() => document.body.dataset.marxyMode !== 'source' && !document.getElementById('doc').hidden);
    await agrees(page, 'Source and back, the theme changed while the page was hidden');

    await page.evaluate(() => window.__marxyHandle.open('/r/other.md'));
    await page.waitForFunction(() => document.getElementById('doc').children.length < 200 && document.getElementById('doc').textContent.includes('Part 90'));
    await agrees(page, 'another document in the same article');
    const count = await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.mountedSet().table().count);
    assert.ok(count > 100 && count < 130, `the table is the new document's: ${count} records`);
  });
});

test('an open that lands deep in a long page mounts through the table and puts the landing block on the reading line', async () => {
  const parts = Array.from({ length: 3000 }, (_, n) => (n % 30 === 0 ? `## Part ${n}` : `${sentence(n)} ${sentence(n + 1)}`));
  const text = `${parts.join('\n\n')}\n`;
  const at = new TextEncoder().encode(text.slice(0, text.indexOf('## Part 2400\n'))).length;
  await withApp({ files: { '/r/start.md': '# Start\n', '/r/long.md': text }, open: ['/r/start.md'], full: false, viewport: { width: 1280, height: 900 } }, async (page) => {
    const r = await page.evaluate(async (at) => {
      const handle = window.__marxyHandle;
      await handle.open('/r/long.md', { at });
      const view = handle.panes().panes[0].view;
      const set = view.mountedSet();
      const table = set.table();
      const heading = [...document.querySelectorAll('#doc > h2')].find((h) => h.textContent === 'Part 2400');
      const line = 0.4 * view.scroller.clientHeight + (view.scroller === document.documentElement ? 0 : view.scroller.getBoundingClientRect().top);
      const box = heading?.getBoundingClientRect();
      const i = table.indexAtByte(at);
      const asked = set.stats.answers;
      const position = view.blockPosition('/r/long.md', 'rendered').byteOffset;
      view.restore({ path: '/r/long.md', byteOffset: at, fraction: 0, mode: 'rendered' });
      return {
        found: Boolean(heading),
        offLine: box ? Math.max(0, box.top - line, line - box.bottom) : null,
        position,
        answered: set.stats.answers - asked,
        records: table.count,
        mounted: table.record(i).mounted,
        recordOfHeading: heading ? set.recordOf(heading) : null,
        record: i,
      };
    }, at);
    assert.ok(r.found, 'the landing block is in the page');
    assert.ok(r.records > 2900, `${r.records} records, mounted or not`);
    assert.equal(r.recordOfHeading, r.record, 'the heading is its record in the table');
    assert.ok(r.mounted, 'the table marks the landing block mounted');
    assert.ok(r.offLine !== null && r.offLine <= 30, `the landing block is ${r.offLine} px off the reading line`);
    assert.equal(r.position, at, 'the place read back is the landing block');
    assert.equal(r.answered, 2, 'the table answered the place read and the place put back');
  });
});

test('a place read inside one long list measures a few items: the same time a call at 4,000 items as at 16,000', async (t) => {
  const CALLS = 200;
  const per = {};
  for (const n of [4000, 16000]) {
    const items = Array.from({ length: n }, (_, i) => `- Item ${i} of a long list, one block of the page.`).join('\n');
    await withApp({ files: { '/r/list.md': `# A list\n\n${items}\n` }, open: ['/r/list.md'], full: false, viewport: { width: 1280, height: 900 } }, async (page) => {
      await typesetIdle(page);
      per[n] = await page.evaluate((CALLS) => {
        const view = window.__marxyHandle.panes().panes[0].view;
        const set = view.mountedSet();
        const scroller = view.scroller;
        const path = window.__marxyHandle.currentPath();
        scroller.scrollTop = Math.round((scroller.scrollHeight - scroller.clientHeight) / 2);
        // The first read lists the list's items, once for this version of it.
        view.blockPosition(path, 'rendered');
        const before = { answers: set.stats.answers, listed: set.stats.listed };
        const seen = new Set();
        const t0 = performance.now();
        for (let k = 0; k < CALLS; k++) {
          scroller.scrollTop += k % 2 === 0 ? 7 : -5;
          seen.add(view.blockPosition(path, 'rendered').byteOffset);
        }
        const ms = (performance.now() - t0) / CALLS;
        return {
          ms,
          answers: set.stats.answers - before.answers,
          listed: set.stats.listed - before.listed,
          places: seen.size,
          items: document.querySelectorAll('#doc li').length,
        };
      }, CALLS);
    });
  }
  t.diagnostic(`blockPosition inside one list: 4,000 items ${per[4000].ms.toFixed(3)} ms a call, 16,000 items ${per[16000].ms.toFixed(3)} ms a call`);
  for (const n of [4000, 16000]) {
    assert.equal(per[n].items, n, `the list has its ${n} items`);
    assert.equal(per[n].answers, CALLS, `at ${n}, the table answered every place`);
    assert.equal(per[n].listed, 0, `at ${n}, the items were listed once, not per call`);
    assert.ok(per[n].places > 1, `at ${n}, the places read moved with the scroll`);
  }
  // Four times the items: a read bounded by the screen costs about the same; one per item would cost four times as much.
  assert.ok(per[16000].ms <= 2 * per[4000].ms + 0.25, `4,000 items ${per[4000].ms.toFixed(3)} ms, 16,000 items ${per[16000].ms.toFixed(3)} ms a call`);
});

test('notes in the margin are kept out of the table, and the place on a long reference with notes is the place a whole list gives', async () => {
  const ref = readFileSync(new URL('../../../fixtures/corpus/32-long-reference.md', import.meta.url), 'utf8');
  await withApp({ files: { '/r/ref.md': ref }, open: ['/r/ref.md'], full: false, viewport: { width: 2200, height: 1000 } }, async (page) => {
    await page.waitForFunction(() => document.querySelector('#doc > .marxy-note-margin'), null, { timeout: 60_000 });
    await typesetIdle(page);
    await install(page);
    await scrollThrough(page, 60);
    await agrees(page, 'notes set in the margin of a long reference');
    const r = await page.evaluate(() => {
      const set = window.__marxyHandle.panes().panes[0].view.mountedSet();
      const notes = [...document.querySelectorAll('#doc > .marxy-note-margin')];
      return { notes: notes.length, inTable: notes.filter((n) => set.recordOf(n) !== undefined).length };
    });
    assert.ok(r.notes > 0, 'the page has notes in its margin');
    assert.equal(r.inTable, 0);
  });
});

test('one block that grows is read alone: the table reads a handful of boxes, not one per block', async () => {
  const parts = Array.from({ length: 1200 }, (_, n) => (n % 30 === 0 ? `## Part ${n}` : `${sentence(n)} ${sentence(n + 1)}`));
  await withApp({ files: { '/r/long.md': `${parts.join('\n\n')}\n` }, open: ['/r/long.md'], full: false, viewport: { width: 1280, height: 900 } }, async (page) => {
    await typesetIdle(page);
    await install(page);
    await quiet(page);
    const r = await page.evaluate(async () => {
      const set = window.__marxyHandle.panes().panes[0].view.mountedSet();
      const article = document.getElementById('doc');
      const frame = () => new Promise((res) => requestAnimationFrame(res));
      const before = { reads: set.stats.reads, callbacks: set.stats.callbacks };
      // Count every box the page is asked for while the change is heard.
      let rects = 0;
      const bounding = Element.prototype.getBoundingClientRect;
      const client = Element.prototype.getClientRects;
      Element.prototype.getBoundingClientRect = function () {
        rects++;
        return bounding.call(this);
      };
      Element.prototype.getClientRects = function () {
        rects++;
        return client.call(this);
      };
      article.children[600].style.paddingBottom = '48px';
      await frame();
      await frame();
      Element.prototype.getBoundingClientRect = bounding;
      Element.prototype.getClientRects = client;
      return { records: set.table().count, reads: set.stats.reads - before.reads, callbacks: set.stats.callbacks - before.callbacks, rects, diff: window.__tableDiff() };
    });
    assert.ok(r.records > 1000, `${r.records} records`);
    assert.ok(r.callbacks >= 1, 'the change was heard');
    assert.ok(r.reads <= 8, `${r.reads} tops read`);
    assert.ok(r.rects <= 16, `${r.rects} boxes asked of the page in all`);
    assert.deepEqual(r.diff, []);
  });
});

test('a change that replaces a few blocks splices the table: it is not built again, and only the boxes around the change are read', async () => {
  const parts = Array.from({ length: 1200 }, (_, n) => (n % 30 === 0 ? `## Part ${n}` : `${sentence(n)} ${sentence(n + 1)}`));
  await withApp({ files: { '/r/long.md': `${parts.join('\n\n')}\n` }, open: ['/r/long.md'], full: false, viewport: { width: 1280, height: 900 } }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.contentComplete());
    await typesetIdle(page);
    await install(page);
    await quiet(page);
    const stats = () => page.evaluate(() => {
      const set = window.__marxyHandle.panes().panes[0].view.mountedSet();
      return { builds: set.stats.builds, splices: set.stats.splices, reads: set.stats.reads, count: set.table().count };
    });
    const write = (from, to) => page.evaluate(async ({ from, to }) => {
      const handle = window.__marxyHandle;
      const path = handle.currentPath();
      const text = new TextDecoder().decode(await handle.shell.readFile(path));
      await handle.shell.writeFileAtomic(path, new TextEncoder().encode(text.replace(from, to)));
      handle.shell.emit([{ kind: 'modified', path }]);
    }, { from, to });
    const before = await stats();
    assert.ok(before.count > 1000, `${before.count} records`);
    // A paragraph and a heading written in the middle of the page by another program: every block below moves.
    await write('## Part 600\n', 'A paragraph another program wrote in the middle of the page.\n\n## Part 599½\n\n## Part 600\n');
    await page.waitForFunction(() => document.getElementById('doc').textContent.includes('another program wrote'));
    await agrees(page, 'blocks added in the middle', { positions: false });
    const added = await stats();
    console.log(`tops read after a change in the middle of ${before.count} records: ${added.reads - before.reads}`);
    assert.equal(added.builds, before.builds, 'the table was spliced, not built again');
    assert.equal(added.splices, before.splices + 1, 'one splice');
    assert.equal(added.count, before.count + 2, 'two records more');
    // Built again, every block in the page is measured anew: a read for each of more than a thousand.
    assert.ok(added.reads - before.reads <= 60, `${added.reads - before.reads} tops read after the change`);

    await write('A paragraph another program wrote in the middle of the page.\n\n## Part 599½\n\n', '');
    await page.waitForFunction(() => !document.getElementById('doc').textContent.includes('another program wrote'));
    await agrees(page, 'the blocks taken out again');
    const removed = await stats();
    assert.equal(removed.builds, before.builds, 'spliced again, not built');
    assert.equal(removed.count, before.count, 'the records it had');
  });
});

test('a change to the first block, to the last block and a block taken out of the middle each splice the table to what a build from the new parse gives', async () => {
  const parts = Array.from({ length: 400 }, (_, n) => (n % 30 === 5 ? `## Part ${n}` : `${sentence(n)} ${sentence(n + 1)}`));
  await withApp({ files: { '/r/long.md': `${parts.join('\n\n')}\n` }, open: ['/r/long.md'], full: false, viewport: { width: 1280, height: 900 } }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.contentComplete());
    await typesetIdle(page);
    await install(page);
    await quiet(page);
    // The table against a build from the parse the page shows: one record per top-level block, each where its block starts
    // and of its kind, the last ending at the file's end; the heights are checked against the page by `agrees`.
    const bytesDiff = () => page.evaluate(() => {
      const view = window.__marxyHandle.panes().panes[0].view;
      const table = view.mountedSet().table();
      const ast = view.document().ast;
      const out = [];
      if (table.count !== ast.children.length) out.push(`${table.count} records for ${ast.children.length} blocks`);
      if (table.byteLength !== ast.src.end) out.push(`the records end at ${table.byteLength}, the file at ${ast.src.end}`);
      for (let i = 0; i < ast.children.length && out.length < 6; i++) {
        const want = i === 0 ? 0 : ast.children[i].src.start;
        if (table.startByte(i) !== want || table.record(i).kind !== ast.children[i].type) {
          out.push(`record ${i}: ${table.record(i).kind} at ${table.startByte(i)}, block ${ast.children[i].type} at ${want}`);
        }
      }
      return out;
    });
    const stats = () => page.evaluate(() => {
      const s = window.__marxyHandle.panes().panes[0].view.mountedSet().stats;
      return { builds: s.builds, splices: s.splices };
    });
    const write = (edit) => page.evaluate(async (edit) => {
      const handle = window.__marxyHandle;
      const path = handle.currentPath();
      const text = new TextDecoder().decode(await handle.shell.readFile(path));
      const next = edit === 'first'
        ? text.replace(/^Sentence 0 /, 'The first sentence, rewritten from outside and long enough to wrap onto another line of the page. Sentence 0 ')
        : edit === 'last'
          ? text.replace(/\n$/, ' A last sentence added from outside, long enough to wrap onto another line of the page.\n')
          : text.replace(/\n\nSentence 200 [^\n]*/, '');
      await handle.shell.writeFileAtomic(path, new TextEncoder().encode(next));
      handle.shell.emit([{ kind: 'modified', path }]);
    }, edit);
    const spliced = async (step, edit) => {
      const before = await stats();
      const end = await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.document().ast.src.end);
      await write(edit);
      // The page shows the new parse: every edit here changes the file's length.
      await page.waitForFunction((end) => window.__marxyHandle.panes().panes[0].view.document().ast.src.end !== end, end);
      await agrees(page, step);
      assert.deepEqual(await bytesDiff(), [], `the records after ${step}`);
      const after = await stats();
      assert.equal(after.builds, before.builds, `${step}: the table was not built again`);
      assert.equal(after.splices, before.splices + 1, `${step}: the table was spliced`);
    };

    await page.evaluate(() => { window.__marxyHandle.panes().panes[0].view.scroller.scrollTop = 3000; });
    await scrollSettled(page);
    await spliced('a change to the first block', 'first');
    await spliced('a change to the last block', 'last');
    await spliced('a block taken out of the middle', 'middle');
  });
});

test('a long list moved down the file by a splice above it: places inside it are read and put back where the whole page puts them', async () => {
  const items = Array.from({ length: 1500 }, (_, i) => `- Item ${i} of a long list, one block of the page.`).join('\n');
  const prose = (from) => Array.from({ length: 10 }, (_, n) => `${sentence(from + n)} ${sentence(from + n + 1)}`).join('\n\n');
  await withApp({ files: { '/r/list.md': `${prose(0)}\n\n${items}\n\n${prose(20)}\n` }, open: ['/r/list.md'], full: false, viewport: { width: 1280, height: 900 } }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.contentComplete());
    await typesetIdle(page);
    await install(page);
    // Places read and put back all down the page: the list's items are listed, where each one starts with them.
    await agrees(page, 'opening');
    const splices = () => page.evaluate(() => window.__marxyHandle.panes().panes[0].view.mountedSet().stats.splices);
    const before = await splices();
    // A paragraph of some forty items' bytes written just above the list: every item starts that much further on.
    await page.evaluate(async (added) => {
      const handle = window.__marxyHandle;
      const path = handle.currentPath();
      const text = new TextDecoder().decode(await handle.shell.readFile(path));
      const at = text.indexOf('- Item 0 ');
      await handle.shell.writeFileAtomic(path, new TextEncoder().encode(`${text.slice(0, at)}${added}\n\n${text.slice(at)}`));
      handle.shell.emit([{ kind: 'modified', path }]);
    }, `Written above the list by another program. ${sentence(90).repeat(18)}`);
    await page.waitForFunction(() => document.getElementById('doc').textContent.includes('Written above the list'));
    assert.equal(await splices(), before + 1, 'the table was spliced');
    await agrees(page, 'a splice above the list');
  });
});

test('an item that grows inside a list padded back to the size it had: positions in the list follow the item', async () => {
  const parts = Array.from({ length: 200 }, (_, n) => (n === 100
    ? Array.from({ length: 12 }, (_, i) => `- ${sentence(n + i)}`).join('\n')
    : `${sentence(n)} ${sentence(n + 1)}`));
  await withApp({ files: { '/r/long.md': `${parts.join('\n\n')}\n` }, open: ['/r/long.md'], full: false, viewport: { width: 1280, height: 900 } }, async (page) => {
    await typesetIdle(page);
    await install(page);
    await quiet(page);
    const r = await page.evaluate(async () => {
      const { buildBlocks } = await import('/src/render/post.ts');
      const { currentPosition } = await import('/src/position/position.ts');
      const view = window.__marxyHandle.panes().panes[0].view;
      const article = document.getElementById('doc');
      const frame = () => new Promise((res) => requestAnimationFrame(res));
      const list = article.querySelector(':scope > ul');
      const items = list.querySelectorAll('li');
      const scroller = view.scroller;
      const offset = window.__offset();
      const listTop = list.getBoundingClientRect().top - article.getBoundingClientRect().top;
      const lineAt = (y) => { scroller.scrollTop = y + offset - 0.4 * scroller.clientHeight; };
      // Read in the list first, so anything a table might keep of it is kept.
      lineAt(listTop + 10);
      view.blockPosition('/r/long.md', 'rendered');
      const height = list.getBoundingClientRect().height;
      // The first item grows by 40 px; the list loses 40 px of padding, so its own size is what it was.
      items[0].style.paddingBottom = '40px';
      list.style.height = `${height}px`;
      list.style.boxSizing = 'border-box';
      list.style.overflow = 'hidden';
      await frame();
      await frame();
      const whole = buildBlocks(article, view.document().nodeMap);
      const off = [];
      for (let y = listTop; y < listTop + height; y += 7) {
        lineAt(y);
        if (Math.abs(scroller.scrollTop - (y + offset - 0.4 * scroller.clientHeight)) > 1) continue;
        const want = currentPosition(scroller, whole, '/r/long.md', 'rendered', offset);
        const got = view.blockPosition('/r/long.md', 'rendered');
        if (want.byteOffset !== got.byteOffset || Math.abs(want.fraction - got.fraction) > 0.002) off.push([y, want, got]);
      }
      return { same: Math.abs(list.getBoundingClientRect().height - height) < 0.5, off: off.slice(0, 3), count: off.length };
    });
    assert.ok(r.same, 'the list kept its size');
    assert.deepEqual(r.off, [], `${r.count} places in the list differ from a whole list`);
  });
});

test('a reader who read a place in the frame before the table heard of a change is told the next frame, once, and not after it stops listening', async () => {
  const parts = Array.from({ length: 300 }, (_, n) => (n % 30 === 0 ? `## Part ${n}` : `${sentence(n)} ${sentence(n + 1)}`));
  await withApp({ files: { '/r/long.md': `${parts.join('\n\n')}\n` }, open: ['/r/long.md'], full: false, viewport: { width: 1280, height: 900 } }, async (page) => {
    await typesetIdle(page);
    await quiet(page);
    const r = await page.evaluate(async () => {
      const view = window.__marxyHandle.panes().panes[0].view;
      const set = view.mountedSet();
      const article = document.getElementById('doc');
      const frame = () => new Promise((res) => requestAnimationFrame(res));
      let told = 0;
      const off = set.onMoved(() => { told++; });
      // Read in this frame, then the page moves under the reading line in the same frame: told the frame after the table hears.
      view.scroller.scrollTop = 3000;
      view.blockPosition('/r/long.md', 'rendered');
      article.children[2].style.paddingBottom = '90px';
      const atOnce = told;
      await frame();
      await frame();
      await frame();
      await frame();
      const after = told;
      off();
      view.blockPosition('/r/long.md', 'rendered');
      article.children[3].style.paddingBottom = '60px';
      await frame();
      await frame();
      await frame();
      return { atOnce, after, gone: told - after };
    });
    assert.equal(r.atOnce, 0, 'not told in the frame it read in');
    assert.equal(r.after, 1, 'told once, after the table heard');
    assert.equal(r.gone, 0, 'a reader who stopped listening is not told');
  });
});

test('the holds keep the place the table last saw: a narrower and a wider window, a landing and a change made in place, with no whole block list to read', async () => {
  const parts = Array.from({ length: 600 }, (_, n) => (n % 30 === 0 ? `## Part ${n}` : n % 7 === 0 ? `- ${sentence(n)}\n- ${sentence(n + 1)} ${sentence(n + 2)}` : `${sentence(n)} ${sentence(n + 1)} ${sentence(n + 2)}`));
  const text = `${parts.join('\n\n')}\n`;
  const heading = new TextEncoder().encode(text.slice(0, text.indexOf('## Part 450\n'))).length;
  await withApp({ files: { '/r/long.md': text }, open: ['/r/long.md'], full: false, viewport: { width: 1280, height: 900 } }, async (page) => {
    // Headings whose height follows the article's width, as a picture's does: a new width moves the page under the reading
    // line as soon as it is laid out, before any paragraph is set again, so a place read then is not the one the reader saw.
    await page.evaluate(() => {
      const style = document.createElement('style');
      style.textContent = '#doc > h2 { padding-top: 25%; }';
      document.head.append(style);
    });
    await typesetIdle(page);
    // The whole block list the view keeps beside the table now reads empty and takes nothing: a hold that read it would
    // find no place (the top of the file) and put nothing back.
    await page.evaluate(() => {
      const open = window.__marxyHandle.panes().panes[0].view.document();
      Object.defineProperty(open, 'blocks', { configurable: true, get: () => [], set() {} });
    });
    const place = () => page.evaluate(() => window.__marxyHandle.panes().panes[0].view.blockPosition('/r/long.md', 'rendered'));
    const looks = () => page.evaluate(() => window.__marxyHandle.panes().panes[0].view.mountedSet().stats.looks);
    await page.evaluate(() => { window.__marxyHandle.panes().panes[0].view.scroller.scrollTop = 9000; });
    await scrollSettled(page);
    await quiet(page);
    const looked = await looks();
    assert.ok(looked > 0, 'the table kept what the reader saw at the scroll');
    const start = await place();
    assert.ok(start.byteOffset > 0, 'the reader is down the page');
    const kept = (step, got) => {
      assert.equal(got.byteOffset, start.byteOffset, `${step}: the block on the reading line (${JSON.stringify(got)}, was ${JSON.stringify(start)})`);
      assert.ok(Math.abs(got.fraction - start.fraction) <= 0.08, `${step}: as far down it (${got.fraction}, was ${start.fraction})`);
    };

    // A new width sets every paragraph again: the place is read as the reader saw it at the old one. Narrower than the
    // measure, so the article itself changes width and the page under the reading line is another one once laid out.
    await page.setViewportSize({ width: 600, height: 900 });
    await typesetIdle(page);
    kept('a narrower window', await place());
    await page.setViewportSize({ width: 1280, height: 900 });
    await typesetIdle(page);
    kept('a wider window', await place());

    // A landing on a heading puts its block on the reading line, read from the blocks the table finds at its byte.
    await page.evaluate((at) => {
      window.__offLine = () => {
        const view = window.__marxyHandle.panes().panes[0].view;
        const h = [...document.querySelectorAll('#doc > h2')].find((e) => e.textContent === 'Part 450');
        const line = 0.4 * view.scroller.clientHeight;
        const box = h?.getBoundingClientRect();
        return box ? Math.max(0, box.top - line, line - box.bottom) : null;
      };
      window.__marxyHandle.panes().panes[0].view.landOn(at);
    }, heading);
    await until(page, () => { const off = window.__offLine(); return off !== null && off <= 30; }, undefined, { timeout: 20_000 })
      .catch(async () => assert.fail(`the heading landed ${await page.evaluate(() => window.__offLine())} px off the reading line`));
    await quiet(page);

    // A change made in place above the reading line (an editor opening in a block): the reader stays on what they read.
    const before = await place();
    const after = await page.evaluate(() => {
      const view = window.__marxyHandle.panes().panes[0].view;
      const line = 0.4 * view.scroller.clientHeight;
      const above = [...document.getElementById('doc').children].filter((el) => el.getBoundingClientRect().bottom < line - 200).pop();
      view.holdPlace(() => { above.style.paddingBottom = '400px'; });
      return view.blockPosition('/r/long.md', 'rendered');
    });
    assert.equal(after.byteOffset, before.byteOffset, `a change in place: ${JSON.stringify(after)}, was ${JSON.stringify(before)}`);
    assert.ok(Math.abs(after.fraction - before.fraction) <= 0.02, `a change in place: as far down the block (${after.fraction}, was ${before.fraction})`);
  });
});

test('what the table last saw is let go at the top, and while the page is hidden once the reading line has left the blocks it kept', async () => {
  const parts = Array.from({ length: 300 }, (_, n) => (n % 30 === 0 ? `## Part ${n}` : `${sentence(n)} ${sentence(n + 1)}`));
  await withApp({ files: { '/r/long.md': `${parts.join('\n\n')}\n` }, open: ['/r/long.md'], full: false, viewport: { width: 1280, height: 900 } }, async (page) => {
    await typesetIdle(page);
    await quiet(page);
    const r = await page.evaluate(() => {
      const set = window.__marxyHandle.panes().panes[0].view.mountedSet();
      const article = document.getElementById('doc');
      const kept = () => set.seen() !== null;
      set.look(6000);
      const shown = kept();
      // Hidden, as for Source: nothing can be read, and what was seen stands while the reading line is among it.
      article.style.display = 'none';
      set.look(6010);
      const hiddenNear = kept();
      set.look(60_000);
      const hiddenFar = kept();
      article.style.display = '';
      set.look(6000);
      const again = kept();
      set.look(null);
      const atTop = kept();
      return { shown, hiddenNear, hiddenFar, again, atTop };
    });
    assert.equal(r.shown, true, 'kept what it saw');
    assert.equal(r.hiddenNear, true, 'kept while hidden, the reading line among what it saw');
    assert.equal(r.hiddenFar, false, 'let go while hidden once the reading line left what it saw');
    assert.equal(r.again, true, 'kept again once shown');
    assert.equal(r.atTop, false, 'let go at the top');
  });
});
