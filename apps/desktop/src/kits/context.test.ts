// The kit context is all a kit gets: its eleven members and nothing that leads back to the app handle, for a page and for a
// kit's panel alike. The type-level half is checked by `tsc` (the `@ts-expect-error` lines fail it if they stop erring).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { AppHandle } from '../app-types.ts';
import { installChangesWatch } from '../changes/state.ts';
import { setAppHandle } from '../commands/app-handle.ts';
import { panelContext } from '../left/panel-context.ts';
import type { KitPanelContext, KitPanelDef, PanelDef } from '../left/types.ts';
import { KIT_FOLDER_KEYS } from './context-folder.ts';
import { KIT_GLANCE_KEYS } from './context-glance.ts';
import { KIT_LOOK_KEYS } from './context-look.ts';
import { KIT_NAMES_KEYS } from './context-names.ts';
import { KIT_SIDE_KEYS } from './context-side.ts';
import { decodeBytes } from '@marxy/core/src/encoding/decode.ts';
import { inPlace, KIT_CONTEXT_KEYS, KIT_FILES_KEYS, kitContextOf, type KitContext } from './context.ts';

const PANEL_KEYS = ['pane', 'st', 'redraw', 'light', 'rev', 'cursorTo'];

interface FakePane {
  path(): string | null;
  content: { store(): unknown };
}

/** As much of an app handle as the context reads, and a record of what was asked of it. */
function fakeHandle(o: { focused?: FakePane; roots?: string[]; commands?: unknown[]; scoped?: string[] } = {}) {
  const opened: [string, unknown][] = [];
  const focused = o.focused ?? { path: () => null, content: { store: () => null } };
  const handle = {
    open: async (path: string, opts: unknown) => void opened.push([path, opts]),
    panes: () => ({ focused, panes: [focused] }),
    index: { roots: () => o.roots ?? [] },
    commands: () => o.commands ?? [],
    selection: { runtime: () => null },
    document: () => null,
    shell: { allowAssetScope: async (dir: string) => void o.scoped?.push(dir) },
  } as unknown as AppHandle;
  return { handle, opened };
}

/** Every value reachable from `root` through its own properties, a few levels down. */
function reachable(root: object, depth = 3): unknown[] {
  const out: unknown[] = [];
  const walk = (v: unknown, d: number): void => {
    out.push(v);
    if (d === 0 || v === null || (typeof v !== 'object' && typeof v !== 'function')) return;
    for (const k of Object.getOwnPropertyNames(v)) {
      if (k === 'caller' || k === 'arguments' || k === 'prototype') continue;
      walk((v as Record<string, unknown>)[k], d - 1);
    }
  };
  walk(root, depth);
  return out;
}

test('the kit context has its members, is frozen, and holds nothing that is the app handle', () => {
  const { handle } = fakeHandle();
  const kit = kitContextOf(handle);
  assert.deepEqual(Object.keys(kit).sort(), [...KIT_CONTEXT_KEYS].sort());
  assert.ok(Object.isFrozen(kit));
  assert.deepEqual(Object.keys(kit.files).sort(), [...KIT_FILES_KEYS].sort(), 'the explorer’s calls, and no others');
  assert.ok(Object.isFrozen(kit.files));
  assert.deepEqual(Object.keys(kit.names).sort(), [...KIT_NAMES_KEYS].sort(), 'what a file goes by, and no more');
  assert.ok(Object.isFrozen(kit.names));
  assert.deepEqual(Object.keys(kit.glance).sort(), [...KIT_GLANCE_KEYS].sort(), 'the glance’s calls, and no others');
  assert.ok(Object.isFrozen(kit.glance));
  assert.deepEqual(Object.keys(kit.folder).sort(), [...KIT_FOLDER_KEYS].sort(), 'the folder’s acts, and no others');
  assert.ok(Object.isFrozen(kit.folder));
  assert.deepEqual(Object.keys(kit.side).sort(), [...KIT_SIDE_KEYS].sort(), 'the side panel’s calls, and no others');
  assert.deepEqual(Object.keys(kit.look).sort(), [...KIT_LOOK_KEYS].sort(), 'what Look asks of the window, and no more');
  assert.ok(Object.isFrozen(kit.side));
  assert.ok(!reachable(kit).includes(handle), 'the handle is not reachable from the context');
});

test('open goes to the focused pane, or beside it', async () => {
  const { handle, opened } = fakeHandle();
  const kit = kitContextOf(handle);
  await kit.open('/a.md');
  await kit.open('/b.md', { beside: true });
  assert.deepEqual(opened, [['/a.md', {}], ['/b.md', { target: 'other' }]]);
});

