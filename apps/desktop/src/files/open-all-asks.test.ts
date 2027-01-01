// Open all with unsaved changes in the file in front: the run waits for the reader's answer. The menu's own row, the open path,
// the guard over unsaved changes and its notice, over a stand-in page (test/support/open-path.ts), so what is counted is the
// questions put up, the files drawn and the bytes written. The same with the whole app around it is
// test/context-menus-files.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openPane, until, type Moment, type OpenPane } from '../../test/support/open-path.ts';
import type { FileEnv } from './commands.ts';
import { tickedMenu } from './menu.ts';

const FRONT = '/r/z.md';
const TICKED = ['/r/a.md', '/r/b.md', '/r/c.md', '/r/d.md', '/r/e.md'];
/** The order Open all opens them in: the first last, so it ends in front. */
const OPENED = [...TICKED.slice(1), TICKED[0]!];
const ANSWERS = ['Save and open', 'Open without saving', 'Dismiss'];

/** Enough turns of the event loop for what is ready to run to have run. */
async function turns(): Promise<void> {
  for (let i = 0; i < 20; i++) await new Promise((next) => setImmediate(next));
}

/** A window with z.md in front, holding a change that is not saved. */
async function unsaved(at?: (moment: Moment, file: string) => void | Promise<void>): Promise<OpenPane> {
  const pane = openPane(at);
  await pane.path.open(FRONT);
  await pane.type('typed ');
  return pane;
}

/** The same with the change typed at once, or only while the run's first file is read. */
async function asking(reading: boolean): Promise<OpenPane> {
  if (!reading) return unsaved();
  let typed = false;
  const pane: OpenPane = openPane((moment, file) => {
    if (moment !== 'readFile' || file !== '/r/b.md' || typed) return;
    typed = true;
    return pane.type('typed ');
  });
  await pane.path.open(FRONT);
  return pane;
}

/** Open all on the ticked files: what it asked for so far, and `ended`, once it asks for nothing more. */
function openAll(pane: OpenPane, paths: readonly string[] = TICKED): { readonly asked: string[]; ended(): Promise<void> } {
  const asked: string[] = [];
  let last: Promise<void> | void;
  const env = {
    isPinned: () => false,
    canCompare: () => false,
    open: (path, how) => {
      asked.push(path);
      return (last = pane.path.open(path, { run: how?.run }));
    },
  } as Partial<FileEnv> as FileEnv;
  void tickedMenu({ paths }, 'places', env).rows.find((row) => row.title === 'Open all')!.run!();
  return {
    asked,
    async ended() {
      for (let seen = 0; seen !== asked.length; ) {
        seen = asked.length;
        await last;
        await new Promise((next) => setImmediate(next));
      }
    },
  };
}

test('Save and open: asked once, the change is written, and every ticked file opens, the first in front', async () => {
  const pane = await unsaved();
  const run = openAll(pane);
  assert.deepEqual(await pane.asked(), { text: 'z.md has changes that are not saved.', answers: ANSWERS });
  assert.deepEqual(run.asked, ['/r/b.md'], 'nothing more is asked for while the question stands');
  pane.answer('Save and open');
  await run.ended();
  assert.equal(pane.question(), null, 'asked once');
  assert.deepEqual(pane.written, [[FRONT, 'typed # A\n']]);
  assert.deepEqual(pane.shown, [FRONT, ...OPENED]);
  assert.equal(pane.path.currentPath(), '/r/a.md');
});

test('Open without saving: every ticked file opens and nothing is written', async () => {
  const pane = await unsaved();
  const run = openAll(pane);
  await pane.asked();
  pane.answer('Open without saving');
  await run.ended();
  assert.deepEqual(pane.written, []);
  assert.deepEqual(pane.shown, [FRONT, ...OPENED]);
});

test('Dismiss: nothing opens, and the change is still there', async () => {
  const pane = await unsaved();
  const run = openAll(pane);
  await pane.asked();
  pane.answer('Dismiss');
  await run.ended();
  assert.deepEqual(run.asked, ['/r/b.md']);
  assert.equal(pane.question(), null, 'not asked again for the next file');
  assert.deepEqual(pane.shown, [FRONT]);
  assert.equal(pane.path.hasUnsavedChanges(), true);
});

