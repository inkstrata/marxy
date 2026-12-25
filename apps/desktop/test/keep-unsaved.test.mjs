// What was typed and not saved outlives the app. Each case types in one start, takes the disk as it is at that moment (no
// close event, as a crash leaves it), and starts again on that disk. The reader's file is read back at every step: only a
// save may change it.
import { strict as assert } from 'node:assert';
import { after, test as nodeTest } from 'node:test';
import { closeKit, frames, skip, textsOf, until, WAIT_MS, withApp } from './support/kit.mjs';
import { decodeDraft, digestOf, encodeDraft, keptPlaces, sha256 } from '../src/drafts/record.ts';

const test = (name, fn) => nodeTest(name, { skip }, fn);
after(closeKit);

const PLAN = '/w/plan.md';
const TEXT = '# Plan\n\nFirst line.\n\nSecond line.\n';

/** Every file of the folder Marxy keeps its own in, and the reader's, as they are now. */
const diskOf = async (page, paths = [PLAN]) => {
  const files = await page.evaluate(async (paths) => {
    const { shell } = window.__marxyHandle;
    const out = {};
    const own = (await shell.readDir('/data')).filter((e) => !e.isDir).map((e) => e.path);
    for (const path of [...own, ...paths]) {
      const bytes = await shell.peekFile(path).catch(() => null);
      if (bytes) out[path] = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
    }
    return out;
  }, paths);
  return Object.fromEntries(Object.entries(files).map(([path, bytes]) => [path, Buffer.from(bytes, 'base64')]));
};
const draftsIn = (disk) => Object.entries(disk).filter(([path, bytes]) => /\/draft-\d\d$/.test(path) && bytes.length > 0).map(([path]) => path);
/**
 * Asks the page again, a frame later, until `fn(arg)` resolves true. `until` cannot: it awaits an async predicate once and takes
 * its false for an answer.
 */
const eventually = async (page, what, fn, arg) => {
  const by = performance.now() + WAIT_MS;
  while (!(await page.evaluate(fn, arg))) {
    if (performance.now() > by) assert.fail(`never: ${what}`);
    await frames(page, 2);
  }
};
/** Waits until as many drafts hold something as `n`, and (`holding`) one of them holds this text. */
const kept = (page, n, holding = '') =>
  eventually(
    page,
    `${n} drafts${holding && `, one with "${holding}"`}`,
    async ({ n, holding }) => {
      const { shell } = window.__marxyHandle;
      const texts = [];
      for (const e of await shell.readDir('/data')) if (/\/draft-\d\d$/.test(e.path) && e.size > 0) texts.push(new TextDecoder().decode(await shell.peekFile(e.path)));
      return texts.length === n && (holding === '' || texts.some((t) => t.includes(holding)));
    },
    { n, holding },
  );

const typeInSource = async (page, app, text) => {
  await page.keyboard.press(`${app.mod}+KeyE`);
  await app.present('#marxy-source .cm-editor');
  await page.click('#marxy-source .cm-line >> nth=0');
  await page.keyboard.press('End');
  await page.keyboard.type(text);
};
const QUESTION = '.marxy-notice-text';
const asked = (page, words) => until(page, ({ s, words }) => [...document.querySelectorAll(s)].some((e) => e.textContent.includes(words)), { s: QUESTION, words });
const press = (page, label) => page.locator('.marxy-notice-action', { hasText: label }).first().click();
const buffer = (page) => page.evaluate(() => new TextDecoder().decode(window.__marxyHandle.openDocument().buffer.bytes));

/** Types over `files` in one start, and gives the disk a crash would leave. */
async function crash({ files = { [PLAN]: TEXT }, open = [PLAN], paths = Object.keys(files), config } = {}, typing) {
  let disk;
  await withApp({ files, open, config }, async (page, app) => {
    await typing(page, app);
    disk = await diskOf(page, paths);
  });
  return disk;
}

test('typed in Source, killed, put back: the text is there, unsaved, one undo takes it out, and a save ends it', async () => {
  const disk = await crash({}, async (page, app) => {
    await typeInSource(page, app, ' of mine');
    await kept(page, 1, ' of mine');
  });
  assert.equal(disk[PLAN].toString(), TEXT, 'nothing of it is in the file');
  await withApp({ files: disk, open: [PLAN] }, async (page, app) => {
    await asked(page, 'Marxy closed before your changes to plan.md were saved · 1 place, last typed today');
    await press(page, 'Put them back');
    await asked(page, 'Your changes are back in plan.md');
    assert.equal(await buffer(page), TEXT.replace('# Plan', '# Plan of mine'));
    assert.equal(await app.fileText(PLAN), TEXT, 'putting back writes nothing to the file');
    await page.evaluate(() => window.__marxyHandle.panes().focused.content.store().undo());
    assert.equal(await buffer(page), TEXT);
    await kept(page, 0);
    await page.evaluate(() => window.__marxyHandle.panes().focused.content.store().redo());
    await kept(page, 1, ' of mine');
    await page.keyboard.press(`${app.mod}+KeyS`);
    await eventually(page, 'the save', async (p) => new TextDecoder().decode(await window.__marxyHandle.shell.peekFile(p)).startsWith('# Plan of mine'), PLAN);
    await kept(page, 0);
  });
});

