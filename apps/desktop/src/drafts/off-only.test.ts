// What an earlier start kept goes only when a change of the settings turns keeping off, and what is said of it is true; and
// with keeping off, what went back into its document is still kept until that is saved. Each is the
// offer over the real keeper, shelf and settings writer, with config.toml and the data folder in memory. The notices are read
// and pressed in a small stand-in for the DOM.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONFIG_TEMPLATE } from '@marxy/theme/src/config.ts';
import { openDocumentStore, type DocumentStore } from '../document/store.ts';
import { resetReaderKey, restoreReaderConfig, writeReaderKey } from '../theme/reader-config.ts';
import { noteWritten } from '../theme/written.ts';
import { createKeeper } from './keeper.ts';
import { offerDrafts, turnedOff, type Left } from './offer.ts';
import { digestOf, encodeDraft, keptPlaces } from './record.ts';
import { createShelf } from './shelf.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const dec = (b: Uint8Array | undefined): string => new TextDecoder().decode(b);
const refused = (code: string): Error => Object.assign(new Error(code), { code });

// ---- just what a notice is built and pressed with --------------------------------------------------------------------

class Page {
  className = '';
  textContent = '';
  tabIndex = 0;
  parentElement: Page | null = null;
  children: Page[] = [];
  readonly dataset: Record<string, string> = {};
  readonly attrs = new Map<string, string>();
  private readonly on = new Map<string, (() => void)[]>();
  readonly classList = { contains: (c: string): boolean => this.className.split(' ').includes(c) };
  get isConnected(): boolean {
    return this === body || (this.parentElement?.isConnected ?? false);
  }
  get lastElementChild(): Page | null {
    return this.children.at(-1) ?? null;
  }
  append(...more: Page[]): void {
    for (const el of more) {
      el.remove();
      el.parentElement = this;
      this.children.push(el);
    }
  }
  appendChild(el: Page): Page {
    this.append(el);
    return el;
  }
  remove(): void {
    if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
    this.parentElement = null;
  }
  contains(el: unknown): boolean {
    return el === this || this.children.some((c) => c.contains(el));
  }
  closest(): Page | null {
    return null;
  }
  matches(): boolean {
    return false;
  }
  focus(): void {}
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }
  hasAttribute(name: string): boolean {
    return this.attrs.has(name);
  }
  addEventListener(type: string, cb: () => void): void {
    this.on.set(type, [...(this.on.get(type) ?? []), cb]);
  }
  click(): void {
    for (const cb of this.on.get('click') ?? []) cb();
  }
  all(): Page[] {
    return this.children.flatMap((c) => [c, ...c.all()]);
  }
  querySelector(sel: string): Page | null {
    if (sel.includes('[role="status"]')) return this.children.find((c) => c.attrs.get('role') === 'status') ?? null;
    return this.all().find((c) => c.classList.contains(sel.slice(1))) ?? null;
  }
}
const body = new Page();
const world = globalThis as unknown as Record<string, unknown>;
world.HTMLElement = world.Element = world.Node = Page;
world.document = { createElement: () => new Page(), createElementNS: () => new Page(), querySelector: () => null, getElementById: () => null, activeElement: null, body };
// An outcome's clock does not hold the process.
world.window = { setTimeout: (cb: () => void, ms: number) => setTimeout(cb, ms).unref(), clearTimeout };

// ---- one running copy ------------------------------------------------------------------------------------------------

const CONFIG = '/config/config.toml';
const until = async (what: string, is: () => unknown): Promise<void> => {
  for (let i = 0; i < 2000; i++) {
    if (await is()) return;
    await new Promise((r) => setTimeout(r, 1));
  }
  assert.fail(`never: ${what}`);
};

/** What another start typed in `name`, which held `# name`. */
async function draftOf(name: string, typed: string): Promise<Uint8Array> {
  const file = enc(`# ${name}\n`);
  return encodeDraft({ path: `/w/${name}`, time: '2026-01-02T10:00:00.000Z', run: 'earlier', over: await digestOf(file), places: keptPlaces([{ from: 2, to: 2, text: enc(typed) }], file), saving: null });
}