test('open at a line the file is not yet read for opens it, and goes no further than that without its bytes', async () => {
  const { handle, opened } = fakeHandle();
  await kitContextOf(handle).open('/c.md', { beside: true, line: 7 });
  assert.deepEqual(opened, [['/c.md', { target: 'other' }]]);
});

test('run runs a registered command that may run now, and says false for one that is missing or may not', async () => {
  const ran: string[] = [];
  const command = (id: string, when: boolean) => ({ id, when: () => when, run: async () => void ran.push(id) });
  const { handle } = fakeHandle({ commands: [command('view.yes', true), command('view.no', false)] });
  const kit = kitContextOf(handle);
  assert.equal(await kit.run('view.yes'), true);
  assert.equal(await kit.run('view.no'), false);
  assert.equal(await kit.run('view.none'), false);
  assert.deepEqual(ran, ['view.yes']);
});

test('doc is the focused document, and null on a page of the app’s own or nothing; places are the roots', () => {
  const store = { snapshot: () => ({}) };
  const onDoc = kitContextOf(fakeHandle({ focused: { path: () => '/a.md', content: { store: () => store } }, roots: ['/r', '/s'] }).handle);
  assert.deepEqual(onDoc.doc(), { path: '/a.md', store });
  assert.deepEqual(onDoc.places(), ['/r', '/s']);
  const onPage = kitContextOf(fakeHandle({ focused: { path: () => 'marxy:hue-test', content: { store: () => null } } }).handle);
  assert.equal(onPage.doc(), null);
  assert.equal(kitContextOf(fakeHandle().handle).doc(), null);
});

test('writeNew writes a new file in a place and never over one: the next name is the first free, and only it is marked', async () => {
  const written = new Map<string, Uint8Array>([['/r/a.md', new Uint8Array()]]);
  const marked: string[] = [];
  const { handle } = fakeHandle({ roots: ['/r'] });
  (handle as unknown as { shell: unknown }).shell = {
    stat: async (path: string) => (written.has(path) ? {} : null),
    markOpened: async (path: string) => void marked.push(path),
    writeFileNew: async (path: string, bytes: Uint8Array) => {
      if (written.has(path)) throw Object.assign(new Error('exists'), { code: 'exists' });
      written.set(path, bytes);
    },
    readFile: async (path: string) => written.get(path) ?? Promise.reject(new Error('missing')),
  };
  const kit = kitContextOf(handle);
  assert.equal(await kit.writeNew('/r/', 'a', 'x'), '/r/a-2.md');
  assert.deepEqual(marked, ['/r/a-2.md'], 'the file that was there is not marked: it stays out of reach');
  assert.equal(await kit.writeNew('/r', 'b', 'y'), '/r/b.md');
  assert.equal(await kit.textOf('/r/b.md'), 'y');
  assert.equal(await kit.textOf('/r/none.md'), null);
});

test('writeNew refuses a folder that is in no place: nothing is marked and nothing is written', async () => {
  const marked: string[] = [];
  const wrote: string[] = [];
  const { handle } = fakeHandle({ roots: ['/r'] });
  (handle as unknown as { shell: unknown }).shell = {
    stat: async () => null,
    markOpened: async (path: string) => void marked.push(path),
    writeFileNew: async (path: string) => void wrote.push(path),
  };
  const kit = kitContextOf(handle);
  assert.equal(inPlace('/r', ['/r/']), true);
  assert.equal(inPlace('/r/plans', ['/r']), true);
  assert.equal(inPlace('/elsewhere', ['/r']), false);
  assert.equal(inPlace('/rival', ['/r']), false, 'a folder that only starts with a place’s name is not in it');
  // The refusal says so in a notice (no window here to draw it in); what matters is that it comes before anything is marked or written.
  for (const dir of ['/elsewhere', '/rival']) await kit.writeNew(dir, 'x', 'x').catch(() => undefined);
  // A stem that is a path would leave the folder the check was made on.
  for (const stem of ['../../x', 'a/b', 'a\\b', '..', 'C:x', '']) await kit.writeNew('/r', stem, 'x').catch(() => undefined);
  assert.deepEqual([marked, wrote], [[], []]);
});