test('a change made in Read is kept too', async () => {
  const disk = await crash({ files: { [PLAN]: '# T\n\n- [ ] one\n' } }, async (page, app) => {
    await app.present('#doc input[type=checkbox]');
    await page.evaluate(() => document.querySelector('#doc input[type=checkbox]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
    await kept(page, 1);
  });
  await withApp({ files: disk, open: [PLAN] }, async (page) => {
    await asked(page, 'Marxy closed before your changes to plan.md were saved');
    // Pressed twice at once, as a held Enter does: the second press is not taken for a change of the reader's.
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('.marxy-notice-action')].find((b) => b.textContent === 'Put them back');
      button.click();
      button.click();
    });
    await asked(page, 'are back');
    await kept(page, 1);
    assert.equal((await textsOf(page, QUESTION)).some((t) => t.includes('You have changed')), false);
    assert.equal(await buffer(page), '# T\n\n- [x] one\n');
  });
});

test('typed into a block, killed: kept, and put back', async () => {
  const disk = await crash({}, async (page, app) => {
    await page.click('#doc p >> nth=0');
    await page.keyboard.press(`${app.mod}+Enter`);
    await app.present('.marxy-block-editor .cm-content');
    await page.keyboard.press('End');
    await page.keyboard.type(' typed here');
    await kept(page, 1, 'typed here');
  });
  assert.equal(disk[PLAN].toString(), TEXT);
  await withApp({ files: disk, open: [PLAN] }, async (page) => {
    await asked(page, 'your changes to plan.md');
    await press(page, 'Put them back');
    await asked(page, 'are back');
    assert.equal(await buffer(page), TEXT.replace('First line.', 'First line. typed here'));
  });
});

test('the file changed since: it is never written over; what was typed opens as a page, and is asked about again at the next start', async () => {
  const disk = await crash({}, async (page, app) => {
    await typeInSource(page, app, ' of mine');
    await kept(page, 1, ' of mine');
  });
  const theirs = '# Plan of theirs\n';
  let next;
  await withApp({ files: { ...disk, [PLAN]: theirs }, open: [PLAN] }, async (page, app) => {
    await asked(page, 'plan.md has changed on disk, so your unsaved changes cannot go back into it');
    assert.equal(await page.locator('.marxy-notice-action', { hasText: 'Put them back' }).count(), 0);
    await press(page, 'Open what you typed');
    await until(page, () => window.__marxyHandle.panes().panes.some((p) => new TextDecoder().decode(p.content.store()?.snapshot().buffer.bytes ?? new Uint8Array()).includes('What you typed in plan.md')));
    const typed = await page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => new TextDecoder().decode(p.content.store()?.snapshot().buffer.bytes ?? new Uint8Array())).find((t) => t.includes('What you typed in')));
    assert.match(typed, /You typed:\n\n```\n of mine\n```/);
    assert.equal(await app.fileText(PLAN), theirs);
    next = await diskOf(page);
    assert.equal(draftsIn(next).length, 1, 'the page is only a view');
  });
  await withApp({ files: next, open: [PLAN] }, async (page, app) => {
    await asked(page, 'plan.md has changed on disk');
    await press(page, 'Throw it away');
    await asked(page, 'Thrown away');
    await kept(page, 0);
    await press(page, 'Undo');
    await asked(page, 'plan.md has changed on disk');
    await kept(page, 1, ' of mine');
    assert.equal(await app.fileText(PLAN), theirs);
  });
});

test('dismissed, it waits for the next start; a file no pane shows is opened before its changes go back', async () => {
  const other = '/w/other.md';
  const disk = await crash({ files: { [PLAN]: TEXT, [other]: '# Other\n' } }, async (page, app) => {
    await typeInSource(page, app, ' of mine');
    await kept(page, 1, ' of mine');
  });
  let next;
  await withApp({ files: disk, open: [other] }, async (page) => {
    await asked(page, 'your changes to plan.md');
    await page.locator('.marxy-notice-dismiss').first().click();
    await until(page, (s) => ![...document.querySelectorAll(s)].some((e) => e.textContent.includes('plan.md')), QUESTION);
    next = await diskOf(page, [PLAN, other]);
    assert.equal(draftsIn(next).length, 1);
  });
  await withApp({ files: next, open: [other] }, async (page) => {
    await asked(page, 'your changes to plan.md');
    await press(page, 'Put them back');
    await asked(page, 'Your changes are back in plan.md');
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().focused.path()), PLAN);
    assert.equal(await buffer(page), TEXT.replace('# Plan', '# Plan of mine'));
  });
});

test('text typed since the start is not written over: the question stays until it is undone', async () => {
  const disk = await crash({}, async (page, app) => {
    await typeInSource(page, app, ' of mine');
    await kept(page, 1, ' of mine');
  });
  await withApp({ files: disk, open: [PLAN] }, async (page, app) => {
    await asked(page, 'your changes to plan.md');
    await typeInSource(page, app, '!');
    await press(page, 'Put them back');
    await asked(page, 'You have changed plan.md since · undo that first, or open what you typed');
    assert.equal(await page.evaluate(() => document.querySelector('#marxy-source .cm-line').textContent), '# Plan!');
    await kept(page, 2);
  });
});