/** A start with what an earlier one left in `names`, and config.toml as `config`; or on `left`, the disk as another start left it. */
async function running(names: readonly string[], config = '', left?: ReadonlyMap<string, Uint8Array>) {
  const disk = new Map<string, Uint8Array>(left ?? [[CONFIG, enc(config)]]);
  if (!left) for (const [i, name] of names.entries()) {
    disk.set(`/w/${name}`, enc(`# ${name}\n`));
    disk.set(`/data/draft-0${i + 1}`, await draftOf(name, `mine in ${name} `));
  }
  /** `before` a write: may throw to refuse it, or hold it up. */
  const hooks = { before: (_path: string, _bytes: Uint8Array): unknown => undefined, isReadable: true };
  const read = async (path: string): Promise<Uint8Array> => {
    if (path === CONFIG && !hooks.isReadable) throw refused('permission');
    const there = disk.get(path);
    if (!there) throw refused('not-found');
    return there.slice();
  };
  const shell = {
    can: { ownFolder: true },
    readFile: read,
    peekFile: read,
    readHead: read,
    markOpened: async () => undefined,
    configPaths: async () => ({ config: CONFIG, data: '/data' }),
    readDir: async () => [...disk].filter(([p]) => p.startsWith('/data/')).map(([path, b]) => ({ path, size: b.length, isDir: false })),
    async writeFileAtomic(path: string, bytes: Uint8Array, expected?: Uint8Array) {
      await hooks.before(path, bytes);
      const there = disk.get(path);
      if (there && expected && Buffer.compare(there, expected) !== 0) throw refused('changed');
      disk.set(path, bytes.slice());
    },
    async writeFileNew(path: string, bytes: Uint8Array) {
      await hooks.before(path, bytes);
      if (disk.has(path)) throw refused('exists');
      disk.set(path, bytes.slice());
    },
  };
  const host = new Page();
  body.append(host);
  let shown: DocumentStore | null = null;
  const store = (): DocumentStore | null => shown;
  const show = (path: string, bytes: Uint8Array): DocumentStore =>
    (shown = openDocumentStore({ writeFileAtomic: shell.writeFileAtomic, beforeSave: (now) => keeper.beforeSave(now) }, path, bytes));
  const pane = { host, content: { store, onDocumentChange: () => () => {} }, view: { store, typed: () => null, sourceHasUnfoldedEdits: () => false, sourceHeldApart: () => false } };
  const panes = { panes: [pane], focused: pane, onSplit: () => {} };
  const keeper = createKeeper({ shell, panes, ready: Promise.resolve() } as never);
  const opened: string[] = [];
  /** Whether a file asked for comes on screen, or a question of its own is in the way; and whether a page of what was typed does. */
  const doors = { open: false, page: true };
  const offer = offerDrafts({
    keeper,
    shell,
    panes,
    storeAt: (path: string) => (shown?.snapshot().path === path ? shown : null),
    openFile: async (path: string, landed: () => void) => {
      opened.push(path);
      if (!doors.open) return;
      show(path, disk.get(path)!);
      landed();
    },
    stage: async () => null,
    openPage: async () => doors.page,
    openNew: async (_names: unknown, landed: (store: DocumentStore) => void) => {
      if (doors.open) landed(show('untitled:2', enc('')));
    },
    onDocument: () => () => {},
    ready: Promise.resolve(),
  } as never);
  const notices = (): Page[] => host.querySelector('[role="status"]')?.children ?? [];
  const texts = (): string[] => notices().map((n) => n.querySelector('.marxy-notice-text')!.textContent);
  /** What earlier starts typed that the shelf holds, by its file's name; in order. */
  const kept = (): string[] => [...disk].filter(([p, b]) => p.startsWith('/data/') && b.length > 0).map(([, b]) => /mine in (\w+\.md)/.exec(dec(b))?.[1] ?? '?').sort();
  const said = (words: string): Promise<void> => until(`a notice with "${words}", in ${JSON.stringify(texts())}`, () => texts().some((t) => t.includes(words)));
  const press = (words: string, label: string): void => {
    const notice = notices().find((n) => n.querySelector('.marxy-notice-text')!.textContent.includes(words));
    const button = notice?.all().find((b) => b.textContent === label);
    assert.ok(button, `no "${label}" beside "${words}": ${JSON.stringify(texts())}`);
    button.click();
  };
  /** The document closes, as a tab's does; `without` saving when the reader said so. */
  const close = async (without = false): Promise<void> => {
    const closing = shown!;
    if (without) keeper.discarded([closing], false);
    shown = null;
    closing.close();
    await keeper.flush();
    await idle();
  };
  /** Every job the offer has is done, those a write has just asked for too. */
  const idle = async (): Promise<void> => {
    await offer.moved({ from: '/nowhere', to: '/nowhere-else' } as never);
    await new Promise((r) => setTimeout(r, 5));
    await offer.moved({ from: '/nowhere', to: '/nowhere-else' } as never);
  };
  const row = async (name: string): Promise<Left> => (await offer.left()).find((l) => l.name === name)!;
  await until('the start has read the shelf', () => offer.waits().drafts === names.length);
  return {
    disk, hooks, doors, shell, keeper, offer, opened, store, texts, kept, said, press, idle, close, row,
    show: (path: string) => void show(path, disk.get(path)!),
    set: (key: 'keep_unsaved' | 'size', value: string) => writeReaderKey(shell, key, value),
    byHand: (text: string) => void disk.set(CONFIG, enc(text)),
    stop: () => {
      offer.stop();
      keeper.stop();
      host.remove();
    },
  };
}
type Running = Awaited<ReturnType<typeof running>>;
const TURNED_OFF = 'Keeping unsaved changes was turned off';