test('another file clicked while the question stands: only that file opens', async () => {
  const pane = await unsaved();
  const run = openAll(pane);
  await pane.asked();
  const clicked = pane.path.open('/r/y.md');
  await run.ended();
  await clicked;
  assert.ok(pane.question(), 'the click asks too');
  assert.deepEqual(run.asked, ['/r/b.md']);
  pane.answer('Save and open');
  await pane.path.save();
  await until(() => pane.path.currentPath() === '/r/y.md', 'y.md never opened');
  await run.ended();
  assert.deepEqual(run.asked, ['/r/b.md']);
  assert.deepEqual(pane.shown, [FRONT, '/r/y.md']);
});

test('another file clicked while the answer is being saved: only it opens, and the change is written', async () => {
  let release = (): void => undefined;
  let saving = (): void => undefined;
  const saveBegan = new Promise<void>((began) => (saving = began));
  const pane = await unsaved((moment) => (moment === 'writeFile' ? (saving(), new Promise((go) => (release = go))) : undefined));
  const run = openAll(pane);
  await pane.asked();
  pane.answer('Save and open');
  await saveBegan;
  const clicked = pane.path.open('/r/y.md');
  await new Promise((next) => setImmediate(next));
  assert.deepEqual(pane.shown, [FRONT], 'the click waits for the save');
  release();
  await run.ended();
  await clicked;
  assert.deepEqual(run.asked, ['/r/b.md']);
  assert.equal(pane.written.length, 1);
  assert.equal(pane.question(), null, 'the save wrote the change, so the click has nothing to ask about');
  assert.equal(pane.path.currentPath(), '/r/y.md');
  assert.deepEqual(pane.shown, [FRONT, '/r/y.md']);
});

for (const [when, reading] of [['before the first file', false], ['typed while it is read', true]] as const) {
  test(`the file in front asked for again while the question stands (${when}): the question stays, and its answer opens every ticked file`, async () => {
    const pane = await asking(reading);
    const run = openAll(pane);
    await pane.asked();
    await pane.path.open(FRONT);
    assert.ok(pane.question());
    pane.answer('Save and open');
    await run.ended();
    assert.deepEqual(pane.shown, [FRONT, ...OPENED]);
  });

  test(`the pane closed while the question stands (${when}): the run ends, and nothing opens`, async () => {
    const pane = await asking(reading);
    const run = openAll(pane);
    await pane.asked();
    pane.close();
    await run.ended();
    assert.deepEqual(run.asked, ['/r/b.md']);
    assert.deepEqual(pane.shown, [FRONT]);
  });
}

test('a save that fails: nothing opens, the reader is told, and the change is still there', async () => {
  const pane = await unsaved((moment) => {
    if (moment === 'writeFile') throw new Error('the disk is full.');
  });
  const run = openAll(pane);
  await pane.asked();
  pane.answer('Save and open');
  await run.ended();
  assert.deepEqual(run.asked, ['/r/b.md']);
  assert.deepEqual(pane.shown, [FRONT]);
  assert.equal(pane.path.hasUnsavedChanges(), true);
  assert.match(pane.said(), /Could not save z\.md: the disk is full\./);
});

test('a file opened while a save is writing, and typed in meanwhile: asked about what the save left out', async () => {
  let typed = false;
  const pane: OpenPane = await unsaved((moment) => {
    if (moment !== 'writeFile' || typed) return;
    typed = true;
    void pane.type('more ');
  });
  const saved = pane.path.save();
  const clicked = pane.path.open('/r/y.md');
  await saved;
  await clicked;
  assert.deepEqual((await pane.asked()).answers, ANSWERS);
  assert.deepEqual(pane.written, [[FRONT, 'typed # A\n']]);
  assert.deepEqual(pane.shown, [FRONT]);
});

test('typing still on its way in as the save ends is asked about, not lost', async () => {
  let typed: Promise<void> | undefined;
  let land = (): void => undefined;
  const pane: OpenPane = await unsaved((moment) => {
    if (moment !== 'writeFile' || typed) return;
    void pane.path.store()!.serially(() => new Promise<void>((go) => (land = go)));
    typed = pane.type('more ');
  });
  const saved = pane.path.save();
  const clicked = pane.path.open('/r/y.md');
  await saved;
  await turns();
  assert.equal(pane.path.hasUnsavedChanges(), false, 'saved, and the typing not in yet');
  assert.deepEqual(pane.shown, [FRONT], 'the open waits for it');
  land();
  await typed;
  await clicked;
  assert.deepEqual((await pane.asked()).answers, ANSWERS);
  assert.deepEqual(pane.shown, [FRONT]);
});

