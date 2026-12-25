// Another program moves an open file onto the path of another open one (`rm B` then `mv A B`, or `mv` over it): there is one
// document at the path, the one that was moved there, and one tab for it. What the reader had typed in either is kept: the
// one that was there before stays on screen as a new document with no file, and says so. The watches hear here what the
// desktop's send; a removal and the rename after it come apart, as they do there.
import { after } from 'node:test';
import { closeHarness, bootTwoPanes } from './support/two-pane.mjs';
import { appWrites, assert, disk, editorText, files, focusPane, liveWatches, paths, storeText, test, texts, toSource, typeAtLineEnd } from './support/split-same.mjs';
import { idle, inFreshPage } from './support/kit.mjs';

after(() => closeHarness());

const A = '/r/A.md';
const B = '/r/B.md';
const KEPT = /^B\.md is another document you have open now · your version, with what you typed, is kept/;

/** The app over a project at `/r` that is watched as a tree; `open` in its panes. */
const inProject = (open, fn) =>
  inFreshPage({ viewport: { width: 1470, height: 900 } }, async (page) => {
    await bootTwoPanes(page, { files: { ...files, '/r/.git/HEAD': 'ref: refs/heads/main\n', '/r/sub/B.md': files[B] }, open, guard: true, full: true });
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'watch' && c.args[0] === '/r' && c.args[1]?.recursive));
    await fn(page);
  });

/** `rm path`, said to every watch. */
const rm = (page, path) =>
  page.evaluate((path) => {
    const { shell } = window.__marxyHandle;
    shell.remove(path);
    shell.emit([{ kind: 'removed', path }]);
  }, path);
/** `mv from to`, and then `events` (the rename, unless named). */
const mv = (page, from, to, events = [{ kind: 'renamed', path: from, to }]) =>
  page.evaluate(async ({ from, to, events }) => {
    const { shell } = window.__marxyHandle;
    const bytes = await shell.peekFile(from);
    shell.remove(from);
    shell.plant(to, bytes);
    if (events) shell.emit(events);
  }, { from, to, events });

const allAt = (page, want) =>
  page.waitForFunction((want) => window.__marxyHandle.panes().panes.map((p) => p.path()).join() === want.join(), want, { timeout: 8000 });
const oneStore = (page) => page.waitForFunction(() => new Set(window.__marxyHandle.panes().panes.map((p) => p.content.store())).size === 1, null, { timeout: 8000 });
const goneNow = (page, slot) => page.waitForFunction((slot) => window.__marxyHandle.panes().panes[slot].host.hasAttribute('data-marxy-gone'), slot);
const gone = (page) => page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => p.host.hasAttribute('data-marxy-gone')));
const tabs = (page) => page.evaluate(() => window.__marxyHandle.frame().tabs.model.tabs.map((t) => t.path));
const tabNames = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-tab-name')].map((n) => n.textContent));
const unsaved = (page) => page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => p.content.hasUnsavedChanges()));
/** Every rename heard so far is followed or left, and the window has stopped changing. */
const settled = async (page) => {
  await page.evaluate(() => window.__marxyHandle.panes().renames.hear([]));
  await idle(page);
};
const save = (page, slot, to) =>
  page.evaluate(([slot, to]) => {
    if (to) window.__marxyHandle.shell.queueSaveDialog(to);
    return window.__marxyHandle.panes().panes[slot].content.save();
  }, [slot, to]);
const type = async (page, slot, words) => {
  await toSource(page, slot);
  await typeAtLineEnd(page, slot, 1, words);
};