const run = (name: string, names: readonly string[], fn: (app: Running) => Promise<void>, config?: string): void =>
  void test(name, async () => {
    const app = await running(names, config);
    try {
      await fn(app);
    } finally {
      app.stop();
    }
  });

// ---- only turning it off ---------------------------------------------------------------------------------------------

run('turned off by hand while Marxy runs, a write of another setting takes nothing; turned on and off in Settings, it does', ['a.md', 'b.md'], async (app) => {
  app.byHand('size = 20\nkeep_unsaved = false\n');
  await app.set('size', '22');
  await app.idle();
  assert.deepEqual(app.kept(), ['a.md', 'b.md']);
  assert.ok(!app.texts().some((t) => t.includes(TURNED_OFF)));
  await app.set('keep_unsaved', 'true');
  await app.set('keep_unsaved', 'false');
  await app.said(`${TURNED_OFF} · what was kept of a.md and b.md is thrown away`);
  assert.deepEqual(app.kept(), []);
  app.press(TURNED_OFF, 'Undo');
  await until('both are back', () => app.kept().length === 2);
});

run('two settings written close together: the one behind the turning off is not another, and the one before it does not hide it', ['a.md'], async (app) => {
  void app.set('size', '22');
  void app.set('keep_unsaved', 'false');
  await app.set('size', '24');
  await app.said(TURNED_OFF);
  app.press(TURNED_OFF, 'Undo');
  await until('it is back', () => app.kept().length === 1);
  // Off as it still is, what the Undo brought back stays through the next write.
  await app.set('size', '26');
  await app.idle();
  assert.deepEqual(app.kept(), ['a.md']);
});

run('turned off and on again before anything went: nothing goes', ['a.md'], async (app) => {
  let on = (): void => {};
  const held = new Promise<void>((r) => (on = r));
  // An answer that is still at work holds up what the turning off asks for.
  app.hooks.before = (path) => (path.startsWith('/data/') ? held : undefined);
  const moving = app.offer.moved({ from: '/w/a.md', to: '/w/c.md' } as never);
  await app.set('keep_unsaved', 'false');
  await app.set('keep_unsaved', 'true');
  on();
  await moving;
  await app.idle();
  assert.deepEqual(app.kept(), ['a.md']);
  assert.ok(!app.texts().some((t) => t.includes(TURNED_OFF)));
});

run('a reset of the setting, and its Undo: off as it was before by hand, and what was kept stays', ['a.md'], async (app) => {
  const prior = app.disk.get(CONFIG)!;
  const after = await resetReaderKey(app.shell, 'keep_unsaved');
  assert.equal(dec(after!).includes('keep_unsaved'), false);
  await restoreReaderConfig(app.shell, prior, { expected: after! });
  await app.idle();
  assert.equal(await app.keeper.isOff(), true);
  assert.deepEqual(app.kept(), ['a.md']);
}, 'keep_unsaved = false\n');

run('settings that cannot be read, and another file written, take nothing', ['a.md'], async (app) => {
  // Another program holds config.toml in the moment after the write.
  noteWritten(CONFIG, enc('keep_unsaved = true\n'), enc('keep_unsaved = false\n'));
  app.hooks.isReadable = false;
  await app.idle();
  app.hooks.isReadable = true;
  app.byHand('keep_unsaved = false\n');
  // A look, a theme: whatever it says, it is not the settings.
  noteWritten('/config/look.toml', enc(''), enc('keep_unsaved = false\n'));
  noteWritten('/config/themes/mine/theme.css', enc(''), enc(':root { --a: 1 }\n'));
  // Repaired by the write, and it may have said "off" before.
  noteWritten(CONFIG, enc('keep_unsaved = false\nsize = = 3\n'), enc('keep_unsaved = false\n'));
  await app.idle();
  assert.deepEqual(app.kept(), ['a.md']);
});