/** A pane whose save is writing, and stays so until `land`. */
async function writing(before = (): void => undefined): Promise<{ readonly pane: OpenPane; readonly saved: Promise<unknown>; land(): void }> {
  let land = (): void => undefined;
  const pane = await unsaved((moment) => (moment === 'writeFile' ? new Promise((go) => (land = go)) : undefined));
  before();
  const saved = pane.path.save();
  await turns();
  return { pane, saved, land: () => land() };
}

test('a save that does not come back: the open asks after a short wait, and so does the next at once', async (t) => {
  const { pane, saved, land } = await writing(() => t.mock.timers.enable({ apis: ['setTimeout'] }));
  void pane.path.open('/r/b.md');
  await turns();
  assert.equal(pane.question(), null, 'the save is given a moment');
  t.mock.timers.tick(2000);
  assert.deepEqual((await pane.asked()).answers, ANSWERS);
  void pane.path.open('/r/c.md');
  await turns();
  t.mock.timers.reset();
  pane.answer('Open without saving');
  await until(() => pane.path.currentPath() === '/r/c.md', 'c.md never opened');
  land();
  await saved.catch(() => undefined);
  await turns();
  assert.deepEqual(pane.shown, [FRONT, '/r/c.md'], 'the late write opens nothing');
});

test('"Save and open" whose write lands late: a file opened since keeps the page, and what is typed in it', async (t) => {
  let land = (): void => undefined;
  const pane = await unsaved((moment) => (moment === 'writeFile' ? new Promise((go) => (land = go)) : undefined));
  void pane.path.open('/r/b.md');
  await pane.asked();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  pane.answer('Save and open');
  await turns();
  void pane.path.open('/r/c.md');
  await turns();
  t.mock.timers.tick(2000);
  t.mock.timers.reset();
  await pane.asked();
  pane.answer('Open without saving');
  await until(() => pane.path.currentPath() === '/r/c.md', 'c.md never opened');
  await pane.type('kept ');
  land();
  await until(() => pane.written.length === 1, 'the save never landed');
  // Long enough for a whole open.
  for (let i = 0; i < 20; i++) await turns();
  assert.deepEqual(pane.shown, [FRONT, '/r/c.md']);
  assert.equal(pane.path.hasUnsavedChanges(), true);
});

for (const answer of ['Save and open', 'Open without saving'])
  test(`the file in front asked for again while the question over one open stands, or while its answer is saved: "${answer}" still opens it`, async () => {
    let land = (): void => undefined;
    const pane = await unsaved((moment) => (moment === 'writeFile' ? new Promise((go) => (land = go)) : undefined));
    void pane.path.open('/r/b.md');
    await pane.asked();
    await pane.path.open(FRONT);
    assert.ok(pane.question(), 'the question stands');
    pane.answer(answer);
    if (answer === 'Save and open') {
      await turns();
      void pane.path.open(FRONT);
      await turns();
      land();
    }
    await until(() => pane.path.currentPath() === '/r/b.md', 'b.md never opened');
    assert.deepEqual(pane.shown, [FRONT, '/r/b.md']);
  });

test('typed in while the answer is saved, with a newer open asking by then: the newer question stays, and its answer opens its file', async (t) => {
  let land = (): void => undefined;
  const pane = await unsaved((moment) => (moment === 'writeFile' ? new Promise((go) => (land = go)) : undefined));
  void pane.path.open('/r/b.md');
  await pane.asked();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  pane.answer('Save and open');
  await turns();
  void pane.path.open('/r/c.md');
  await turns();
  t.mock.timers.tick(2000);
  t.mock.timers.reset();
  await pane.asked();
  // It goes in behind the write.
  const typed = pane.type('more ');
  land();
  await typed;
  for (let i = 0; i < 20; i++) await turns();
  assert.ok(pane.question());
  pane.answer('Open without saving');
  await until(() => pane.path.currentPath() === '/r/c.md', 'c.md never opened');
  assert.deepEqual(pane.shown, [FRONT, '/r/c.md']);
});

