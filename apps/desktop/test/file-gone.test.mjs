// What a page says when its file goes from disk: nothing that is taken back a moment later, and, for a file that was copied
// elsewhere in the project and removed (a move to another disk), the new file with the same bytes, to open in its place.
// WebKit over the memory shell, with a project watched as a tree; each watch hears here what the desktop's sends.
import { after } from 'node:test';
import { closeHarness, bootTwoPanes } from './support/two-pane.mjs';
import { appWrites, assert, editorText, files, focusPane, notices, paths, storeText, test, texts, toSource, typeAtLineEnd } from './support/split-same.mjs';
import { idle, inFreshPage } from './support/kit.mjs';

after(() => closeHarness());

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const PLAIN = 'The file was removed from disk · your open copy is unchanged · Save as to keep it.';
const offerOf = (name) => `The file was removed from disk · ${name} is new and holds the same bytes · Open it here, with whatever you have typed, or Save as to keep this copy.`;

/** The app over a project at `/r` that is watched as a tree and indexed; `open` in its panes. Every notice said, and each mark of a file gone, is kept in `__said`. */
const inProject = (open, fn) =>
  inFreshPage({ viewport: { width: 1470, height: 900 } }, async (page) => {
    await bootTwoPanes(page, { files: { ...files, '/r/p.png': PNG, '/r/.git/HEAD': 'ref: refs/heads/main\n', '/r/old/B-copy.md': files['/r/B.md'] }, open, guard: true, full: true });
    await page.waitForFunction(() => window.__marxyHandle.shell.calls.some((c) => c.method === 'watch' && c.args[0] === '/r' && c.args[1]?.recursive));
    await page.waitForFunction(() => window.__marxyHandle.index.entries().some((e) => e.path === '/r/old/B-copy.md'));
    await page.evaluate(() => {
      window.__said = [];
      new MutationObserver((records) => {
        for (const r of records) {
          if (r.type === 'attributes' && r.target.hasAttribute('data-marxy-gone')) window.__said.push('gone');
          for (const node of r.addedNodes) if (node instanceof HTMLElement) for (const n of [node, ...node.querySelectorAll('.marxy-notice-text')]) if (n.matches('.marxy-notice-text')) window.__said.push(n.textContent);
        }
      }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-marxy-gone'] });
    });
    await fn(page);
  });

/** Copies `from` to each of `to` as another program does, then removes it; every watch hears both. */
const copyAndRemove = (page, from, to) =>
  page.evaluate(async ({ from, to }) => {
    const { shell } = window.__marxyHandle;
    const bytes = await shell.peekFile(from);
    for (const path of to) shell.plant(path, bytes);
    shell.emit(to.map((path) => ({ kind: 'created', path })));
    shell.remove(from);
    shell.emit([{ kind: 'removed', path: from }]);
  }, { from, to });
/** Another program writes `text` to a new file, and the project's watch hears it. */
const makes = (page, path, text) => page.evaluate(({ path, text }) => {
  window.__marxyHandle.shell.plant(path, new TextEncoder().encode(text));
  window.__marxyHandle.shell.emit([{ kind: 'created', path }]);
}, { path, text });
const said = (page, slot, text) => page.waitForFunction(({ id, text }) => [...document.querySelectorAll(`#${id} .marxy-notice-text`)].some((n) => n.textContent === text), { id: slot === 0 ? 'marxy-notices' : 'marxy-notices-2', text }, { timeout: 8000 });
const press = (page, slot = 0) => page.evaluate((id) => [...document.querySelectorAll(`#${id} .marxy-notice-action`)].find((b) => b.textContent === 'Open it here').click(), slot === 0 ? 'marxy-notices' : 'marxy-notices-2');
const allAt = (page, want) => page.waitForFunction((want) => window.__marxyHandle.panes().panes.map((p) => p.path()).join() === want.join(), want, { timeout: 8000 });
const gone = (page) => page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => p.host.hasAttribute('data-marxy-gone')));
const tabs = (page) => page.evaluate(() => window.__marxyHandle.frame().tabs.model.tabs.map((t) => t.path));
const exists = (page, path) => page.evaluate((p) => window.__marxyHandle.shell.exists(p), path);