test('opened without saving: what was typed is let go, and the next start asks nothing', async () => {
  const other = '/w/other.md';
  const disk = await crash({ files: { [PLAN]: TEXT, [other]: '# Other\n' } }, async (page, app) => {
    await typeInSource(page, app, ' of mine');
    await kept(page, 1, ' of mine');
    await page.evaluate((p) => void window.__marxyHandle.open(p), other);
    await press(page, 'Open without saving');
    await until(page, (p) => window.__marxyHandle.panes().focused.path() === p, other);
    await kept(page, 0);
  });
  assert.equal(disk[PLAN].toString(), TEXT);
});

/** A draft an earlier start left: `typed` after the first line of `over`. */
const draftOf = async ({ path = PLAN, over = TEXT, typed = ' of mine', saving = null } = {}) => {
  const disk = new TextEncoder().encode(over);
  const at = over.indexOf('\n');
  const places = keptPlaces([{ from: at, to: at, text: new TextEncoder().encode(typed) }], disk);
  return Buffer.from(await encodeDraft({ path, time: new Date().toISOString(), run: 'earlier', over: await digestOf(disk), places, saving: saving && (await digestOf(new TextEncoder().encode(saving))) }));
};

test('killed between the write of the file and the emptying of the draft: nothing is asked, and the draft is let go', async () => {
  const saved = TEXT.replace('# Plan', '# Plan of mine');
  await withApp({ files: { [PLAN]: saved, '/data/draft-01': await draftOf({ saving: saved }) }, open: [PLAN] }, async (page, app) => {
    await kept(page, 0);
    assert.equal((await app.textsOf(QUESTION)).filter((t) => t.includes('plan.md')).length, 0);
    assert.equal(await app.fileText(PLAN), saved);
  });
});

/** `draft` as a Marxy to come would write it: a newer format keeps the sum (drafts/record.ts), which is how it is told from a damaged one. */
async function newerOf(draft) {
  const [, head, body] = /^(.*),"sum":"[0-9a-f]{64}"\}\n([^]*)$/.exec(draft.toString('latin1').replace('"version":1', '"version":3'));
  return Buffer.from(`${head},"sum":"${await sha256(Buffer.from(head + body, 'latin1'))}"}\n${body}`, 'latin1');
}

test('a damaged draft is said and can be thrown away, a newer Marxy\'s is left alone, and a file that is gone is offered as a page', async () => {
  const damaged = await draftOf();
  damaged[damaged.length - 1] ^= 1;
  const newer = await newerOf(await draftOf({ path: '/w/later.md' }));
  assert.equal((await decodeDraft(new Uint8Array(newer))).result, 'newer');
  const files = { [PLAN]: TEXT, '/data/draft-01': damaged, '/data/draft-02': newer, '/data/draft-03': await draftOf({ path: '/w/gone.md' }) };
  await withApp({ files, open: [PLAN] }, async (page, app) => {
    await asked(page, 'are damaged and could not be read');
    await press(page, 'Throw it away');
    await asked(page, 'gone.md is no longer where it was, and Marxy closed before your changes to it were saved');
    await eventually(page, 'the damaged draft emptied', async () => (await window.__marxyHandle.shell.peekFile('/data/draft-01')).length === 0);
    await page.locator('.marxy-notice', { hasText: 'gone.md' }).locator('.marxy-notice-dismiss').click();
    await asked(page, 'A newer Marxy kept unsaved changes to later.md that this one cannot read');
    assert.equal(await app.fileText('/data/draft-02'), newer.toString());
    assert.equal(await app.fileText(PLAN), TEXT);
  });
});

/** Another program renames the open file, and the page follows it. */
const renamedTo = async (page, to) => {
  await page.evaluate(
    async ({ from, to }) => {
      const { shell } = window.__marxyHandle;
      const bytes = await shell.peekFile(from);
      shell.remove(from);
      await shell.writeFileAtomic(to, bytes);
      shell.emit([{ kind: 'renamed', path: from, to }]);
    },
    { from: PLAN, to },
  );
  await until(page, (to) => window.__marxyHandle.currentPath() === to, to);
};

test('another program renames the file while it has unsaved edits: the draft follows it, and goes back into the file under its new name', async () => {
  const NEW = '/w/plans.md';
  const disk = await crash({ paths: [PLAN, NEW] }, async (page, app) => {
    await typeInSource(page, app, ' of mine');
    await kept(page, 1, '"path":"/w/plan.md"');
    await renamedTo(page, NEW);
    await kept(page, 1, '"path":"/w/plans.md"');
  });
  assert.equal(disk[PLAN], undefined);
  assert.equal(disk[NEW].toString(), TEXT);
  await withApp({ files: disk, open: [NEW] }, async (page, app) => {
    await asked(page, 'Marxy closed before your changes to plans.md were saved');
    await press(page, 'Put them back');
    await asked(page, 'Your changes are back in plans.md');
    assert.equal(await buffer(page), TEXT.replace('# Plan', '# Plan of mine'));
    assert.equal(await app.fileText(NEW), TEXT);
  });
});

