// An open that the reader has already asked past is given up at each stage (read, parse, node map, render) and leaves no
// history step; a repeat open of the settled clean file reads nothing unless the file changed; and a file rewritten while its
// open was still making the page is read again once the watch is up.
// startApp and the memory shell, in WebKit. The shell's read is wrapped in the page so that "the newer request arrives
// while the older one is being read" and "the file is rewritten after it was read" are exact moments, not races.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip, until, withApp } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const bigText = () => {
  let t = '# Big\n\n';
  for (let i = 0; t.length < 700_000; i++) t += `Paragraph ${i} with *em* and [l](https://example.test/${i})  \nsecond line\n\n`;
  return t;
};
const BIG = bigText();
const FILES = {
  '/r/home.md': '# Home\n\nStart here.\n',
  '/r/big.md': BIG,
  '/r/small.md': '# Small\n\nA short one.\n',
  '/r/note.md': '# Note\n\nThe same file, asked for again.\n',
  '/r/edit.md': '# Version one\n\nThe first text.\n',
};

const heading = (page) => page.evaluate(() => document.querySelector('.marxy-article h1')?.textContent ?? null);
const readsOf = (page, path) => page.evaluate((p) => window.__marxyHandle.shell.calls.filter((c) => c.method === 'readFile' && c.args[0] === p).length, path);
const fileReadMarks = (page) => page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'mark' && c.args[0] === 'file_read').map((c) => String(c.args[2])));

test('an open asked past while it is read stops, and the page shows the newer file', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await page.evaluate(() => {
      const h = window.__marxyHandle;
      const read = h.shell.readFile.bind(h.shell);
      let asked = false;
      h.shell.readFile = async (path) => {
        const bytes = await read(path);
        if (path === '/r/big.md' && !asked) {
          asked = true;
          window.__second = h.open('/r/small.md');
        }
        return bytes;
      };
    });
    await page.evaluate(async () => {
      await window.__marxyHandle.open('/r/big.md');
      await window.__second;
    });
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Small');
    const marks = await fileReadMarks(page);
    assert.ok(!marks.some((m) => m.includes(`bytes=${Buffer.byteLength(BIG)}`)), `the big file was parsed and shown anyway: ${marks.join(' ')}`);
    assert.deepEqual((await app.sees()).notices, [], 'no failure is shown for the open that was given up');
    // The file that was given up opens in full when it is asked for next.
    await page.evaluate(() => window.__marxyHandle.open('/r/big.md'));
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Big');
  });
});

test('an open still waiting behind another is dropped when a newer one is asked for', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page) => {
    await page.evaluate(async () => {
      const h = window.__marxyHandle;
      await Promise.all([h.open('/r/big.md'), h.open('/r/small.md')]);
    });
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Small');
    assert.equal(await readsOf(page, '/r/big.md'), 0, 'the file the reader never saw is not read');
  });
});

test('the file already open, settled and clean, is not read again when asked for again', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.open('/r/note.md'));
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Note');
    const reads = await readsOf(page, '/r/note.md');
    const marks = (await fileReadMarks(page)).length;
    await page.evaluate(() => window.__marxyHandle.open('/r/note.md'));
    assert.equal(await readsOf(page, '/r/note.md'), reads, 'no second read');
    assert.equal((await fileReadMarks(page)).length, marks, 'no second open was made');
    assert.equal(await heading(page), 'Note');
    // Asked to read it again (a choice that changes how it is read), it is read again.
    await page.evaluate(() => window.__marxyHandle.open('/r/note.md', { reread: true }));
    assert.equal(await readsOf(page, '/r/note.md'), reads + 1, 'read again when asked to');
  });
});

test('a file rewritten while its open was making the page shows the new text once the watch is up', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page) => {
    await page.evaluate(() => {
      const h = window.__marxyHandle;
      const read = h.shell.readFile.bind(h.shell);
      let rewritten = false;
      h.shell.readFile = async (path) => {
        const bytes = await read(path);
        if (path === '/r/edit.md' && !rewritten) {
          rewritten = true;
          h.shell.plant('/r/edit.md', new TextEncoder().encode('# Version two\n\nThe second text, a little longer than the first.\n'));
        }
        return bytes;
      };
    });
    await page.evaluate(() => window.__marxyHandle.open('/r/edit.md'));
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Version two', undefined, { timeout: 15_000 });
  });
});

// ---- the newer open is asked for while the older one is making its page ----
// Each of these asks at a moment past the earlier checks, so that only the check for that stage can give the open up; the
// stage is shown by what the old open did not go on to make (the rest of the parse, the file_read mark, the big page).

