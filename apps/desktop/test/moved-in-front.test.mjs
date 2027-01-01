// A file in front that another program moves to another folder of the project is followed there. Its own watch hears its
// folder only, and says the file is gone; the project's says where it went. Each watch hears here what the desktop's sends
// (the memory shell holds a watch to its own folder or tree): the folder's a removal, the project's a rename, which the shell
// says by the file's id on every platform, in the same moment or some time after it said the file was gone.
import { after } from 'node:test';
import { closeHarness, bootTwoPanes } from './support/two-pane.mjs';
import { appWrites, assert, editorText, files, focusPane, paths, storeText, test, texts, toSource, typeAtLineEnd } from './support/split-same.mjs';
import { idle, inFreshPage } from './support/kit.mjs';

after(() => closeHarness());

const REMOVED = /^The file was removed from disk/;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** The app over a project at `/r` that is watched as a tree, as a repository is; `open` in its panes. */
const inProject = (open, fn) =>
  inFreshPage({ viewport: { width: 1470, height: 900 } }, async (page) => {
    await bootTwoPanes(page, { files: { ...files, '/r/p.png': PNG, '/r/.git/HEAD': 'ref: refs/heads/main\n', '/r/sub/here.md': '# Here\n' }, open, guard: true, full: true });
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'watch' && c.args[0] === '/r' && c.args[1]?.recursive));
    await fn(page);
  });

/** Moves files on disk as `mv` does, then says `events` to every watch (the moves, unless named). */
const move = (page, pairs, events = pairs.map(([path, to]) => ({ kind: 'renamed', path, to }))) =>
  page.evaluate(async ({ pairs, events }) => {
    const { shell } = window.__marxyHandle;
    for (const [from, to] of pairs) {
      const bytes = await shell.peekFile(from);
      shell.remove(from);
      shell.plant(to, bytes);
    }
    shell.emit(events);
  }, { pairs, events });

const allAt = (page, want) => page.waitForFunction((want) => window.__marxyHandle.panes().panes.map((p) => p.path()).join() === want.join(), want, { timeout: 8000 });
const gone = (page) => page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => p.host.hasAttribute('data-marxy-gone')));
const tabs = (page) => page.evaluate(() => window.__marxyHandle.frame().tabs.model.tabs.map((t) => t.path));
const exists = (page, path) => page.evaluate((p) => window.__marxyHandle.shell.exists(p), path);

test('a file in front moved to another folder and renamed at once is followed, and is not said to be gone', async () => {
  await inProject(['/r/A.md'], async (page) => {
    await move(page, [['/r/A.md', '/r/sub/new.md']]);
    await allAt(page, ['/r/sub/new.md']);
    await idle(page);
    assert.deepEqual(await tabs(page), ['/r/sub/new.md']);
    assert.deepEqual(await gone(page), [false]);
    assert.deepEqual((await texts(page, 0)).filter((t) => REMOVED.test(t)), []);
    // Followed on from there, by the watch it now has: another program's change is shown.
    await page.evaluate(() => window.__outside('/r/sub/new.md', '# Changed there\n'));
    await page.waitForFunction(() => /Changed there/.test(document.getElementById('doc').textContent));
  });
});

test('text typed and not saved goes along, in both panes of the file, and a save writes to the new place only', async () => {
  await inProject(['/r/A.md', '/r/A.md'], async (page) => {
    await toSource(page, 1);
    await typeAtLineEnd(page, 1, 1, 'Qz');
    // The project's watch gathers what it hears, so the folder's says the file is gone first.
    await move(page, [['/r/A.md', '/r/sub/A.md']], [{ kind: 'removed', path: '/r/A.md' }]);
    await page.waitForFunction(() => window.__marxyHandle.panes().panes.every((p) => p.host.hasAttribute('data-marxy-gone')));
    await move(page, [], [{ kind: 'renamed', path: '/r/A.md', to: '/r/sub/A.md' }]);
    await allAt(page, ['/r/sub/A.md', '/r/sub/A.md']);
    await idle(page);
    const state = await page.evaluate(() => {
      const [a, b] = window.__marxyHandle.panes().panes;
      return { same: a.view.store() === b.view.store(), unsaved: [a, b].map((p) => p.content.hasUnsavedChanges()) };
    });
    assert.deepEqual(state, { same: true, unsaved: [true, true] });
    assert.match(await editorText(page, 1), /Alpha.*Qz/);
    assert.deepEqual(await gone(page), [false, false]);
    for (const slot of [0, 1]) assert.deepEqual((await texts(page, slot)).filter((t) => REMOVED.test(t)), []);
    assert.deepEqual(await appWrites(page), [], 'nothing was written for the move');
    await focusPane(page, 1);
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().focused.content.save()), 'saved');
    assert.deepEqual((await appWrites(page)).map((w) => w.path), ['/r/sub/A.md']);
    assert.match((await appWrites(page))[0].text, /^# Alpha.*Qz/);
    assert.equal(await exists(page, '/r/A.md'), false, 'the old name is not made again');
  });
});