test('what turns it off: on, said or not, before the write, and off after it', () => {
  const turned = (before: string, after: string, undone = false): boolean => turnedOff({ before: enc(before), after: enc(after), undone });
  const OFF = 'keep_unsaved = false\n';
  assert.equal(turned('', OFF), true);
  assert.equal(turned(CONFIG_TEMPLATE, CONFIG_TEMPLATE + OFF), true);
  assert.equal(turned('keep_unsaved = true\n', OFF), true);
  assert.equal(turned('keep_unsaved = "no"\n', OFF), true, 'not a yes or no, and so kept until now');
  assert.equal(turned('\uFEFFkeep_unsaved = false\r\n', OFF), false);
  assert.equal(turned(OFF, `${OFF}size = 22\n`), false);
  assert.equal(turned(OFF, ''), false);
  assert.equal(turned('', 'keep_unsaved = 0\n'), false);
  assert.equal(turned('', '[proposals]\nkeep_unsaved = false\n'), false);
  assert.equal(turned('keep_unsaved =\n', OFF), false, 'not known to have been on');
  assert.equal(turned('', 'keep_unsaved = false\nsize = = 3\n'), false);
  assert.equal(turned('', OFF, true), false);
});

// ---- what is said ----------------------------------------------------------------------------------------------------

for (const [how, on] of [['in Settings', (app: Running) => app.set('keep_unsaved', 'true')], ['by hand', async (app: Running) => app.byHand('')]] as const) {
  run(`turned on again ${how}, the notice that stands says nothing that is not so, and still has its Undo`, ['a.md'], async (app) => {
    await app.set('keep_unsaved', 'false');
    await app.said(TURNED_OFF);
    await on(app);
    await app.idle();
    assert.equal(await app.keeper.isOff(), false);
    // What happened, and not how the setting is.
    assert.deepEqual(app.texts(), [`${TURNED_OFF} · what was kept of a.md is thrown away`]);
    app.press(TURNED_OFF, 'Undo');
    await until('it is back', () => app.kept().length === 1);
  });
}

run('turned off twice: one notice stands, with the way back to what went both times', ['a.md', 'b.md', 'c.md'], async (app) => {
  // One cannot be emptied the first time.
  app.hooks.before = (path) => {
    if (path === '/data/draft-02') throw refused('io');
  };
  await app.set('keep_unsaved', 'false');
  await app.said('what was kept of a.md and c.md is thrown away');
  await app.said('could not all be thrown away');
  assert.deepEqual(app.kept(), ['b.md']);
  await app.said('your changes to b.md');
  app.hooks.before = () => undefined;
  await app.set('keep_unsaved', 'true');
  await app.set('keep_unsaved', 'false');
  await app.said('what was kept of a.md, c.md and b.md is thrown away');
  assert.equal(app.texts().filter((t) => t.includes(TURNED_OFF)).length, 1);
  app.press(TURNED_OFF, 'Undo');
  await until('all are back', () => app.kept().length === 3);
});

run('an Undo that fails part way names only what is not back, and its own Undo brings that and nothing twice', ['a.md', 'b.md', 'c.md'], async (app) => {
  await app.set('keep_unsaved', 'false');
  await app.said('of a.md, b.md and c.md is thrown away');
  let room = 1;
  app.hooks.before = (path) => {
    if (path.startsWith('/data/') && room-- <= 0) throw refused('io');
  };
  app.press(TURNED_OFF, 'Undo');
  await app.said('Not all of it could be kept again');
  await app.said(`${TURNED_OFF} · what was kept of b.md and c.md is thrown away`);
  assert.deepEqual(app.kept(), ['a.md']);
  assert.equal(app.texts().filter((t) => t.includes(TURNED_OFF)).length, 1);
  app.hooks.before = () => undefined;
  app.press(TURNED_OFF, 'Undo');
  await until('all are back', () => app.kept().length === 3);
  assert.deepEqual(app.kept(), ['a.md', 'b.md', 'c.md']);
});

// ---- another running copy, and answers in between ----------------------------------------------------------------------