test('files reaches the shell’s explorer calls only, and a call whose signal aborts rejects and drops its answer', async () => {
  const asked: string[] = [];
  let answer: (v: unknown) => void = () => {};
  const { handle } = fakeHandle();
  (handle as unknown as { shell: unknown }).shell = {
    markBrowsed: async (dir: string) => (asked.push(`mark ${dir}`), dir),
    browseDir: (dir: string) => (asked.push(`list ${dir}`), new Promise((resolve) => { answer = resolve; })),
    browseAgain: async (dir: string, known: string) => (asked.push(`again ${dir} ${known}`), null),
    stat: async (path: string) => (asked.push(`stat ${path}`), null),
    readRest: async (path: string, max: number) => (asked.push(`rest ${path} ${max}`), new Uint8Array([1])),
  };
  const { files } = kitContextOf(handle);
  assert.equal(await files.mark('/d'), '/d');
  assert.equal(await files.stat('/d/a'), null);
  assert.equal(await files.again('/d', '7'), null);
  assert.deepEqual(await files.rest('/d/a', 8), new Uint8Array([1]));
  const moved = new AbortController();
  const listing = files.list('/d', moved.signal);
  moved.abort();
  answer({ entries: [], total: 0 });
  await assert.rejects(listing, { name: 'AbortError' });
  // Aborted before it starts, the shell is never asked.
  await assert.rejects(files.rest('/d/b', 8, moved.signal), { name: 'AbortError' });
  assert.deepEqual(asked, ['mark /d', 'stat /d/a', 'again /d 7', 'rest /d/a 8', 'list /d']);
  const listed = files.list('/e', new AbortController().signal);
  answer({ entries: [], total: 3 });
  assert.equal((await listed).total, 3);
});

const own = { st: { n: 1 }, redraw() {}, light() {}, cursorTo() {} };

test('a kit’s panel is handed the kit context and its own part, frozen, with no app handle', () => {
  const { handle } = fakeHandle();
  const kit = kitContextOf(handle);
  const ctx = panelContext({ kit: true }, handle, kit, own);
  assert.deepEqual(Object.keys(ctx).sort(), [...KIT_CONTEXT_KEYS, ...PANEL_KEYS].sort());
  assert.ok(Object.isFrozen(ctx));
  assert.ok(!('handle' in ctx));
  assert.ok(!reachable(ctx).includes(handle), 'the handle is not reachable from a kit panel’s context');
  assert.equal(ctx.st, own.st);
});

test('a panel built into the app is handed the same context and the handle beside it', () => {
  const { handle } = fakeHandle();
  const ctx = panelContext({}, handle, kitContextOf(handle), own);
  assert.deepEqual(Object.keys(ctx).sort(), [...KIT_CONTEXT_KEYS, ...PANEL_KEYS, 'handle'].sort());
  assert.equal('handle' in ctx && ctx.handle, handle);
});

test('a kit’s panel cannot name the handle, and must say it is a kit’s', () => {
  // Never called: what is checked here is that these lines type as the comments say.
  const panel: KitPanelDef<{ n: number }> = {
    id: 'outline',
    kit: true,
    subject: (ctx) => ctx.doc()?.path ?? '',
    render(ctx) {
      void ctx.open('/a.md', { beside: true });
      ctx.say('said');
      void ctx.run('view.find');
      void ctx.places();
      // @ts-expect-error a kit's panel is given no app handle
      void ctx.handle;
    },
  };
  // @ts-expect-error a panel typed to the kit's context says so with `kit: true`
  const unmarked: KitPanelDef = { id: 'outline', subject: () => '', render() {} };
  // A built-in panel's context holds the kit's: a kit's panel registers where any panel does.
  const asAny: PanelDef<any> = panel;
  const narrow = (ctx: KitPanelContext<unknown>): KitContext => ctx;
  assert.ok(asAny && unmarked && narrow);
});