/** Starts the page's watching of what the big file's open puts on screen: every h1 that was ever there. */
const watchHeadings = (page) =>
  page.evaluate(() => {
    window.__headings = new Set();
    const note = () => document.querySelectorAll('.marxy-article h1').forEach((h) => window.__headings.add(h.textContent));
    new MutationObserver(note).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
const headingsSeen = (page) => page.evaluate(() => [...window.__headings]);
const renderMarks = (page) =>
  page.evaluate(() => window.__marxyHandle.shell.calls.filter((c) => c.method === 'mark' && c.args[0] === 'render').map((c) => String(c.args[2])));
/** Every Worker made from now on runs `before` ahead of its owner hearing each message and `after` once it has (each as `(count, piece, ask)`). */
const hookParseWorker = (page, before, after = '') =>
  page.evaluate(([beforeSource, afterSource]) => {
    const hook = new Function('count', 'piece', 'ask', beforeSource);
    const then = new Function('count', 'piece', 'ask', afterSource);
    const Native = window.Worker;
    window.__workerMessages = 0;
    window.__finalSeen = false;
    let asked = false;
    const ask = () => {
      if (asked) return;
      asked = true;
      window.__second = window.__marxyHandle.panes().panes[0].content.open('/r/small.md');
    };
    window.Worker = class extends Native {
      constructor(...args) {
        super(...args);
        Object.defineProperty(this, 'onmessage', {
          configurable: true,
          get: () => null,
          set: (fn) => {
            this.addEventListener('message', (event) => {
              const count = ++window.__workerMessages;
              const piece = event.data?.piece;
              if (piece && 'notes' in piece) window.__finalSeen = true;
              hook(count, piece, ask);
              // With `__noFirstPart` the answer is that the file has none, and its page waits for the whole parse.
              const none = window.__noFirstPart === true && event.data && 'first' in event.data;
              fn.call(this, none ? { data: { ...event.data, first: null } } : event);
              then(count, piece, ask);
            });
          },
        });
      }
    };
  }, [before, after]);

const openBigAndNewer = async (page) => {
  await page.evaluate(async () => {
    await window.__marxyHandle.open('/r/big.md');
    await window.__second;
  });
  await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Small');
};

const assertOnlySmall = async (page, app, why) => {
  const marks = await fileReadMarks(page);
  assert.ok(!marks.some((m) => m.includes(`bytes=${Buffer.byteLength(BIG)}`)), `${why}: the big file went on to be shown (${marks.join(' ')})`);
  assert.ok(!(await renderMarks(page)).some((m) => m.includes('heading=Big')), `${why}: the big page was rendered`);
  assert.ok(!(await headingsSeen(page)).includes('Big'), `${why}: the big page was on screen`);
  assert.deepEqual((await app.sees()).notices, [], `${why}: no failure is shown for the open that was given up`);
};

test('asked for a newer open while the parse of the older runs, the parse stops where it is', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await watchHeadings(page);
    // The first answer comes back (the file's first part): the whole is still being parsed when the newer open is asked for.
    await hookParseWorker(page, 'if (count === 1) ask();');
    await openBigAndNewer(page);
    assert.ok((await page.evaluate(() => window.__workerMessages)) > 0, 'the parse ran in a worker, so this asked while it ran');
    assert.equal(await page.evaluate(() => window.__finalSeen), false, 'the worker was ended before it finished the parse');
    await assertOnlySmall(page, app, 'asked during the parse');
  });
});

test('asked for a newer open while the node map of the older is made, nothing more is made for it', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await watchHeadings(page);
    // A page shown from its first part is on screen by then (first-screen.test.mjs): this is the road of a file without one.
    await page.evaluate(() => { window.__noFirstPart = true; });
    // Asked just after the last piece of the parse was handed over, once the parse has no check left to make: the node map is the stage after.
    await hookParseWorker(page, '', "if (piece && 'notes' in piece) ask();");
    await openBigAndNewer(page);
    assert.equal(await page.evaluate(() => window.__finalSeen), true, 'the parse had finished when the newer open was asked for');
    await assertOnlySmall(page, app, 'asked during the node map');
  });
});

test('asked for a newer open while the page of the older is rendered, the render stops', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page, app) => {
    await watchHeadings(page);
    await page.evaluate(() => {
      const h = window.__marxyHandle;
      const mark = h.shell.mark.bind(h.shell);
      let asked = false;
      h.shell.mark = async (name, ...rest) => {
        // `file_read` is marked once the parse and the node map are done and before `show` makes the page.
        if (name === 'file_read' && Number(String(rest[1]).slice(6)) > 100_000 && !asked) {
          asked = true;
          window.__second = h.panes().panes[0].content.open('/r/small.md');
        }
        return mark(name, ...rest);
      };
    });
    await openBigAndNewer(page);
    const marks = await fileReadMarks(page);
    assert.ok(marks.some((m) => m.includes(`bytes=${Buffer.byteLength(BIG)}`)), 'the big open reached the render before it was asked past');
    assert.ok(!(await renderMarks(page)).some((m) => m.includes('heading=Big')), `the big page was rendered: ${(await renderMarks(page)).join(' / ')}`);
    assert.ok(!(await headingsSeen(page)).includes('Big'), 'the big page was on screen');
    assert.deepEqual((await app.sees()).notices, [], 'no failure is shown for the open that was given up');
  });
});

// ---- the repeat open compares what the file is now with what the page was made from ----