/** Another running copy that read the shelf when this one did, and has written the draft of a.md again since. */
async function anotherCopy(app: Running): Promise<Uint8Array> {
  const other = createShelf(app.shell, async () => '/data');
  const { drafts } = await other.read();
  const bytes = await draftOf('a.md', 'mine in a.md, and more ');
  assert.equal((await other.rewrite(drafts[0]!, bytes)).result, 'kept');
  return bytes;
}

run('a draft another copy of Marxy wrote again is not taken or named, and Undo keeps no old one beside it', ['a.md', 'b.md'], async (app) => {
  const theirs = await anotherCopy(app);
  await app.set('keep_unsaved', 'false');
  await app.said(`${TURNED_OFF} · what was kept of b.md is thrown away`);
  assert.deepEqual(app.disk.get('/data/draft-01'), theirs);
  app.press(TURNED_OFF, 'Undo');
  await until('b.md is back', () => app.kept().length > 1);
  await app.idle();
  assert.deepEqual(app.kept(), ['a.md', 'b.md']);
  assert.deepEqual(app.disk.get('/data/draft-01'), theirs);
});

run('one is the other copy’s and one cannot be emptied: that is said, and the one still here is asked about', ['a.md', 'b.md'], async (app) => {
  await app.said('2 documents were saved');
  await anotherCopy(app);
  app.hooks.before = (path) => {
    if (path === '/data/draft-02') throw refused('io');
  };
  await app.set('keep_unsaved', 'false');
  await app.said('could not all be thrown away');
  await app.said('your changes to b.md');
  assert.ok(!app.texts().some((t) => t.includes(TURNED_OFF)));
  assert.deepEqual(app.kept(), ['a.md', 'b.md']);
});

run('nor is it said to be thrown away by one answer, or counted by "Throw away unsaved changes"; the next is asked about', ['a.md', 'b.md', 'c.md'], async (app) => {
  const theirs = await anotherCopy(app);
  (await app.row('a.md')).throwAway!();
  await app.said('Left as it is · another copy of Marxy has changed it since');
  assert.ok(!app.texts().includes('Thrown away'));
  assert.equal(app.offer.waits().drafts, 2, 'it is the other copy’s now');
  await app.said('2 documents were saved: b.md and c.md');
  app.disk.set('/data/draft-02', await draftOf('b.md', 'mine in b.md, again '));
  assert.deepEqual(await app.offer.throwAll(), { thrown: 1, errors: [] });
  assert.deepEqual(app.kept(), ['a.md', 'b.md']);
  assert.deepEqual(app.disk.get('/data/draft-01'), theirs);
});

run('one the reader asks back while the ones before it go is not thrown away, and is asked about again when it could not go back', ['a.md', 'b.md'], async (app) => {
  const { answer } = await app.row('b.md');
  let pressed = false;
  app.hooks.before = (path) => {
    if (path !== '/data/draft-01' || pressed) return;
    pressed = true;
    answer!.run();
  };
  await app.set('keep_unsaved', 'false');
  await app.said(`${TURNED_OFF} · what was kept of a.md is thrown away`);
  await until('b.md is opened', () => app.opened.includes('/w/b.md'));
  assert.deepEqual(app.kept(), ['b.md']);
  await app.said('your changes to b.md');
});

run('one asked back in the very moment it is thrown away goes into its document, and Undo keeps no old one beside that', ['a.md', 'b.md'], async (app) => {
  const { answer } = await app.row('b.md');
  app.doors.open = true;
  let emptied = false;
  app.hooks.before = async (path) => {
    if (path !== '/data/draft-02' || emptied) return;
    emptied = true;
    answer!.run();
  };
  await app.set('keep_unsaved', 'false');
  await app.said('Your changes are back in b.md');
  assert.equal(dec(app.store()!.snapshot().buffer.bytes), '# mine in b.md b.md\n');
  await app.set('keep_unsaved', 'true');
  await until('b.md is kept as its document has it', () => app.kept().length === 1);
  app.press(TURNED_OFF, 'Undo');
  await until('a.md is back', () => app.kept().includes('a.md'));
  await app.idle();
  assert.deepEqual(app.kept(), ['a.md', 'b.md']);
});

run('a window that closes in the middle keeps what had not gone', ['a.md', 'b.md'], async (app) => {
  app.hooks.before = (path) => {
    if (path === '/data/draft-01') app.offer.stop();
  };
  await app.set('keep_unsaved', 'false');
  await app.idle();
  assert.deepEqual(app.kept(), ['b.md']);
});