test('its folder moved, and moved back: the file is followed both ways, and what was undone can still be done again', async () => {
  await inProject(['/r/sub/here.md'], async (page) => {
    await page.evaluate(async () => {
      const store = window.__marxyHandle.panes().focused.content.store();
      await store.apply({ range: { file: '/r/sub/here.md', start: 2, end: 6 }, replacement: 'There', label: 'edit' });
    });
    await move(page, [['/r/sub/here.md', '/r/deep/er/here.md']]);
    await allAt(page, ['/r/deep/er/here.md']);
    await move(page, [['/r/deep/er/here.md', '/r/sub/here.md']]);
    await allAt(page, ['/r/sub/here.md']);
    await idle(page);
    assert.equal(await storeText(page, 0), '# There\n');
    await page.evaluate(() => window.__marxyHandle.panes().focused.content.store().undo());
    assert.equal(await storeText(page, 0), '# Here\n');
  });
});

test('a picture in front is followed to another folder', async () => {
  await inProject(['/r/p.png'], async (page) => {
    await move(page, [['/r/p.png', '/r/sub/q.png']]);
    await allAt(page, ['/r/sub/q.png']);
    await idle(page);
    assert.deepEqual(await tabs(page), ['/r/sub/q.png']);
    assert.deepEqual(await gone(page), [false]);
  });
});

test('a file moved aside and written afresh, or gone from the project, is not followed', async () => {
  await inProject(['/r/A.md', '/r/B.md'], async (page) => {
    await toSource(page, 0);
    await typeAtLineEnd(page, 0, 1, 'Qz');
    // An editor that keeps the old text in a folder of its own: the name is given back a moment after it went.
    await page.evaluate(async () => {
      const { shell } = window.__marxyHandle;
      const bytes = await shell.peekFile('/r/A.md');
      const stat = shell.stat.bind(shell);
      let asked = 0;
      // The first look at the old name finds nothing; the editor writes it before the next.
      shell.stat = async (path) => {
        const found = await stat(path);
        if (path === '/r/A.md' && found === null && asked++ === 0) await window.__outside('/r/A.md', '# Alpha again\n', [{ kind: 'created', path }]);
        return found;
      };
      shell.remove('/r/A.md');
      shell.plant('/r/old/A.md', bytes);
      shell.emit([{ kind: 'renamed', path: '/r/A.md', to: '/r/old/A.md' }]);
      await window.__marxyHandle.panes().renames.hear([]);
      if (asked === 0) throw new Error('the old name was not asked about');
    });
    await idle(page);
    assert.deepEqual(await paths(page), ['/r/A.md', '/r/B.md']);
    assert.match(await editorText(page, 0), /Alpha.*Qz/);
    await move(page, [['/r/B.md', '/elsewhere/B.md']]);
    await page.waitForFunction(() => window.__marxyHandle.panes().panes[1].host.hasAttribute('data-marxy-gone'));
    // Another file with the same text comes: alike is not the same file.
    await page.evaluate(async () => {
      const { shell } = window.__marxyHandle;
      shell.plant('/r/sub/B.md', await shell.peekFile('/elsewhere/B.md'));
      shell.emit([{ kind: 'created', path: '/r/sub/B.md' }]);
      await window.__marxyHandle.panes().renames.hear([]);
    });
    await idle(page);
    assert.deepEqual(await paths(page), ['/r/A.md', '/r/B.md']);
    assert.deepEqual(await gone(page), [false, true]);
    assert.equal((await texts(page, 1)).filter((t) => REMOVED.test(t)).length, 1);
  });
});