test('another program renames the file while its draft waits for an answer: the draft follows it, and the question that stood is put again', async () => {
  const NEW = '/w/plans.md';
  let next;
  await withApp({ files: { [PLAN]: TEXT, '/data/draft-01': await draftOf() }, open: [PLAN] }, async (page) => {
    await asked(page, 'Marxy closed before your changes to plan.md were saved');
    await renamedTo(page, NEW);
    await asked(page, 'Marxy closed before your changes to plans.md were saved');
    assert.equal((await textsOf(page, QUESTION)).some((t) => t.includes('plan.md')), false, 'the old question is gone');
    await kept(page, 1, '"path":"/w/plans.md"');
    next = await diskOf(page, [PLAN, NEW]);
    await press(page, 'Put them back');
    await asked(page, 'Your changes are back in plans.md');
    assert.equal(await buffer(page), TEXT.replace('# Plan', '# Plan of mine'));
    await kept(page, 1);
  });
  // Dismissed instead, the next start finds it under the new name.
  await withApp({ files: next, open: [NEW] }, async (page, app) => {
    await asked(page, 'your changes to plans.md');
    assert.equal(await app.fileText(NEW), TEXT);
  });
});

test('the folder is renamed after the question was dismissed: the draft goes with it, and thrown away and undone it says the name of now', async () => {
  const move = (page, from, to) => page.evaluate(([from, to]) => window.__marxyHandle.panes().moved.move(from, to, { folder: true }), [from, to]);
  await withApp({ files: { '/w/a.md': '# A\n', '/data/draft-01': await draftOf({ path: '/w/old/plan.md' }), '/w/old/plan.md': TEXT }, open: ['/w/a.md'] }, async (page) => {
    await asked(page, 'your changes to plan.md');
    await page.locator('.marxy-notice-dismiss').first().click();
    assert.deepEqual(await move(page, '/w/old', '/w/new'), []);
    await kept(page, 1, '"path":"/w/new/plan.md"');
  });
  await withApp({ files: { '/w/a.md': '# A\n', '/data/draft-01': await draftOf({ path: '/w/old/plan.md' }), '/w/old/plan.md': TEXT }, open: ['/w/a.md'] }, async (page) => {
    await asked(page, 'your changes to plan.md');
    await press(page, 'Throw them away');
    await kept(page, 0);
    await move(page, '/w/old', '/w/new');
    await press(page, 'Undo');
    await kept(page, 1, '"path":"/w/new/plan.md"');
  });
});

const newDocument = async (page, app, text) => {
  await page.evaluate(() => window.__marxyHandle.openScratch('', { saveIn: '/w/notes' }));
  await until(page, () => window.__marxyHandle.panes().focused.path()?.startsWith('untitled'));
  await typeInSource(page, app, text);
};

test('a new document, killed: opened again it is unsaved, closing asks about it, and a second kill loses nothing', async () => {
  const words = 'Groceries for the long weekend away';
  let disk = await crash({}, async (page, app) => {
    await newDocument(page, app, words);
    await kept(page, 1, words);
  });
  for (const more of [' and bread', '']) {
    let after;
    await withApp({ files: disk, open: [PLAN] }, async (page, app) => {
      await asked(page, `Marxy closed before a new document was saved · “Groceries for the long…”, ${more ? 6 : 8} words, last typed today`);
      await press(page, 'Open it');
      await asked(page, 'It is back as a new document · it is not saved yet');
      const store = () => window.__marxyHandle.panes().panes.map((p) => p.content.store()).find((s) => s.snapshot().path.startsWith('untitled'));
      assert.equal(await page.evaluate(`(${store})().snapshot().dirty`), true);
      if (more) {
        await page.evaluate(`(${store})().apply({ range: { file: 'untitled', start: ${words.length}, end: ${words.length} }, replacement: ${JSON.stringify(more)}, label: 'edit' })`);
        await kept(page, 1, words + more);
      } else {
        // The window is asked to close: nothing of it goes unasked.
        await page.evaluate(() => window.__marxyHandle.shell.emitCloseRequested());
        await asked(page, 'changes that are not saved');
        await kept(page, 1, words);
      }
      assert.equal(await app.fileText(PLAN), TEXT);
      after = await diskOf(page);
    });
    disk = after;
  }
});