test('a page of the app’s own reaches the app only through what it is given', () => {
  const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8');
  const pages = read('../viewers/app-pages.ts');
  const modules = [...pages.matchAll(/import\('(\.\.\/[^']+)'\)/g)].map((m) => m[1]!);
  assert.ok(modules.length > 0, 'the pages are found');
  for (const source of [pages, ...modules.map((m) => read(`../viewers/${m}`))]) {
    assert.doesNotMatch(source, /appHandle\(|commands\/app-handle\.ts|app-types\.ts/);
  }
});

test('a kit’s modules and a kit’s panels reach the app only through what they are given', () => {
  const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8');
  // The context itself, and `context-glance.ts`, `context-side.ts`, `context-folder.ts`, `context-look.ts`, `context-names.ts` and `side.ts`, built from the handle for the glance, a kit's panel and the Side they share, are where the handle becomes the context.
  const kits = readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && !['context.ts', 'context-glance.ts', 'context-side.ts', 'side.ts', 'context-folder.ts', 'context-look.ts', 'context-names.ts'].includes(f));
  // Look's two panels are modules of their own folder, given the context and the look painter.
  const look = readdirSync(new URL('../look/kit/', import.meta.url)).filter((f) => f.endsWith('.ts'));
  assert.ok(look.includes('looks.ts') && look.includes('dials.ts'));
  const panels = readdirSync(new URL('../left/panels/', import.meta.url))
    .filter((f) => f.endsWith('.ts'))
    .filter((f) => /^\s*kit: true,/m.test(read(`../left/panels/${f}`)));
  assert.ok(kits.includes('rail.ts') && panels.includes('notes.ts'), `the kit modules are found: ${[...kits, ...panels].join(', ')}`);
  for (const [name, source] of [...kits.map((f) => [f, read(`./${f}`)]), ...panels.map((f) => [f, read(`../left/panels/${f}`)]), ...look.map((f) => [f, read(`../look/kit/${f}`)])]) {
    assert.doesNotMatch(source!, /appHandle\(|commands\/app-handle\.ts|app-types\.ts|\.handle\b/, `${name} reaches past its context`);
  }
});

test('allowPictures tells the shell of a folder in a place, and refuses any other without a call', async () => {
  const scoped: string[] = [];
  const kit = kitContextOf(fakeHandle({ roots: ['/r'], scoped }).handle);
  await kit.files.allowPictures('/r/shots');
  await kit.files.allowPictures('/r/shots/');
  assert.deepEqual(scoped, ['/r/shots', '/r/shots/']);
  await assert.rejects(kit.files.allowPictures('/elsewhere/shots'), /not in a place/);
  await assert.rejects(kit.files.allowPictures('/rx/shots'), /not in a place/, 'a folder that only starts with a place’s name is not in it');
  assert.equal(scoped.length, 2, 'the refused folders were never given to the shell');
});

test('a path with a . or .. part, or on another folder, is in no place; backslashes and a lower-case drive letter do not matter', async () => {
  for (const dir of ['/r/../etc', '/r/shots/../../home/ada/secret', 'C:/Users/ada/r/../../bob', '/r/./shots']) {
    assert.equal(inPlace(dir, ['/r', 'C:/Users/ada/r']), false, dir);
  }
  assert.equal(inPlace('C:\\Users\\ada\\r\\shots', ['C:/Users/ada/r']), true);
  assert.equal(inPlace('c:/Users/ada/r/shots', ['C:/Users/ada/r']), true);
  assert.equal(inPlace('C:/Users/ada/r/shots', ['c:\\Users\\ada\\r\\']), true);
  // Both callers: allowPictures never reaches the shell for them, and writeNew writes nothing.
  const scoped: string[] = [];
  const wrote: string[] = [];
  const { handle } = fakeHandle({ roots: ['/r'], scoped });
  (handle as unknown as { shell: { writeFileNew: unknown; stat: unknown } }).shell = {
    allowAssetScope: async (dir: string) => void scoped.push(dir),
    stat: async () => null,
    writeFileNew: async (path: string) => void wrote.push(path),
  } as never;
  const kit = kitContextOf(handle);
  for (const dir of ['/r/../etc', '/r/shots/../../home/ada/secret']) {
    await assert.rejects(kit.files.allowPictures(dir), /not in a place/);
    await kit.writeNew(dir, 'x', 'x').catch(() => undefined);
  }
  assert.deepEqual([scoped, wrote], [[], []]);
  await kit.files.allowPictures('/r/shots');
  assert.deepEqual(scoped, ['/r/shots']);
});

test('textOf of a file no pane holds reads it in its own encoding', async () => {
  const { handle } = fakeHandle();
  const text = 'Un café très animé, déjà fermé.\n';
  const latin = Uint8Array.from([...text], (c) => c.charCodeAt(0));
  const utf16 = Uint8Array.from([0xff, 0xfe, ...[...latin].flatMap((b) => [b, 0])]);
  (handle as unknown as { shell: unknown }).shell = {
    readFile: async (path: string) => (path === '/r/u.md' ? utf16 : latin),
    decodeText: async (bytes: Uint8Array, chosen?: string | null) => decodeBytes(bytes, chosen),
  };
  const kit = kitContextOf(handle);
  assert.equal(await kit.textOf('/r/u.md'), text);
  assert.equal(await kit.textOf('/r/l.md'), text);
});

test('textOf of a held file takes the typed Source in before it reads', async () => {
  let text = 'saved';
  const store = { snapshot: () => ({ path: '/r/held.md', buffer: { text } }) };
  const { handle } = fakeHandle({ focused: { path: () => '/r/held.md', content: { store: () => store } } });
  const panes = { panes: [{ path: () => '/r/held.md', content: { store: () => ({ ...store, subscribe: () => () => undefined }) } }], onChange: () => () => undefined, onAnyDocumentChange: () => () => undefined };
  const off = installChangesWatch({ panes: () => panes } as unknown as AppHandle);
  const folded = { foldSourceOf: async () => void (text = 'saved, typed') };
  setAppHandle(folded as unknown as AppHandle);
  try {
    assert.equal(await kitContextOf(handle).textOf('/r/held.md'), 'saved, typed');
  } finally {
    setAppHandle(null as unknown as AppHandle);
    off();
  }
});