/** Holds the next write of a document until `window.__letWrite()`, as a slow disk would. */
const holdWrite = (page) =>
  page.evaluate(() => {
    const { shell } = window.__marxyHandle;
    const write = shell.writeFileAtomic.bind(shell);
    const go = new Promise((resolve) => (window.__letWrite = resolve));
    window.__writing = false;
    shell.writeFileAtomic = async (path, ...rest) => {
      if (path.startsWith('/r/')) {
        window.__writing = true;
        await go;
      }
      return write(path, ...rest);
    };
  });
const askedAbout = (page, path, times) =>
  page.waitForFunction(({ path, times }) => window.__marxyHandle.shell.calls.filter((c) => c.method === 'stat' && c.args[0] === path).length >= times, { path, times });
const statsOf = (page, path) => page.evaluate((p) => window.__marxyHandle.shell.calls.filter((c) => c.method === 'stat' && c.args[0] === p).length, path);
/** Every rename heard so far is followed or left. */
const heardOut = (page) => page.evaluate(() => window.__marxyHandle.panes().renames.hear([]));
const saveFront = (page) => page.evaluate(() => window.__marxyHandle.panes().focused.content.save());
const unsaved = (page) => page.evaluate(() => window.__marxyHandle.panes().focused.content.hasUnsavedChanges());