for (const at of [B, '/r/sub/B.md']) {
  for (const typed of [true, false]) {
    test(`${at === B ? 'in one folder' : 'across folders'}, B only read and A ${typed ? 'typed in' : 'only read'}: both panes show the one document at B`, async () => {
      await inProject([A, at], async (page) => {
        if (typed) await type(page, 0, 'Qz');
        const watches = await liveWatches(page);
        await rm(page, at);
        await goneNow(page, 1);
        await mv(page, A, at);
        await allAt(page, [at, at]);
        await oneStore(page);
        await settled(page);
        assert.deepEqual([await tabs(page), await gone(page), await unsaved(page)], [[at], [false, false], [typed, typed]]);
        for (const slot of [0, 1]) {
          assert.match(await storeText(page, slot), typed ? /^# AlphaQz\n/ : /^# Alpha\n/);
          assert.deepEqual(await texts(page, slot), []);
        }
        assert.equal(await liveWatches(page), watches - 1, 'one watch for the path');
        assert.deepEqual(await appWrites(page), []);
        assert.equal(await save(page, 1), typed ? 'saved' : 'unchanged');
        assert.match(await disk(page, at), typed ? /^# AlphaQz\n/ : /^# Alpha\n/);
      });
    });

    test(`${at === B ? 'in one folder' : 'across folders'}, B typed in and A ${typed ? 'typed in too' : 'only read'}: A's file is at B, and the text typed in B is a new document`, async () => {
      await inProject([A, at], async (page) => {
        await type(page, 1, 'Bz');
        if (typed) await type(page, 0, 'Az');
        await rm(page, at);
        await goneNow(page, 1);
        await mv(page, A, at);
        await allAt(page, [at, 'untitled']);
        await settled(page);
        assert.deepEqual([await tabs(page), await tabNames(page)], [[at, 'untitled'], ['B.md', 'Your version of B.md']]);
        assert.deepEqual([await gone(page), await unsaved(page)], [[false, false], [typed, true]]);
        assert.match(await storeText(page, 0), typed ? /^# AlphaAz\n/ : /^# Alpha\n/);
        assert.match(await editorText(page, 1), /^# BravoBz\n/);
        const said = await texts(page, 1);
        assert.equal(said.length, 1, String(said));
        assert.match(said[0], KEPT);
        assert.deepEqual([await texts(page, 0), await appWrites(page)], [[], []], 'nothing was written');
        // Each is saved to a file of its own.
        assert.equal(await save(page, 0), typed ? 'saved' : 'unchanged');
        assert.equal(await save(page, 1, '/r/B2.md'), 'saved');
        assert.match(await disk(page, at), typed ? /^# AlphaAz\n/ : /^# Alpha\n/);
        assert.match(await disk(page, '/r/B2.md'), /^# BravoBz\n/);
        await settled(page);
        assert.deepEqual([await paths(page), await tabs(page)], [[at, '/r/B2.md'], [at, '/r/B2.md']]);
        // A file again, and watched as one: another program's change is shown.
        await page.evaluate(() => window.__outside('/r/B2.md', '# Changed there\n'));
        await page.waitForFunction(() => /^# Changed there/.test(new TextDecoder().decode(window.__marxyHandle.panes().panes[1].view.store().snapshot().buffer.bytes)));
      });
    });
  }
}

test('the removal and the rename heard together, typed in both: one document at B, the other kept', async () => {
  await inProject([A, B], async (page) => {
    await type(page, 1, 'Bz');
    await type(page, 0, 'Az');
    await page.evaluate((path) => window.__marxyHandle.shell.remove(path), B);
    await mv(page, A, B, [{ kind: 'removed', path: B }, { kind: 'renamed', path: A, to: B }]);
    await allAt(page, [B, 'untitled']);
    await settled(page);
    assert.match(await storeText(page, 0), /^# AlphaAz\n/);
    assert.match(await editorText(page, 1), /^# BravoBz\n/);
    assert.deepEqual([await gone(page), await tabs(page)], [[false, false], [B, 'untitled']]);
  });
});

test('moved over B with no removal before it, which the shell says as A gone and B another file: one document at B, both texts kept', async () => {
  await inProject([A, B], async (page) => {
    await type(page, 1, 'Bz');
    await type(page, 0, 'Az');
    await mv(page, A, B, [{ kind: 'removed', path: A }, { kind: 'renamed', path: B }]);
    await goneNow(page, 0);
    await page.waitForFunction(() => window.__marxyHandle.panes().panes[1].view.store().conflict() !== null);
    await settled(page);
    assert.deepEqual([await paths(page), await tabs(page)], [[A, B], [A, B]]);
    assert.match(await editorText(page, 0), /^# AlphaAz\n/);
    assert.match(await editorText(page, 1), /^# BravoBz\n/);
    assert.match((await texts(page, 1)).join(), /The file changed on disk · your edits were kept/);
    await focusPane(page, 1);
    assert.notEqual(await save(page, 1), 'saved', "A's text is not written over unasked");
    assert.match(await disk(page, B), /^# Alpha\n/);
  });
});

test('A to B while B went to C: each document goes with its file, with what was typed in it', async () => {
  await inProject([A, B], async (page) => {
    await type(page, 1, 'Bz');
    await type(page, 0, 'Az');
    await mv(page, B, '/r/C2.md');
    await mv(page, A, B);
    await page.waitForFunction(() => window.__marxyHandle.panes().panes[0].path() === '/r/B.md');
    await settled(page);
    const [first, second] = await paths(page);
    assert.equal(first, B);
    assert.match(await storeText(page, 0), /^# AlphaAz\n/);
    // Seen in time it is at C; when B had A's file by the time it was looked for, it is a new document. Never at B.
    assert.ok(second === '/r/C2.md' || second === 'untitled', second);
    assert.match(await editorText(page, 1), /^# BravoBz\n/);
    assert.deepEqual([await tabs(page), await appWrites(page)], [[B, second], []]);
  });
});

test('B followed to C before A is moved onto its name: B is at C', async () => {
  await inProject([A, B], async (page) => {
    await type(page, 1, 'Bz');
    await type(page, 0, 'Az');
    await mv(page, B, '/r/C2.md');
    await allAt(page, [A, '/r/C2.md']);
    await mv(page, A, B);
    await allAt(page, [B, '/r/C2.md']);
    await settled(page);
    assert.match(await editorText(page, 1), /^# BravoBz\n/);
    assert.deepEqual(await tabs(page), [B, '/r/C2.md']);
  });
});

test('B only a tab behind A: one tab is left, and it is the document that was moved', async () => {
  await inProject([B], async (page) => {
    await page.evaluate((path) => window.__marxyHandle.panes().openIn('focused', path), A);
    await type(page, 0, 'Az');
    await rm(page, B);
    await mv(page, A, B);
    await allAt(page, [B]);
    await settled(page);
    assert.deepEqual([await tabs(page), await unsaved(page)], [[B], [true]]);
    assert.match(await editorText(page, 0), /^# AlphaAz\n/);
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().stores.warm().length), 0);
  });
});

test('A only a tab behind B, which was typed in: B keeps its text and asks which to keep', async () => {
  await inProject([A], async (page) => {
    await page.evaluate((path) => window.__marxyHandle.panes().openIn('focused', path), B);
    await type(page, 0, 'Bz');
    await rm(page, B);
    await goneNow(page, 0);
    await mv(page, A, B);
    await page.waitForFunction(() => window.__marxyHandle.panes().panes[0].view.store().conflict() !== null);
    await settled(page);
    assert.deepEqual([await paths(page), await tabs(page), await gone(page)], [[B], [B], [false]]);
    assert.match(await editorText(page, 0), /^# BravoBz\n/);
    assert.match((await texts(page, 0)).join(), /The file changed on disk · your edits were kept/);
  });
});

test('B changed by a replace and in no pane: its text is kept, with a way to it', async () => {
  await inProject([A], async (page) => {
    await page.evaluate(async (path) => {
      const { storeToStage } = await import('/src/left/held.ts');
      const store = await storeToStage(window.__marxyHandle, path);
      await store.apply({ range: { file: path, start: 2, end: 7 }, replacement: 'Staged', label: 'Replace' });
    }, B);
    await type(page, 0, 'Az');
    await rm(page, B);
    await mv(page, A, B);
    await allAt(page, [B]);
    await page.waitForFunction(() => [...document.querySelectorAll('.marxy-notice button')].some((b) => b.textContent === 'Show it'));
    await settled(page);
    assert.match(await editorText(page, 0), /^# AlphaAz\n/);
    assert.match((await texts(page, 0)).join(), KEPT);
    assert.equal(await save(page, 0), 'saved');
    await page.evaluate(() => [...document.querySelectorAll('.marxy-notice button')].find((b) => b.textContent === 'Show it').click());
    await allAt(page, ['untitled']);
    await settled(page);
    assert.match(await storeText(page, 0), /^# Staged\n/);
    assert.deepEqual(await unsaved(page), [true]);
    assert.deepEqual(await tabNames(page), ['B.md', 'Your version of B.md']);
    assert.match(await disk(page, B), /^# AlphaAz\n/);
  });
});

test('what was undone in the text kept can be done again, and closing its pane asks about it', async () => {
  await inProject([A, B], async (page) => {
    await type(page, 1, 'Bz');
    await rm(page, B);
    await mv(page, A, B);
    await allAt(page, [B, 'untitled']);
    await settled(page);
    await page.evaluate(() => window.__marxyHandle.panes().panes[1].content.store().undo());
    assert.match(await storeText(page, 1), /^# Bravo\n/);
    await page.evaluate(() => window.__marxyHandle.panes().panes[1].content.store().redo());
    assert.match(await storeText(page, 1), /^# BravoBz\n/);
    await page.evaluate(() => {
      const panes = window.__marxyHandle.panes();
      void panes.close(panes.panes[1]);
    });
    await page.waitForFunction(() => /has changes that are not saved/.test(document.getElementById('marxy-notices-2').textContent));
    assert.equal((await paths(page)).length, 2);
  });
});

test('Save As onto B, typed in while it is written: both texts are kept', async () => {
  await inProject([A, B], async (page) => {
    await type(page, 0, 'Az');
    await toSource(page, 1);
    await page.evaluate(() => {
      const { shell } = window.__marxyHandle;
      const write = shell.writeFileAtomic.bind(shell);
      const go = new Promise((resolve) => (window.__letWrite = resolve));
      shell.writeFileAtomic = async (path, ...rest) => {
        if (path === '/r/B.md') {
          window.__writing = true;
          await go;
        }
        return write(path, ...rest);
      };
      shell.queueSaveDialog('/r/B.md');
      window.__saving = window.__marxyHandle.panes().panes[0].content.save({ as: true });
    });
    await page.waitForFunction(() => window.__writing === true);
    await typeAtLineEnd(page, 1, 1, 'Bz');
    await page.evaluate(() => window.__letWrite());
    await allAt(page, [B, 'untitled']);
    assert.equal(await page.evaluate(() => window.__saving), 'saved');
    await settled(page);
    assert.match(await disk(page, B), /^# AlphaAz\n/);
    assert.match(await editorText(page, 1), /^# BravoBz\n/);
    assert.match((await texts(page, 1)).join(), KEPT);
  });
});