for (const [what, from, to] of [['a page', '/r/A.md', '/r/sub/A.md'], ['a picture', '/r/p.png', '/r/sub/p.png']]) {
  test(`${what} whose file moved is never said to be gone on the way, though its folder's watch says so first`, async () => {
    await inProject([from], async (page) => {
      await page.evaluate(async ({ from, to }) => {
        const { shell } = window.__marxyHandle;
        const bytes = await shell.peekFile(from);
        shell.remove(from);
        shell.plant(to, bytes);
        shell.emit([{ kind: 'removed', path: from }]);
        // The page has done with that, and the window has drawn, before the project's watch says where the file went.
        await window.__marxyHandle.panes().focused.view.serially(async () => {});
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        shell.emit([{ kind: 'renamed', path: from, to }]);
      }, { from, to });
      await allAt(page, [to]);
      await idle(page);
      assert.deepEqual(await page.evaluate(() => window.__said), []);
      assert.deepEqual([await gone(page), await tabs(page)], [[false], [to]]);
    });
  });
}

test('a file taken away and given back at once is read, and never said to be gone', async () => {
  await inProject(['/r/A.md'], async (page) => {
    await page.evaluate(async () => {
      const { shell } = window.__marxyHandle;
      shell.remove('/r/A.md');
      shell.emit([{ kind: 'removed', path: '/r/A.md' }]);
      await window.__marxyHandle.panes().focused.view.serially(async () => {});
      // Written again, and nothing says so.
      shell.plant('/r/A.md', new TextEncoder().encode('# Afresh\n'));
    });
    await page.waitForFunction(() => /Afresh/.test(document.getElementById('doc').textContent), null, { timeout: 8000 });
    assert.deepEqual(await page.evaluate(() => window.__said), []);
  });
});

test('copied elsewhere in the project and removed: the new file is offered by its path, and opens in the page\'s place', async () => {
  await inProject(['/r/A.md'], async (page) => {
    await copyAndRemove(page, '/r/A.md', ['/r/disk2/A.md']);
    await said(page, 0, offerOf('disk2/A.md'));
    assert.deepEqual((await notices(page, 0)).map((n) => n.buttons), [['Open it here', 'Dismiss']]);
    assert.deepEqual([await gone(page), await paths(page)], [[true], ['/r/A.md']], 'nothing is followed unasked');
    assert.deepEqual((await page.evaluate(() => window.__said)).filter((t) => t !== 'gone'), [offerOf('disk2/A.md')], 'said once');
    await press(page);
    await allAt(page, ['/r/disk2/A.md']);
    await idle(page);
    assert.deepEqual([await gone(page), await tabs(page), await texts(page, 0)], [[false], ['/r/disk2/A.md'], []]);
    // It has the watch of where it is now.
    await page.evaluate(() => window.__outside('/r/disk2/A.md', '# Changed there\n'));
    await page.waitForFunction(() => /Changed there/.test(document.getElementById('doc').textContent));
  });
});

test('text typed and not saved goes along to the file offered, in both panes, and is saved there only', async () => {
  await inProject(['/r/A.md', '/r/A.md'], async (page) => {
    await toSource(page, 1);
    await typeAtLineEnd(page, 1, 1, 'Qz');
    await copyAndRemove(page, '/r/A.md', ['/r/disk2/A.md']);
    for (const slot of [0, 1]) await said(page, slot, offerOf('disk2/A.md'));
    await press(page, 1);
    await allAt(page, ['/r/disk2/A.md', '/r/disk2/A.md']);
    await idle(page);
    assert.match(await editorText(page, 1), /Alpha.*Qz/);
    assert.deepEqual(await page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => p.content.hasUnsavedChanges())), [true, true]);
    assert.deepEqual([await gone(page), await texts(page, 0), await texts(page, 1)], [[false, false], [], []]);
    assert.deepEqual(await appWrites(page), [], 'nothing was written for it');
    await focusPane(page, 1);
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().focused.content.save()), 'saved');
    assert.deepEqual((await appWrites(page)).map((w) => w.path), ['/r/disk2/A.md']);
    assert.match(await page.evaluate(() => window.__disk('/r/disk2/A.md')), /^# Alpha.*Qz/);
    assert.equal(await exists(page, '/r/A.md'), false, 'the old name is not made again');
    assert.match(await storeText(page, 0), /Alpha.*Qz/);
  });
});