test('a repeat open of the settled file whose bytes changed on disk without the watch hearing shows the new text', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page) => {
    await page.evaluate(() => window.__marxyHandle.open('/r/note.md'));
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Note');
    // A write the watch has not reported (a synced folder polls every two seconds): no event is emitted for it.
    await page.evaluate(() => window.__marxyHandle.shell.plant('/r/note.md', new TextEncoder().encode('# Note, rewritten\n\nA longer text than the one that was read, planted under the open page.\n')));
    await page.evaluate(() => window.__marxyHandle.open('/r/note.md'));
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Note, rewritten', undefined, { timeout: 15_000 });
  });
});

// ---- the stat is awaited before the read goes out ----

test('the file is stamped before it is read: a slow stat has answered when the read is made', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page) => {
    await page.evaluate(() => {
      const h = window.__marxyHandle;
      const stat = h.shell.stat.bind(h.shell);
      const read = h.shell.readFile.bind(h.shell);
      window.__statAnswered = false;
      window.__answeredAtRead = null;
      h.shell.stat = async (path) => {
        const answer = await stat(path);
        if (path === '/r/note.md' && window.__answeredAtRead === null) {
          await new Promise((resolve) => setTimeout(resolve, 150));
          window.__statAnswered = true;
        }
        return answer;
      };
      h.shell.readFile = async (path) => {
        if (path === '/r/note.md' && window.__answeredAtRead === null) window.__answeredAtRead = window.__statAnswered;
        return read(path);
      };
    });
    await page.evaluate(() => window.__marxyHandle.open('/r/note.md'));
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Note');
    assert.equal(await page.evaluate(() => window.__answeredAtRead), true, 'the read was made before the stat had answered');
  });
});

// ---- an open that was given up leaves no trace in the history, and calls nothing but onGivenUp ----

test('an open stopped for a newer one calls onGivenUp and never onLanded; one dropped from the queue calls nothing', async () => {
  await withApp({ files: FILES, open: ['/r/home.md'] }, async (page) => {
    await page.evaluate(() => {
      const h = window.__marxyHandle;
      const read = h.shell.readFile.bind(h.shell);
      let asked = false;
      h.shell.readFile = async (path) => {
        const bytes = await read(path);
        if (path === '/r/big.md' && !asked) {
          asked = true;
          window.__second = h.panes().panes[0].content.open('/r/small.md');
        }
        return bytes;
      };
    });
    const events = await page.evaluate(async () => {
      const seen = [];
      const h = window.__marxyHandle;
      const content = h.panes().panes[0].content;
      const opts = (name) => ({ onCommitted: () => seen.push(`${name}:committed`), onGivenUp: () => seen.push(`${name}:given-up`), onLanded: () => seen.push(`${name}:landed`) });
      await content.open('/r/big.md', opts('big'));
      await window.__second;
      // Queued behind another open and asked past before it began: it never started, so it reports nothing.
      await Promise.all([content.open('/r/note.md', opts('queued')), content.open('/r/edit.md', opts('newest'))]);
      return seen;
    });
    assert.deepEqual(events, ['big:committed', 'big:given-up', 'newest:committed', 'newest:landed']);
  });
});

test('a link followed and then asked past by a newer open leaves no step in the history', async () => {
  await withApp({ files: { ...FILES, '/r/links.md': '# Links\n\n[to big](./big.md)\n\n[to note](./note.md)\n' }, open: ['/r/links.md'] }, async (page) => {
    await page.evaluate(() => {
      const h = window.__marxyHandle;
      const read = h.shell.readFile.bind(h.shell);
      let asked = false;
      h.shell.readFile = async (path) => {
        const bytes = await read(path);
        if (path === '/r/big.md' && !asked) {
          asked = true;
          window.__second = h.panes().panes[0].content.open('/r/small.md');
        }
        return bytes;
      };
    });
    await page.evaluate(() => {
      [...document.querySelectorAll('#doc a')].find((x) => x.textContent === 'to big').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Small');
    assert.equal(await page.evaluate(() => window.__marxyHandle.selection.canBack()), false, 'Back would land on the page that was given up');
  });
});

test('Back asked past by a newer open before its page was shown stays where it was', async () => {
  await withApp({ files: { ...FILES, '/r/links.md': '# Links\n\n[to note](./note.md)\n' }, open: ['/r/links.md'] }, async (page) => {
    await page.evaluate(() => {
      [...document.querySelectorAll('#doc a')].find((x) => x.textContent === 'to note').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Note');
    assert.equal(await page.evaluate(() => window.__marxyHandle.selection.canBack()), true, 'the link is in the history');
    await page.evaluate(() => {
      const h = window.__marxyHandle;
      // The page of the file Back goes to is kept warm, so no read is made for it: every open is announced to the shell first.
      const opened = h.shell.markOpened?.bind(h.shell);
      let asked = false;
      h.shell.markOpened = async (path) => {
        if (path === '/r/links.md' && !asked) {
          asked = true;
          window.__second = h.panes().panes[0].content.open('/r/small.md');
        }
        return opened?.(path);
      };
    });
    await page.evaluate(() => window.__marxyHandle.selection.back());
    await until(page, () => document.querySelector('.marxy-article h1')?.textContent === 'Small');
    assert.equal(await page.evaluate(() => window.__marxyHandle.selection.canBack()), true, 'the step back that was given up is still there');
  });
});