// ---- back in its document, with keeping off ----------------------------------------------------------------------------

/** Marxy stops, with no time to do anything more, and is started again. */
async function crash(app: Running, waiting: readonly string[]): Promise<Running> {
  app.stop();
  const next = await running(waiting, '', app.disk);
  next.doors.open = true;
  return next;
}
const edit = (app: Running, text: string): Promise<boolean> => {
  const { path } = app.store()!.snapshot();
  return app.store()!.apply({ range: { file: path, start: 0, end: 0 }, replacement: text, label: 'edit' });
};
const inOwnFolder = (app: Running): string => [...app.disk].filter(([p]) => p.startsWith('/data/')).map(([, b]) => dec(b)).join('');
const OFF = 'keep_unsaved = false\n';

test('put back with keeping off, and stopped before the save: asked about again, as it was kept; after the save, no more', async () => {
  let app = await running(['a.md'], OFF);
  app.doors.open = true;
  const was = app.disk.get('/data/draft-01');
  for (let start = 1; start <= 2; start++) {
    await app.said('Marxy closed before your changes to a.md were saved');
    app.press('your changes to a.md', 'Put them back');
    await app.said('Your changes are back in a.md');
    assert.equal(dec(app.store()!.snapshot().buffer.bytes), '# mine in a.md a.md\n');
    // What is typed after is not kept, with keeping off, and what went back is not lost for it.
    await edit(app, 'typed since ');
    await app.keeper.flush();
    assert.deepEqual(app.disk.get('/data/draft-01'), was);
    assert.equal(inOwnFolder(app).includes('typed since'), false);
    assert.equal(await app.keeper.whyNot(app.store()!), 'back');
    // It is the document's: not offered a second time, nor counted with what waits.
    assert.deepEqual([await app.offer.left(), app.offer.waits().listed], [[], 0]);
    app = await crash(app, ['a.md']);
  }
  await app.said('Marxy closed before your changes to a.md were saved');
  app.press('your changes to a.md', 'Put them back');
  await app.said('Your changes are back in a.md');
  assert.equal((await app.store()!.save()).result, 'saved');
  await app.keeper.flush();
  assert.equal(dec(app.disk.get('/w/a.md')), '# mine in a.md a.md\n');
  assert.deepEqual(app.kept(), []);
  app = await crash(app, []);
  await app.idle();
  assert.deepEqual(app.texts(), []);
  app.stop();
});

test('a new document opened again with keeping off: kept until it is saved as a file', async () => {
  const left = new Map([[CONFIG, enc(OFF)], ['/data/draft-01', await encodeDraft({ path: 'untitled:1', time: '2026-01-02T10:00:00.000Z', run: 'earlier', over: null, places: keptPlaces([{ from: 0, to: 0, text: enc('mine in b.md') }], enc('')), saving: null })]]);
  let app = await running(['b.md'], '', left);
  app.doors.open = true;
  await app.said('Marxy closed before a new document was saved');
  app.press('a new document', 'Open it');
  await app.said('It is back as a new document');
  await app.keeper.flush();
  app = await crash(app, ['b.md']);
  await app.said('Marxy closed before a new document was saved');
  app.press('a new document', 'Open it');
  await app.said('It is back as a new document');
  assert.equal((await app.store()!.save({ to: '/w/b.md' })).result, 'saved');
  await app.keeper.flush();
  assert.equal(dec(app.disk.get('/w/b.md')), 'mine in b.md');
  assert.deepEqual(app.kept(), []);
  app.stop();
});

run('put back, then turned on and off in Settings: off throws away what is kept of the open documents, this one too', ['a.md'], async (app) => {
  app.doors.open = true;
  await app.said('your changes to a.md');
  app.press('your changes to a.md', 'Put them back');
  await app.said('Your changes are back in a.md');
  await app.set('keep_unsaved', 'true');
  await edit(app, 'typed since ');
  await app.keeper.flush();
  assert.ok(inOwnFolder(app).includes('typed since'));
  await app.set('keep_unsaved', 'false');
  await until('nothing is kept', () => app.kept().length === 0);
  assert.equal(dec(app.store()!.snapshot().buffer.bytes), 'typed since # mine in a.md a.md\n');
  assert.equal(await app.keeper.whyNot(app.store()!), 'off');
}, OFF);

// ---- on the shelf, and of no open document ----------------------------------------------------------------------------