test('a replace over three files, killed: said as three, then asked about one after another', async () => {
  const paths = ['/w/a.md', '/w/b.md', '/w/c.md'];
  const files = { [PLAN]: TEXT, ...Object.fromEntries(paths.map((p) => [p, `# old ${p}\n`])) };
  const disk = await crash({ files }, async (page) => {
    await page.evaluate(async (paths) => {
      const { storeToStage } = await import('/src/left/held.ts');
      for (const path of paths) {
        const store = await storeToStage(window.__marxyHandle, path);
        await store.apply({ range: { file: path, start: 2, end: 5 }, replacement: 'new', label: 'Replace' });
      }
    }, paths);
    await kept(page, 3);
  });
  for (const path of paths) assert.equal(disk[path].toString(), files[path]);
  await withApp({ files: disk, open: [PLAN] }, async (page) => {
    await until(page, (s) => /Marxy closed before 3 documents were saved: [abc]\.md, [abc]\.md and [abc]\.md/.test([...document.querySelectorAll(s)].map((e) => e.textContent).join('\n')), QUESTION);
    assert.equal((await textsOf(page, QUESTION)).filter((t) => t.startsWith('Marxy closed')).length, 1);
    await press(page, 'Show them');
    for (let left = 2; left >= 0; left--) {
      await asked(page, 'Marxy closed before your changes to');
      await press(page, 'Throw them away');
      await kept(page, left);
    }
    await until(page, (s) => ![...document.querySelectorAll(s)].some((e) => e.textContent.startsWith('Marxy closed')), QUESTION);
  });
  await withApp({ files: disk, open: [PLAN] }, async (page) => {
    await asked(page, '3 documents were saved');
    // One of them opened by hand is asked about where it is; the other two are still said together.
    await page.evaluate(() => window.__marxyHandle.open('/w/b.md'));
    await asked(page, 'your changes to b.md');
    await press(page, 'Put them back');
    await asked(page, 'Your changes are back in b.md');
    await asked(page, '2 documents were saved');
    assert.equal(await buffer(page), '# new /w/b.md\n');
    // The pane in front holds unsaved changes now: the others go back without asking to save or drop those.
    await press(page, 'Show them');
    for (let left = 2; left > 0; left--) {
      await asked(page, 'Marxy closed before your changes to');
      const name = (await textsOf(page, QUESTION)).join('\n').match(/your changes to ([ac]\.md)/)[1];
      await press(page, 'Put them back');
      await asked(page, `Your changes are back in ${name} · it has a tab`);
      await until(page, ([s, was]) => ![...document.querySelectorAll(s)].some((e) => e.textContent.includes(`your changes to ${was}`)), [QUESTION, name]);
    }
    const back = await page.evaluate(async () => {
      const { heldStores } = await import('/src/left/held.ts');
      return heldStores().map((s) => new TextDecoder().decode(s.snapshot().buffer.bytes)).sort();
    });
    assert.deepEqual(back, ['# new /w/a.md\n', '# new /w/c.md\n']);
    assert.equal(await buffer(page), '# new /w/b.md\n');
  });
});

test('another program writes the file under unsaved changes, then a kill: the whole version is offered, and the file is left alone', async () => {
  const theirs = '# Theirs\n';
  const disk = await crash({}, async (page, app) => {
    await typeInSource(page, app, ' of mine');
    await kept(page, 1, ' of mine');
    await page.evaluate(
      async ([p, text]) => {
        const { shell } = window.__marxyHandle;
        await shell.writeFileAtomic(p, new TextEncoder().encode(text));
        shell.emit([{ kind: 'modified', path: p }]);
      },
      [PLAN, theirs],
    );
    await kept(page, 1, 'Second line.');
  });
  assert.equal(disk[PLAN].toString(), theirs);
  await withApp({ files: disk, open: [PLAN] }, async (page, app) => {
    await asked(page, 'plan.md has changed on disk, so your unsaved changes cannot go back into it · the whole text as you had it is kept, ');
    await press(page, 'Open it');
    await asked(page, 'Your version is open as a new document');
    const texts = await page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => new TextDecoder().decode(p.content.store().snapshot().buffer.bytes)));
    assert.ok(texts.includes(TEXT.replace('# Plan', '# Plan of mine')), texts.join('\n---\n'));
    assert.equal(await app.fileText(PLAN), theirs);
    await kept(page, 1, 'Your version of plan.md');
  });
});

test('keep_unsaved = false: nothing is written', async () => {
  const disk = await crash({ config: 'keep_unsaved = false\n' }, async (page, app) => {
    await typeInSource(page, app, ' of mine');
    // The keeper's own flush, which writes at once whatever is due.
    await page.evaluate(() => window.__marxyHandle.panes().drafts.flush());
  });
  assert.deepEqual(draftsIn(disk), []);
});

// ---- seen, and thrown away ----------------------------------------------------------------------------------------------

/** A draft as an earlier start left it. */
const draftOver = async (path, text, places, time = new Date().toISOString()) =>
  Buffer.from(await encodeDraft({ path, time, run: 'earlier', over: await digestOf(Buffer.from(text)), places: keptPlaces(places.map((p) => ({ ...p, text: Buffer.from(p.text) })), Buffer.from(text)), saving: null }));
const draftOfNew = async (text) =>
  Buffer.from(await encodeDraft({ path: 'untitled', time: '2026-01-02T10:00:00.000Z', run: 'earlier', over: null, places: keptPlaces([{ from: 0, to: 0, text: Buffer.from(text) }], new Uint8Array(0)), saving: null }));
const OURS = [{ from: 2, to: 6, text: 'Our plan' }];

const showVersions = (page) => page.evaluate(() => window.__marxyHandle.frame().left.show('versions', undefined, false));
/** The rows of Versions about an earlier start, as text. */
const leftRows = (page) => page.evaluate(() => [...document.querySelectorAll('.marxy-drawer [data-marxy-left-row^="left:"]')].map((r) => r.textContent));
const rowsAre = (page, n) => until(page, (n) => document.querySelectorAll('.marxy-drawer [data-marxy-left-row^="left:"]').length === n, n);
/** Gives the panel the keys, moves its cursor with j to the row about `name`, and presses `key` there. */
const onRow = async (page, name, key) => {
  await page.evaluate(() => window.__marxyHandle.frame().left.focusPanel());
  await until(page, () => document.querySelector('.marxy-drawer').contains(document.activeElement));
  const at = () => page.evaluate(() => document.querySelector('.marxy-drawer .marxy-l-prow.marxy-l-cur')?.textContent ?? '');
  for (let i = 0; i < 20 && !(await at()).includes(name); i++) await page.keyboard.press('j');
  assert.ok((await at()).includes(name), `the cursor reaches ${name}`);
  await page.keyboard.press(key);
};

