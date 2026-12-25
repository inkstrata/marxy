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
    await asked(page, 'plan.md changed after Marxy closed, so your unsaved changes cannot go back into it');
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
    await asked(page, 'plan.md changed after Marxy closed');
    await press(page, 'Throw it away');
    await asked(page, 'Thrown away');
    await kept(page, 0);
    await press(page, 'Undo');
    await asked(page, 'plan.md changed after Marxy closed');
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

test('a damaged draft is said and can be thrown away, a newer Marxy\'s is left alone, and a file that is gone is offered as a page', async () => {
  const damaged = await draftOf();
  damaged[damaged.length - 1] ^= 1;
  // A newer format keeps the sum (drafts/record.ts), which is how it is told from a damaged one.
  const whole = (await draftOf({ path: '/w/later.md' })).toString('latin1').replace('"version":1', '"version":2');
  const [, head, body] = /^(.*),"sum":"[0-9a-f]{64}"\}\n([^]*)$/.exec(whole);
  const newer = Buffer.from(`${head},"sum":"${await sha256(Buffer.from(head + body, 'latin1'))}"}\n${body}`, 'latin1');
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

test('another program renames the file while its draft waits for an answer: what was typed is still offered, as a page', async () => {
  await withApp({ files: { [PLAN]: TEXT, '/data/draft-01': await draftOf() }, open: [PLAN] }, async (page, app) => {
    await asked(page, 'Marxy closed before your changes to plan.md were saved');
    await renamedTo(page, '/w/plans.md');
    // The question may stand from before the rename: its answer finds the file gone, and asks again.
    const back = page.locator('.marxy-notice-action', { hasText: 'Put them back' });
    if (await back.count()) await back.first().click({ timeout: 2000 }).catch(() => undefined);
    await asked(page, 'plan.md is no longer where it was');
    await press(page, 'Open what you typed');
    await until(page, () => window.__marxyHandle.panes().panes.some((p) => new TextDecoder().decode(p.content.store()?.snapshot().buffer.bytes ?? new Uint8Array()).includes('What you typed in plan.md')));
    await kept(page, 1);
    assert.equal(await app.fileText('/w/plans.md'), TEXT);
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