/** a.md's changes went back, and were undone. */
async function undone(app: Running): Promise<void> {
  app.doors.open = true;
  await app.said('your changes to a.md');
  app.press('your changes to a.md', 'Put them back');
  await app.said('Your changes are back in a.md');
  await app.store()!.undo();
  await app.keeper.flush();
}
const rows = async (app: Running): Promise<string[]> => (await app.offer.left()).map((l) => `${l.name} · ${l.facts} · ${l.answer?.label}`);
/** The questions that stand. */
const asked = (app: Running): string[] => app.texts().filter((t) => /were (?:not )?saved/.test(t));

run('put back, undone and closed: listed, and turned on and off in Settings it goes, by name and with an Undo', ['a.md'], async (app) => {
  await undone(app);
  await app.close();
  assert.deepEqual(await rows(app), ['a.md · 1 place · put back']);
  assert.equal(app.offer.waits().drafts, 1);
  assert.ok(!app.texts().some((t) => t.includes('Marxy closed before')), 'the reader has just closed it');
  await app.set('keep_unsaved', 'true');
  await app.set('keep_unsaved', 'false');
  await app.said(`${TURNED_OFF} · what was kept of a.md is thrown away`);
  assert.deepEqual(app.kept(), []);
  app.press(TURNED_OFF, 'Undo');
  await until('it is back', () => app.kept().length === 1);
  await app.idle();
  assert.deepEqual([asked(app), await rows(app)], [[], ['a.md · 1 place · put back']], 'listed again, and nothing asked');
}, OFF);

run('undone and closed, thrown away in Versions and that undone: listed, never asked about as if Marxy had closed', ['a.md'], async (app) => {
  await undone(app);
  await app.close();
  (await app.row('a.md')).throwAway!();
  await app.said('Thrown away');
  assert.deepEqual([app.kept(), await rows(app)], [[], []]);
  app.press('Thrown away', 'Undo');
  await until('it is back', () => app.kept().length === 1);
  await app.idle();
  assert.deepEqual([asked(app), await rows(app)], [[], ['a.md · 1 place · put back']]);
  // Asked to go back while something of the reader's is in the way: asked about, in words that are so.
  app.doors.open = false;
  (await app.row('a.md')).answer!.run();
  await app.said('Your changes to a.md were not saved · 1 place');
  app.doors.open = true;
  app.press('Your changes to a.md were not saved', 'Put them back');
  await app.said('Your changes are back in a.md');
}, OFF);

run('two undone and closed, and the page of what was typed in each refused: asked about one by one, and Marxy is not said to have closed', ['a.md', 'b.md'], async (app) => {
  app.doors.open = true;
  for (const name of ['a.md', 'b.md']) {
    (await app.row(name)).answer!.run();
    await until(`they are back in ${name}`, () => app.store()?.snapshot().path === `/w/${name}` && app.store()!.snapshot().dirty);
    await app.idle();
    await app.store()!.undo();
    await app.close();
    // Another program has written it since, so what was typed can only be shown.
    app.disk.set(`/w/${name}`, enc('another text\n'));
  }
  app.doors.page = false;
  for (const name of ['a.md', 'b.md']) (await app.row(name)).answer!.run();
  await app.said('has changed on disk, so your unsaved changes cannot go back into it');
  assert.ok(!app.texts().some((t) => t.includes('Marxy closed before')), JSON.stringify(app.texts()));
}, OFF);

run('the same, thrown away in Settings; or put back once more, and saved', ['a.md'], async (app) => {
  await undone(app);
  await app.close();
  (await app.row('a.md')).answer!.run();
  await until('it is back in a.md', () => app.store()?.snapshot().dirty);
  await app.idle();
  assert.equal(app.offer.waits().listed, 0);
  await app.store()!.undo();
  await app.close();
  assert.deepEqual(await app.offer.throwAll(), { thrown: 1, errors: [] });
  assert.deepEqual([app.kept(), await rows(app)], [[], []]);
}, OFF);

run('a second draft of the file goes back in place of the first: the first is listed, and off takes both', ['a.md', 'a.md'], async (app) => {
  await undone(app);
  await app.said('your changes to a.md were saved');
  app.press('your changes to a.md were saved', 'Put them back');
  await until('the second is back', () => app.store()!.snapshot().dirty);
  await app.keeper.flush();
  await app.idle();
  assert.deepEqual([app.kept().length, app.offer.waits().drafts], [2, 1]);
  await app.set('keep_unsaved', 'true');
  await app.set('keep_unsaved', 'false');
  await app.said(`${TURNED_OFF} · what was kept of a.md is thrown away`);
  await until('neither is kept', () => app.kept().length === 0);
}, OFF);