test('Versions lists what an earlier start left, with nothing open and after the question was dismissed', async () => {
  const files = { [PLAN]: TEXT, '/w/b.md': '# B\n', '/data/draft-01': await draftOver(PLAN, TEXT, OURS), '/data/draft-02': await draftOfNew('Groceries for the weekend\n'), '/data/draft-03': await draftOver('/w/b.md', '# Before\n', OURS, '2026-01-03T10:00:00.000Z') };
  await withApp({ files, open: [] }, async (page) => {
    await asked(page, '3 documents were saved');
    await page.locator('.marxy-notice-action', { hasText: 'Dismiss' }).first().click().catch(() => page.keyboard.press('Escape'));
    await showVersions(page);
    await rowsAre(page, 3);
    const rows = await leftRows(page);
    assert.match(rows[0], /plan\.md.*1 place.*today/);
    assert.match(rows[1], /b\.md.*1 place · the file has changed/);
    assert.match(rows[2], /A new document.*4 words/);
    // The file opens, and its changes are back in it.
    await onRow(page, 'plan.md', 'o');
    await asked(page, 'Your changes are back in plan.md');
    assert.equal(await buffer(page), TEXT.replace('Plan', 'Our plan'));
    await rowsAre(page, 2);
  });
});

test('a row thrown away in Versions is gone from the folder, and its Undo brings it back', async () => {
  const files = { [PLAN]: TEXT, '/w/b.md': '# B\n', '/data/draft-01': await draftOver('/w/b.md', '# B\n', [{ from: 2, to: 3, text: 'Bee' }]) };
  await withApp({ files, open: [PLAN] }, async (page) => {
    await asked(page, 'your changes to b.md');
    await showVersions(page);
    await rowsAre(page, 1);
    await onRow(page, 'b.md', 'x');
    await asked(page, 'Thrown away');
    await kept(page, 0);
    await rowsAre(page, 0);
    await press(page, 'Undo');
    await kept(page, 1, 'Bee');
    await rowsAre(page, 1);
    // And it is asked about again.
    await asked(page, 'your changes to b.md');
  });
});

const openPrivacy = async (page) => {
  await page.keyboard.press('ControlOrMeta+Comma');
  await until(page, () => document.querySelector('[data-marxy-stored="drafts"]') !== null);
};
const storedDrafts = (page) => page.evaluate(() => document.querySelector('[data-marxy-stored="drafts"] .marxy-settings-stored-size').textContent);

test('Settings says how many drafts hold something and how much, and throws away those of an earlier start after asking', async () => {
  const one = await draftOver('/w/b.md', '# B\n', [{ from: 2, to: 3, text: 'Bee' }]);
  const two = await draftOfNew('Groceries\n');
  const files = { [PLAN]: TEXT, '/w/b.md': '# B\n', '/data/draft-01': one, '/data/draft-02': two, '/data/draft-03': Buffer.alloc(0) };
  await withApp({ files, open: [PLAN] }, async (page, app) => {
    await asked(page, '2 documents were saved');
    await typeInSource(page, app, ' of mine');
    await kept(page, 3, ' of mine');
    await openPrivacy(page);
    assert.match(await storedDrafts(page), /^3 files hold something, [\d.]+ K?B$/);
    await page.click('[data-marxy-clear="drafts-ask"]');
    assert.match(await page.textContent('.marxy-settings-clear-ask'), new RegExp(`2 drafts, .*permanent`));
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-marxy-clear')), 'drafts-cancel', 'Cancel is the default');
    await page.click('[data-marxy-clear="drafts-cancel"]');
    await kept(page, 3);
    await page.click('[data-marxy-clear="drafts-ask"]');
    await page.click('[data-marxy-clear="drafts-confirm"]');
    await asked(page, 'Threw away 2 drafts');
    // What is typed in the open document is still there, and still kept.
    await kept(page, 1, ' of mine');
    await until(page, () => /^1 file holds something/.test(document.querySelector('[data-marxy-stored="drafts"] .marxy-settings-stored-size')?.textContent ?? ''));
    assert.equal(await page.evaluate(() => document.querySelector('[data-marxy-clear="drafts-ask"]').disabled), true);
    assert.equal((await textsOf(page, QUESTION)).some((t) => t.startsWith('Marxy closed')), false, 'nothing is asked about what is gone');
  });
});