for (const [where, to] of [['to another folder', '/r/sub/A.md'], ['within its folder', '/r/A2.md']]) {
  test(`a file moved ${where} while it is being saved: the page stays on the name that holds the text, and says so`, async () => {
    await inProject(['/r/A.md'], async (page) => {
      await toSource(page, 0);
      await typeAtLineEnd(page, 0, 1, 'Qz');
      await holdWrite(page);
      const before = await statsOf(page, '/r/A.md');
      const saving = page.evaluate(() => window.__marxyHandle.panes().focused.content.save().then((r) => (window.__saved = r)));
      await page.waitForFunction(() => window.__writing);
      await move(page, [['/r/A.md', to]]);
      // Until the rename is about to be followed; the write is finished after it, and makes the old name again.
      if (to.includes('sub')) await askedAbout(page, '/r/A.md', before + 3);
      await idle(page);
      await page.evaluate(() => window.__letWrite());
      await saving;
      await heardOut(page);
      await idle(page);
      const [at] = await paths(page);
      assert.match(await page.evaluate((p) => window.__disk(p), at), /^# Alpha.*Qz/, `the page is on ${at}, and that is the file with the text`);
      assert.equal(await unsaved(page), false);
      assert.deepEqual([at, await tabs(page)], ['/r/A.md', ['/r/A.md']]);
      assert.deepEqual(await gone(page), [false]);
      assert.equal((await texts(page, 0)).filter((t) => t.startsWith('A.md was moved to ') && t.includes('the text you saved')).length, 1, String(await texts(page, 0)));
    });
  });
}

/** `A.md` moved to `sub/x.md` and, `when` something is asked of the shell, on to `sub/y.md`; `said` whether a watch hears the second. */
const moveTwice = (page, when, said = true) =>
  page.evaluate(async ({ when, said }) => {
    const { shell } = window.__marxyHandle;
    const go = async (from, to, say) => {
      const bytes = await shell.peekFile(from);
      shell.remove(from);
      shell.plant(to, bytes);
      if (say) shell.emit([{ kind: 'renamed', path: from, to }]);
    };
    let moved = false;
    const on = async () => {
      if (moved) return;
      moved = true;
      await go('/r/sub/x.md', '/r/sub/y.md', said);
    };
    if (when === 'the old name is asked about') {
      const stat = shell.stat.bind(shell);
      shell.stat = async (path) => {
        const found = await stat(path);
        if (path === '/r/A.md') await on();
        return found;
      };
    } else {
      const watch = shell.watch.bind(shell);
      shell.watch = async (dir, ...rest) => {
        if (dir === '/r/sub') await on();
        return watch(dir, ...rest);
      };
    }
    await go('/r/A.md', '/r/sub/x.md', true);
  }, { when, said });

for (const when of ['the old name is asked about', 'the new folder is not watched yet']) {
  for (const typed of [true, false]) {
    test(`renamed again while ${when}, a file ${typed ? 'with unsaved text' : 'only read'} is followed to its last name`, async () => {
      await inProject(['/r/A.md'], async (page) => {
        if (typed) {
          await toSource(page, 0);
          await typeAtLineEnd(page, 0, 1, 'Qz');
        }
        await moveTwice(page, when);
        await allAt(page, ['/r/sub/y.md']);
        await heardOut(page);
        await idle(page);
        assert.deepEqual([await gone(page), await tabs(page)], [[false], ['/r/sub/y.md']]);
        assert.deepEqual(await texts(page, 0), []);
        assert.match(await storeText(page, 0), typed ? /Alpha.*Qz/ : /Alpha/);
        assert.equal(await unsaved(page), typed);
        assert.equal(await saveFront(page), typed ? 'saved' : 'unchanged');
        assert.deepEqual([await exists(page, '/r/A.md'), await exists(page, '/r/sub/x.md')], [false, false], 'no name is made again');
      });
    });
  }
  test(`moved on while ${when}, to where no watch hears: the page keeps its text and says the file is gone`, async () => {
    await inProject(['/r/A.md'], async (page) => {
      await toSource(page, 0);
      await typeAtLineEnd(page, 0, 1, 'Qz');
      await moveTwice(page, when, false);
      await page.waitForFunction(() => window.__marxyHandle.panes().panes[0].host.hasAttribute('data-marxy-gone'));
      await heardOut(page);
      await idle(page);
      assert.deepEqual(await gone(page), [true]);
      assert.equal((await texts(page, 0)).filter((t) => REMOVED.test(t)).length, 1);
      assert.match(await editorText(page, 0), /Alpha.*Qz/);
      assert.equal(await unsaved(page), true);
      assert.deepEqual(await appWrites(page), []);
    });
  });
}

/** Holds the first whole read of `path` until `window.__letRead()`. */
const holdRead = (page, path) =>
  page.evaluate((path) => {
    const { shell } = window.__marxyHandle;
    const read = shell.readFile.bind(shell);
    const go = new Promise((resolve) => (window.__letRead = resolve));
    window.__reading = false;
    shell.readFile = async (p) => {
      if (p === path && !window.__reading) {
        window.__reading = true;
        await go;
      }
      return read(p);
    };
  }, path);

for (const [where, to] of [['to another folder', '/r/sub/A.md'], ['within its folder', '/r/A2.md']]) {
  for (const panes of [1, 2]) {
    test(`text typed ${panes === 2 ? 'in the second of two panes ' : ''}while a file moved ${where} is read there goes along`, async () => {
      await inProject(Array(panes).fill('/r/A.md'), async (page) => {
        const slot = panes - 1;
        await toSource(page, slot);
        await focusPane(page, slot);
        await holdRead(page, to);
        await move(page, [['/r/A.md', to]]);
        await page.waitForFunction(() => window.__reading);
        await typeAtLineEnd(page, slot, 1, 'Qz');
        await page.evaluate(() => window.__letRead());
        await allAt(page, Array(panes).fill(to));
        await heardOut(page);
        await idle(page);
        assert.match(await editorText(page, slot), /Alpha.*Qz/);
        assert.equal(await unsaved(page), true);
        assert.deepEqual([await gone(page), await texts(page, slot)], [Array(panes).fill(false), []]);
        assert.equal(await saveFront(page), 'saved');
        assert.match(await page.evaluate((p) => window.__disk(p), to), /^# Alpha.*Qz/);
        assert.equal(await exists(page, '/r/A.md'), false, 'the old name is not made again');
        await idle(page);
        for (let i = 0; i < panes; i++) assert.match(await storeText(page, i), /Alpha.*Qz/, `pane ${i + 1} has the saved text`);
      });
    });
  }
}

test('a file saved long ago, moved away and back before it was looked for, is not said to have moved during a save', async () => {
  await inProject(['/r/A.md'], async (page) => {
    await toSource(page, 0);
    await typeAtLineEnd(page, 0, 1, 'Qz');
    assert.equal(await saveFront(page), 'saved');
    await idle(page);
    await move(page, [['/r/A.md', '/r/sub/A.md'], ['/r/sub/A.md', '/r/A.md']]);
    await heardOut(page);
    await idle(page);
    assert.deepEqual([await paths(page), await gone(page), await texts(page, 0)], [['/r/A.md'], [false], []]);
    assert.match(await editorText(page, 0), /Alpha.*Qz/);
  });
});