run('with keeping on, the first cannot be emptied as a second goes back in its place: listed, and thrown away later', ['a.md', 'a.md'], async (app) => {
  app.hooks.before = (path, bytes) => {
    if (path.startsWith('/data/') && bytes.length === 0) throw refused('io');
  };
  await undone(app);
  await app.said('your changes to a.md were saved');
  app.press('your changes to a.md were saved', 'Put them back');
  await until('the second is back', () => app.store()!.snapshot().dirty);
  await app.keeper.flush();
  await app.idle();
  app.hooks.before = () => undefined;
  assert.equal((await app.store()!.save()).result, 'saved');
  await app.close();
  assert.deepEqual([app.kept().length, app.offer.waits().drafts, (await rows(app)).length], [1, 1, 1]);
  assert.deepEqual(await app.offer.throwAll(), { thrown: 1, errors: [] });
  assert.deepEqual(app.kept(), []);
});

run('saved, and its draft could not be emptied: listed as in the file already, with nothing to put back, and thrown away', ['a.md'], async (app) => {
  app.doors.open = true;
  await app.said('your changes to a.md');
  app.press('your changes to a.md', 'Put them back');
  await app.said('Your changes are back in a.md');
  app.hooks.before = (path, bytes) => {
    if (path.startsWith('/data/') && bytes.length === 0) throw refused('io');
  };
  assert.equal((await app.store()!.save()).result, 'saved');
  await app.close();
  assert.equal(app.offer.waits().drafts, 1);
  assert.deepEqual(await rows(app), ['a.md · in the file already · undefined']);
  app.hooks.before = () => undefined;
  (await app.row('a.md')).throwAway!();
  await until('it is gone', () => app.kept().length === 0);
});

run('undone and closed, and its file renamed, then deleted: listed as it is now', ['a.md'], async (app) => {
  await undone(app);
  await app.close();
  app.disk.set('/w/c.md', app.disk.get('/w/a.md')!);
  app.disk.delete('/w/a.md');
  await app.offer.moved({ from: '/w/a.md', to: '/w/c.md' } as never);
  assert.deepEqual(await rows(app), ['c.md · 1 place · put back']);
  app.disk.delete('/w/c.md');
  assert.deepEqual(await rows(app), ['c.md · 1 place · the file is not there · open what you typed']);
}, OFF);

run('undone, typed in and closed without saving: nothing is left to list', ['a.md'], async (app) => {
  await undone(app);
  await edit(app, 'other ');
  await app.close(true);
  assert.deepEqual([app.kept(), await rows(app)], [[], []]);
}, OFF);

run('undone and closed, and another copy of Marxy threw it away meanwhile: nothing is said to go', ['a.md'], async (app) => {
  await undone(app);
  await app.close();
  app.disk.set('/data/draft-01', enc(''));
  assert.deepEqual(await app.offer.throwAll(), { thrown: 0, errors: [] });
  assert.deepEqual(await rows(app), []);
}, OFF);

run('what was typed, asked for twice while its page is refused, is asked about once', ['a.md'], async (app) => {
  await undone(app);
  await app.close();
  // Another program has written it since, so what was typed can only be shown.
  app.disk.set('/w/a.md', enc('another text\n'));
  app.doors.page = false;
  const row = await app.row('a.md');
  row.answer!.run();
  row.answer!.run();
  await app.said('cannot go back into it');
  app.press('cannot go back into it', 'Dismiss');
  await app.idle();
  assert.ok(!app.texts().some((t) => t.includes('cannot go back into it')), JSON.stringify(app.texts()));
}, OFF);

run('with keeping on, a document that closed with changes nobody was asked about is listed too, and goes with the setting', [], async (app) => {
  app.disk.set('/w/a.md', enc('# a.md\n'));
  app.show('/w/a.md');
  await app.keeper.whyNot(app.store()!);
  await edit(app, 'mine in a.md ');
  await app.close();
  assert.deepEqual(await rows(app), ['a.md · 1 place · put back']);
  await app.set('keep_unsaved', 'false');
  await app.said(`${TURNED_OFF} · what was kept of a.md is thrown away`);
  assert.deepEqual(app.kept(), []);
});