test('a change that waits for the reader\'s choice is what the file last held: an older copy is not offered, and one of the change is, the choice still to be made', async () => {
  const THEIRS = '# Theirs\n\nWords of another program.\n';
  await inProject(['/r/A.md'], async (page) => {
    const last = async () => page.evaluate(() => window.__said.filter((t) => t !== 'gone').at(-1));
    await toSource(page, 0);
    await typeAtLineEnd(page, 0, 1, 'Qz');
    await makes(page, '/r/sub/A-before.md', files['/r/A.md']);
    await page.evaluate((text) => window.__outside('/r/A.md', text), THEIRS);
    await page.waitForFunction(() => window.__marxyHandle.panes().focused.view.store()?.conflict() != null, null, { timeout: 8000 });
    await page.evaluate(() => {
      window.__marxyHandle.shell.remove('/r/A.md');
      window.__marxyHandle.shell.emit([{ kind: 'removed', path: '/r/A.md' }]);
    });
    await said(page, 0, PLAIN);
    await idle(page);
    assert.equal(await last(), PLAIN, 'the older copy is not of the same bytes');
    await makes(page, '/r/disk2/A.md', THEIRS);
    await said(page, 0, offerOf('disk2/A.md'));
    await press(page);
    await allAt(page, ['/r/disk2/A.md']);
    await idle(page);
    assert.match(await editorText(page, 0), /Alpha.*Qz/);
    assert.equal(await page.evaluate(() => new TextDecoder().decode(window.__marxyHandle.panes().focused.view.store().conflict() ?? new Uint8Array())), THEIRS, 'the choice still waits');
    assert.deepEqual(await appWrites(page), []);
  });
});

test('nothing is offered for a file alike that was there before, one of the same size, or two that are new', async () => {
  await inProject(['/r/A.md', '/r/B.md'], async (page) => {
    await makes(page, '/r/sub/other.md', files['/r/B.md'].replace('Bravo', 'Oscar'));
    // Its old copy, `old/B-copy.md`, has the same bytes.
    await page.evaluate(() => {
      window.__marxyHandle.shell.remove('/r/B.md');
      window.__marxyHandle.shell.emit([{ kind: 'removed', path: '/r/B.md' }]);
    });
    await said(page, 1, PLAIN);
    await copyAndRemove(page, '/r/A.md', ['/r/one/A.md', '/r/two/A.md']);
    await said(page, 0, PLAIN);
    await idle(page);
    assert.deepEqual([await texts(page, 0), await texts(page, 1)], [[PLAIN], [PLAIN]]);
    assert.deepEqual((await notices(page, 0)).map((n) => n.buttons), [['Dismiss']]);
  });
});

test('the offer comes with a file made after the notice, goes when a second one is made, and a file written since is not opened', async () => {
  await inProject(['/r/A.md'], async (page) => {
    await page.evaluate(() => {
      window.__marxyHandle.shell.remove('/r/A.md');
      window.__marxyHandle.shell.emit([{ kind: 'removed', path: '/r/A.md' }]);
    });
    await said(page, 0, PLAIN);
    await makes(page, '/r/sub/new.md', files['/r/A.md']);
    await said(page, 0, offerOf('sub/new.md'));
    await makes(page, '/r/sub/two.md', files['/r/A.md']);
    await said(page, 0, PLAIN);
    await page.evaluate(() => {
      window.__marxyHandle.shell.remove('/r/sub/two.md');
      window.__marxyHandle.shell.emit([{ kind: 'removed', path: '/r/sub/two.md' }]);
    });
    await said(page, 0, offerOf('sub/new.md'));
    assert.equal((await texts(page, 0)).length, 1, 'one notice at a time');
    // Written over, and no watch has said so yet: the button finds out.
    await page.evaluate(() => window.__marxyHandle.shell.plant('/r/sub/new.md', new TextEncoder().encode('# Something else\n')));
    await press(page);
    await said(page, 0, PLAIN);
    assert.deepEqual([await paths(page), await gone(page)], [['/r/A.md'], [true]]);
    assert.match(await storeText(page, 0), /^# Alpha/);
  });
});