test('Keep unsaved changes turned off in Settings: what was kept goes, of the open document and of an earlier start, and that is said, with an Undo', async () => {
  const files = { [PLAN]: TEXT, '/w/b.md': '# B\n', '/data/draft-01': await draftOver('/w/b.md', '# B\n', [{ from: 2, to: 3, text: 'Bee' }]) };
  await withApp({ files, open: [PLAN] }, async (page, app) => {
    await asked(page, 'your changes to b.md');
    await typeInSource(page, app, ' of mine');
    await kept(page, 2, ' of mine');
    await openPrivacy(page);
    await page.locator('[data-marxy-setting="keep_unsaved"] input[role="switch"]').uncheck();
    const gone = 'Keeping unsaved changes was turned off · what was kept of b.md is thrown away';
    await asked(page, gone);
    await kept(page, 0);
    // On again, what is typed is kept again, and the notice that stands says nothing else.
    await page.locator('[data-marxy-setting="keep_unsaved"] input[role="switch"]').check();
    await kept(page, 1, ' of mine');
    assert.deepEqual((await textsOf(page, QUESTION)).filter((t) => t.includes('b.md')), [gone]);
    await page.locator('[data-marxy-setting="keep_unsaved"] input[role="switch"]').uncheck();
    await kept(page, 0);
    await press(page, 'Undo');
    await kept(page, 1, 'Bee');
    await asked(page, 'your changes to b.md');
  });
});

test('the way back to what turning it off took stands until it is answered, whatever is opened meanwhile', async () => {
  const files = { [PLAN]: TEXT, '/w/b.md': '# B\n', '/w/c.md': '# C\n', '/data/draft-01': await draftOver('/w/b.md', '# B\n', [{ from: 2, to: 3, text: 'Bee' }]) };
  await withApp({ files, open: [PLAN] }, async (page) => {
    await asked(page, 'your changes to b.md');
    await openPrivacy(page);
    await page.locator('[data-marxy-setting="keep_unsaved"] input[role="switch"]').uncheck();
    const gone = 'what was kept of b.md is thrown away';
    await asked(page, gone);
    // Past the time an outcome shows, and past an open, which clears a pane's notices.
    await page.waitForTimeout(5000);
    assert.ok((await textsOf(page, QUESTION)).some((t) => t.includes(gone)), 'it does not fade');
    await page.evaluate(() => window.__marxyHandle.open('/w/c.md'));
    await until(page, () => window.__marxyHandle.panes().focused.path() === '/w/c.md');
    await asked(page, gone);
    await press(page, 'Undo');
    await kept(page, 1, 'Bee');
  });
});

test('keep_unsaved = false set by hand: the next start still asks about what was kept, and takes nothing unasked', async () => {
  const files = { [PLAN]: TEXT, '/data/draft-01': await draftOver(PLAN, TEXT, OURS) };
  await withApp({ files, open: [PLAN], config: 'keep_unsaved = false\n' }, async (page) => {
    await asked(page, 'Marxy closed before your changes to plan.md were saved');
    // Another setting written while it is off is not a turning off.
    await openPrivacy(page);
    await page.locator('[data-marxy-setting="versions"] input[role="switch"]').uncheck();
    await eventually(page, 'the settings written', async () => new TextDecoder().decode(await window.__marxyHandle.shell.peekFile('/config')).includes('versions = false'));
    await frames(page, 10);
    await kept(page, 1);
    await press(page, 'Throw them away');
    await kept(page, 0);
  });
});

test('put back with keep_unsaved = false and killed before the save: asked about again; what was typed after is not kept, and a save ends it', async () => {
  const config = 'keep_unsaved = false\n';
  const files = { [PLAN]: TEXT, '/data/draft-01': await draftOver(PLAN, TEXT, OURS) };
  const disk = await crash({ files, config, paths: [PLAN] }, async (page, app) => {
    await asked(page, 'your changes to plan.md');
    await press(page, 'Put them back');
    await asked(page, 'Your changes are back in plan.md');
    await typeInSource(page, app, ' SINCE');
    await showVersions(page);
    await until(page, () => document.querySelector('.marxy-drawer .marxy-l-body').textContent.includes('What went back stays kept until you save it.'));
    // The keeper's own flush, which writes at once whatever is due.
    await page.evaluate(() => window.__marxyHandle.panes().drafts.flush());
  });
  assert.deepEqual(disk['/data/draft-01'], Buffer.from(files['/data/draft-01']));
  assert.equal(draftsIn(disk).length, 1);
  await withApp({ files: disk, open: [PLAN], config }, async (page, app) => {
    await asked(page, 'your changes to plan.md');
    await press(page, 'Put them back');
    await asked(page, 'Your changes are back in plan.md');
    assert.equal(await buffer(page), TEXT.replace('Plan', 'Our plan'));
    await page.keyboard.press(`${app.mod}+KeyS`);
    await kept(page, 0);
    assert.equal((await diskOf(page))[PLAN].toString(), TEXT.replace('Plan', 'Our plan'));
  });
});