test('the file in front clicked after another one while the answer is saved, or while a later file is read: it stays', async (t) => {
  let land = (): void => undefined;
  let read = (): void => undefined;
  const pane = await unsaved((moment, file) => {
    if (moment === 'writeFile') return new Promise((go) => (land = go));
    if (moment === 'readFile' && file === '/r/e.md') return new Promise((go) => (read = go));
    return undefined;
  });
  void pane.path.open('/r/b.md');
  await pane.asked();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  pane.answer('Save and open');
  await turns();
  void pane.path.open('/r/e.md');
  void pane.path.open(FRONT);
  await turns();
  assert.deepEqual(pane.shown, [FRONT]);
  // The save hangs: the reader leaves it, and does the same on the next file.
  void pane.path.open('/r/c.md');
  await turns();
  t.mock.timers.tick(2000);
  t.mock.timers.reset();
  await pane.asked();
  pane.answer('Open without saving');
  await until(() => pane.path.currentPath() === '/r/c.md', 'c.md never opened');
  void pane.path.open('/r/e.md');
  await turns();
  const back = pane.path.open('/r/c.md');
  read();
  await back;
  for (let i = 0; i < 20; i++) await turns();
  assert.equal(pane.path.currentPath(), '/r/c.md');
  land();
  for (let i = 0; i < 20; i++) await turns();
  assert.equal(pane.path.currentPath(), '/r/c.md');
  assert.ok(!pane.shown.includes('/r/b.md') && !pane.shown.includes('/r/e.md'), pane.shown.join(' '));
});

test('typed in while a file is read, and again while the answer is saved with a newer open asking: the newer question stays', async (t) => {
  let land = (): void => undefined;
  let pane!: OpenPane;
  let typed = false;
  pane = openPane(async (moment, file) => {
    if (moment === 'writeFile') return new Promise((go) => (land = go));
    if (moment === 'readFile' && file === '/r/b.md' && !typed) {
      typed = true;
      await pane.type('typed ');
    }
  });
  await pane.path.open(FRONT);
  void pane.path.open('/r/b.md');
  await pane.asked();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  pane.answer('Save and open');
  await turns();
  void pane.path.open('/r/c.md');
  await turns();
  t.mock.timers.tick(2000);
  t.mock.timers.reset();
  await pane.asked();
  const more = pane.type('more ');
  land();
  await more;
  for (let i = 0; i < 20; i++) await turns();
  pane.answer('Open without saving');
  await until(() => pane.path.currentPath() === '/r/c.md', 'c.md never opened');
  for (let i = 0; i < 20; i++) await turns();
  assert.deepEqual(pane.shown, [FRONT, '/r/c.md']);
});

for (const newer of ['stands', 'was dismissed'])
  test(`typed in while a file is read, and another clicked before the read ends: the one question is the newer file's (it ${newer})`, async () => {
    let read = (): void => undefined;
    let reading = (): void => undefined;
    const began = new Promise<void>((go) => (reading = go));
    const pane = openPane((moment, file) => (moment === 'readFile' && file === '/r/b.md' ? (reading(), new Promise((go) => (read = go))) : undefined));
    await pane.path.open(FRONT);
    void pane.path.open('/r/b.md');
    await began;
    await pane.type('typed ');
    void pane.path.open('/r/c.md');
    await pane.asked();
    if (newer === 'was dismissed') pane.answer('Dismiss');
    read();
    for (let i = 0; i < 20; i++) await turns();
    if (newer === 'was dismissed') {
      assert.equal(pane.question(), null, 'the older file does not ask after it');
      assert.deepEqual(pane.shown, [FRONT]);
      assert.equal(pane.path.hasUnsavedChanges(), true);
      return;
    }
    pane.answer('Open without saving');
    await until(() => pane.path.currentPath() === '/r/c.md', 'c.md never opened');
    assert.deepEqual(pane.shown, [FRONT, '/r/c.md']);
  });

test('a scratch document asked past, with typing while its answer is saved: one press of "Open without saving" opens it', async (t) => {
  let land = (): void => undefined;
  const pane = await unsaved((moment) => (moment === 'writeFile' ? new Promise((go) => (land = go)) : undefined));
  void pane.path.open('untitled', { scratch: { bytes: new TextEncoder().encode('# New\n') } });
  await pane.asked();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  pane.answer('Save and open');
  await turns();
  void pane.path.open('/r/c.md');
  await turns();
  t.mock.timers.tick(2000);
  t.mock.timers.reset();
  await pane.asked();
  const more = pane.type('more ');
  land();
  await more;
  for (let i = 0; i < 20; i++) await turns();
  pane.answer('Open without saving');
  await until(() => pane.path.currentPath() === 'untitled', 'the new document never opened');
});