test('put back with keep_unsaved = false, undone and closed: Versions lists it, Settings can throw it away, and turned on and off there it goes and is named', async () => {
  const files = { [PLAN]: TEXT, '/w/b.md': '# B\n', '/data/draft-01': await draftOver(PLAN, TEXT, OURS) };
  const button = '[data-marxy-clear="drafts-ask"]';
  await withApp({ files, open: [PLAN], config: 'keep_unsaved = false\n' }, async (page, app) => {
    await asked(page, 'your changes to plan.md');
    await press(page, 'Put them back');
    await asked(page, 'Your changes are back in plan.md');
    await page.keyboard.press(`${app.mod}+KeyZ`);
    await until(page, () => !window.__marxyHandle.openDocument().dirty);
    assert.equal(await buffer(page), TEXT);
    await page.evaluate(() => window.__marxyHandle.panes().openIn('focused', '/w/b.md'));
    await page.click('.marxy-tabbar .marxy-tab[data-marxy-tab-path="/w/plan.md"] .marxy-tab-close');
    await showVersions(page);
    await rowsAre(page, 1);
    assert.match((await leftRows(page))[0], /plan\.md.*1 place/);
    await openPrivacy(page);
    await until(page, (s) => document.querySelector(s)?.disabled === false, button);
    const turn = (on) => page.locator('[data-marxy-setting="keep_unsaved"] input[role="switch"]').setChecked(on);
    await turn(true);
    await eventually(page, 'on', async () => !new TextDecoder().decode(await window.__marxyHandle.shell.peekFile('/config')).includes('keep_unsaved = false'));
    await turn(false);
    await asked(page, 'Keeping unsaved changes was turned off · what was kept of plan.md is thrown away');
    await kept(page, 0);
    await until(page, (s) => document.querySelector(s)?.disabled === true, button);
  });
});

test('keep_unsaved = false set by hand while Marxy runs: what waits is still asked about when another setting is written, and no word says it went', async () => {
  const files = { [PLAN]: TEXT, '/w/b.md': '# B\n', '/data/draft-01': await draftOver('/w/b.md', '# B\n', [{ from: 2, to: 3, text: 'Bee' }]) };
  await withApp({ files, open: [PLAN] }, async (page) => {
    await asked(page, 'your changes to b.md');
    await page.evaluate(() => window.__marxyHandle.shell.writeFileAtomic('/config', new TextEncoder().encode('keep_unsaved = false\n')));
    await openPrivacy(page);
    await page.locator('[data-marxy-setting="versions"] input[role="switch"]').uncheck();
    await eventually(page, 'the settings written', async () => new TextDecoder().decode(await window.__marxyHandle.shell.peekFile('/config')).includes('versions = false'));
    await frames(page, 10);
    await kept(page, 1, 'Bee');
    assert.deepEqual((await textsOf(page, QUESTION)).filter((t) => t.includes('b.md')).map((t) => t.split(' · ')[0]), ['Marxy closed before your changes to b.md were saved']);
    await press(page, 'Throw them away');
    await kept(page, 0);
  });
});

test('Versions is there with nothing open when all that waits was kept by a newer Marxy, and leaves it alone', async () => {
  const files = { '/data/draft-01': await newerOf(await draftOver(PLAN, TEXT, OURS)) };
  await withApp({ files, open: [] }, async (page) => {
    await asked(page, 'A newer Marxy kept unsaved changes');
    await showVersions(page);
    await rowsAre(page, 1);
    assert.match((await leftRows(page))[0], /kept by a newer Marxy/);
    await openPrivacy(page);
    assert.match(await page.evaluate(() => document.querySelector('[data-marxy-clear="drafts-ask"]').title), /newer Marxy/);
  });
});

test('Now in Versions says why what is typed is not kept, and nothing where it is', async () => {
  const noted = (page, words) => until(page, (w) => document.querySelector('.marxy-drawer .marxy-l-body')?.textContent.includes(w), words);
  const type = (page, path) =>
    page.evaluate(async (p) => {
      const store = window.__marxyHandle.panes().focused.content.store();
      await store.apply({ range: { file: p, start: 0, end: 0 }, replacement: 'x', label: 'edit' });
    }, path);
  const cases = [
    { path: '/w/.env', says: 'the name says the file may hold secrets' },
    { path: '/w/private/a.md', says: 'a [deny] rule in collection.toml covers this file', more: { '/collection.toml': '[deny]\nglobs = ["**/private/**"]\n' } },
    { path: PLAN, says: 'keep_unsaved = false', config: 'keep_unsaved = false\n' },
  ];
  for (const { path, says, more = {}, config } of cases) {
    await withApp({ files: { [path]: 'A=1\n', ...more }, open: [path], config }, async (page) => {
      await showVersions(page);
      await type(page, path);
      await noted(page, says);
      await kept(page, 0);
    });
  }
  await withApp({ files: { [PLAN]: TEXT }, open: [PLAN] }, async (page) => {
    await showVersions(page);
    await type(page, PLAN);
    await kept(page, 1);
    assert.equal((await page.textContent('.marxy-drawer .marxy-l-body')).includes('A crash would take these'), false);
    // The setting turned off and on again, with the document as it was.
    const turn = (on) => page.locator('[data-marxy-setting="keep_unsaved"] input[role="switch"]').setChecked(on);
    await openPrivacy(page);
    await turn(false);
    await kept(page, 0);
    await showVersions(page);
    await noted(page, 'keep_unsaved = false');
    await openPrivacy(page);
    await turn(true);
    await kept(page, 1);
    await showVersions(page);
    await until(page, () => !document.querySelector('.marxy-drawer .marxy-l-body').textContent.includes('A crash would take these'));
  });
});