test('a scratch document whose save lands late asks over what was typed in a file opened since', async (t) => {
  let land = (): void => undefined;
  const pane = await unsaved((moment) => (moment === 'writeFile' ? new Promise((go) => (land = go)) : undefined));
  void pane.path.open('untitled', { scratch: { bytes: new TextEncoder().encode('# New\n') } });
  await pane.asked();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  pane.answer('Save and open');
  await turns();
  void pane.path.open('/r/c.md');
  await turns();
  t.mock.timers.tick(2000);
  t.mock.timers.reset();
  await pane.asked();
  pane.answer('Open without saving');
  await until(() => pane.path.currentPath() === '/r/c.md', 'c.md never opened');
  await pane.type('kept ');
  land();
  assert.equal((await pane.asked()).text, 'c.md has changes that are not saved.');
  assert.equal(pane.path.currentPath(), '/r/c.md');
  assert.equal(pane.path.hasUnsavedChanges(), true);
});

test('of files clicked while a save is writing the last one opens, and the file in front clicked last stays', async () => {
  for (const last of ['/r/c.md', FRONT]) {
    const { pane, saved, land } = await writing();
    const clicks = ['/r/b.md', last].map((file) => pane.path.open(file));
    land();
    await saved;
    await Promise.all(clicks);
    await turns();
    assert.equal(pane.question(), null);
    assert.deepEqual(pane.shown, last === FRONT ? [FRONT] : [FRONT, last]);
  }
});

test('a pane closed while an open waits for its save: the open does not go on', async () => {
  const { pane, saved, land } = await writing();
  let committed = 0;
  const clicked = pane.path.open('/r/b.md', { onCommitted: () => void committed++ });
  pane.close();
  land();
  await saved.catch(() => undefined);
  await clicked;
  assert.equal(committed, 0);
  assert.deepEqual(pane.shown, [FRONT]);
});

test('typed again while the answer is being saved: asked again, and the run goes on after that answer', async () => {
  let typed = false;
  const pane: OpenPane = await unsaved((moment) => {
    if (moment !== 'writeFile' || typed) return;
    typed = true;
    void pane.type('more ');
  });
  const run = openAll(pane);
  await pane.asked();
  pane.answer('Save and open');
  await pane.asked();
  assert.deepEqual(pane.shown, [FRONT]);
  pane.answer('Save and open');
  await run.ended();
  assert.deepEqual(pane.written.map(([, text]) => text), ['typed # A\n', 'more typed # A\n']);
  assert.deepEqual(pane.shown, [FRONT, ...OPENED]);
});

test('typed in a file the run opened, before its next: asked about that file, and Dismiss leaves it in front', async () => {
  let typed = false;
  const pane: OpenPane = openPane((moment, file) => {
    if (moment !== 'setTitle' || file !== '/r/b.md' || typed) return;
    typed = true;
    return pane.type('typed ');
  });
  await pane.path.open(FRONT);
  const run = openAll(pane);
  assert.equal((await pane.asked()).text, 'b.md has changes that are not saved.');
  pane.answer('Dismiss');
  await run.ended();
  assert.deepEqual(pane.shown, [FRONT, '/r/b.md']);
  assert.equal(pane.path.hasUnsavedChanges(), true);
});

for (const [answer, shown, written] of [
  ['Save and open', [FRONT, ...OPENED], 1],
  ['Open without saving', [FRONT, ...OPENED], 0],
  ['Dismiss', [FRONT, '/r/b.md'], 0],
] as const) {
  test(`typed while the run reads its next file, then ${answer}: the run waited for the answer`, async () => {
    let typed = false;
    const pane: OpenPane = openPane((moment, file) => {
      if (moment !== 'readFile' || file !== '/r/c.md' || typed) return;
      typed = true;
      return pane.type('typed ');
    });
    await pane.path.open(FRONT);
    const run = openAll(pane);
    assert.equal((await pane.asked()).text, 'b.md has changes that are not saved.');
    assert.deepEqual(run.asked, ['/r/b.md', '/r/c.md']);
    pane.answer(answer);
    await run.ended();
    assert.deepEqual(pane.shown, shown);
    assert.equal(pane.written.length, written);
    assert.equal(pane.path.hasUnsavedChanges(), answer === 'Dismiss');
  });
}
