// The file menu: the rows per place (only Do differs), every rule that leaves a row out, a folder's, an archive entry's,
// a file kept online's and ticked rows' menus, the rows that wait, Reveal's words by system, and the file commands'
// own words and runs. No DOM: the menu is given a stand-in for the app's calls.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AppContext } from '../commands/registry.ts';
import { MENU_GROUPS, MENU_ROW_LIMIT, shapeMenu } from '../selection/verb-menu.ts';
import { FILE_COMMANDS, fileCommands, handOver, linkText, osOf, revealWords, type FileEnv, type FileOs } from './commands.ts';
import { fileMenu, tickedMenu, type FileAsk, type FileMenu, type FilePlace } from './menu.ts';

const ctx = {} as AppContext;
const PLAN = '/r/plan.md';
const NOTES = '/r/notes.md';

interface Stand {
  readonly env: FileEnv;
  readonly calls: string[];
}

/** The app's calls, as a test sets them: `notes.md` in front, one pane, the system reachable, nothing pinned or unsaved. */
function stand(o: Partial<{ front: string | null; two: boolean; open: boolean; reveal: boolean; pinned: string[]; unsaved: string[]; os: FileOs; compare: boolean; programs: string[] }> = {}): Stand {
  const calls: string[] = [];
  const log = (name: string) => (...args: unknown[]): void => void calls.push(`${name} ${args.filter((a) => typeof a === 'string').join(' ')}`.trim());
  const env: FileEnv = {
    os: o.os ?? 'windows',
    front: () => (o.front === undefined ? NOTES : o.front),
    twoPanes: () => o.two ?? false,
    canHandOver: (how) => o[how] ?? true,
    scratch: (p) => p.startsWith('untitled:') || p.startsWith('marxy:'),
    isProgram: (p) => (o.programs ?? []).includes(p),
    isPinned: (p) => (o.pinned ?? []).includes(p),
    canCompare: () => o.compare ?? true,
    entryName: (p) => (p.startsWith('archive-entry:') ? p.replace(/^archive-entry:\d+\//, '') : null),
    unsaved: (p) => ((o.unsaved ?? []).includes(p) ? { save: log('save'), read: log('read'), discard: log('discard') } : null),
    open: (p, how) => void calls.push(`open ${p}${how?.stay ? ' stay' : ''}`),
    openBeside: log('beside'),
    readAs: log('read-as'),
    metadata: log('metadata'),
    exportFile: log('export'),
    showInPlaces: log('places'),
    showInColumns: log('columns'),
    openInColumns: log('open-in-columns'),
    searchHere: log('search-here'),
    compare: log('compare'),
    togglePin: log('pin'),
    copy: log('copy'),
    handOver: log('hand'),
  };
  return { env, calls };
}

/** The menu's rows: titles in their groups, in the one order, before the twelve-row cap moves any. */
const groups = (menu: FileMenu): string[][] =>
  MENU_GROUPS.map((group) => menu.rows.filter((r) => (r.group ?? 'do') === group).map((r) => r.title)).filter((g) => g.length > 0);
const titles = (menu: FileMenu): string[] => menu.rows.map((r) => r.title);
const run = (menu: FileMenu, title: string): void => {
  const row = menu.rows.find((r) => r.title === title);
  assert.ok(row, `${title} in ${titles(menu).join(' | ')}`);
  void row.run?.();
};

/** Everything after Do, which is the same wherever the file is shown. */
const rest = (menu: FileMenu): string[] => menu.rows.filter((r) => (r.group ?? 'do') !== 'do').map((r) => r.title);

test('a file in Places: Open, then the same groups every place has, the row\'s letters as its keys', () => {
  const { env } = stand();
  const menu = fileMenu({ path: PLAN, takeOff: () => {}, own: [{ title: 'Tick', bind: 'Space', run: () => {} }] }, 'places', env);
  assert.equal(menu.label, 'plan.md');
  assert.deepEqual(groups(menu), [
    ['Open', 'Tick'],
    ['Open beside', 'Show in columns', 'Open with the system', 'Read as…'],
    ['Copy path', 'Copy link', 'Export…'],
    ['Reveal in Explorer', 'Compare with notes.md', 'Its metadata'],
    ['Pin'],
    ['Take off the list'],
  ]);
  const keys = Object.fromEntries(menu.rows.map((r) => [r.title, r.chord ?? null]));
  assert.deepEqual(
    { open: keys.Open, tick: keys.Tick, beside: keys['Open beside'], copy: keys['Copy path'], compare: keys['Compare with notes.md'], pin: keys.Pin, off: keys['Take off the list'], link: keys['Copy link'] },
    { open: 'o', tick: 'Space', beside: 'Shift+O', copy: 'c', compare: '~', pin: 'm', off: 'd', link: null },
  );
});

test('only Do changes with the place: Open where it is a row, Show on a tab behind, nothing where it is the page; Go is the link\'s', () => {
  const { env } = stand();
  const ask: FileAsk = { path: PLAN };
  const doOf = (place: FilePlace, a: FileAsk = ask): string[] => fileMenu(a, place, env).rows.filter((r) => (r.group ?? 'do') === 'do').map((r) => r.title);
  assert.deepEqual(doOf('places'), ['Open']);
  assert.deepEqual(doOf('search'), ['Open']);
  assert.deepEqual(doOf('column'), ['Open']);
  assert.deepEqual(doOf('tab'), ['Show']);
  assert.deepEqual(doOf('tab', { ...ask, front: true }), [], 'a tab in front: Show would do nothing');
  for (const place of ['crumb', 'head', 'card', 'link'] as const) assert.deepEqual(doOf(place), [], place);
  // The rest is one list; a place leaves out only its own rule's rows.
  const places = rest(fileMenu(ask, 'places', env));
  const elsewhere = rest(fileMenu(ask, 'crumb', env));
  assert.deepEqual(elsewhere, [...places.slice(0, 7), 'Show in Places', ...places.slice(7)], 'outside Places, Show in Places joins Find');
  for (const place of ['tab', 'head', 'card', 'search'] as const) assert.deepEqual(rest(fileMenu(ask, place, env)), elsewhere, place);
  assert.deepEqual(rest(fileMenu(ask, 'column', env)), elsewhere.filter((t) => t !== 'Show in columns'), 'a column row: not Show in columns');
  assert.deepEqual(rest(fileMenu(ask, 'link', env)), elsewhere.filter((t) => !['Copy link', 'Read as…', 'Export…'].includes(t)), 'a link: its Copy address is the link; Go opens it for the rest');
});

test('every row that cannot run is left out, never drawn grey', () => {
  const base = stand().env;
  const has = (menu: FileMenu, title: string): boolean => titles(menu).includes(title);
  // Show in Places, in Places.
  assert.equal(has(fileMenu({ path: PLAN }, 'places', base), 'Show in Places'), false);
  assert.equal(has(fileMenu({ path: PLAN }, 'tab', base), 'Show in Places'), true);
  // Show in columns, on a column row.
  assert.equal(has(fileMenu({ path: PLAN }, 'column', base), 'Show in columns'), false);
  // Copy link with no document open, and from the document to itself.
  assert.equal(has(fileMenu({ path: PLAN }, 'places', stand({ front: null }).env), 'Copy link'), false);
  assert.equal(has(fileMenu({ path: NOTES }, 'places', base), 'Copy link'), false);
  // Compare without another file in front, or where it cannot run.
  assert.equal(has(fileMenu({ path: PLAN }, 'places', stand({ front: null }).env), 'Compare with notes.md'), false);
  assert.ok(!titles(fileMenu({ path: NOTES }, 'places', base)).some((t) => t.startsWith('Compare')));
  assert.ok(!titles(fileMenu({ path: PLAN }, 'places', stand({ compare: false }).env)).some((t) => t.startsWith('Compare')));
  // Keep as a tab, only on a glance tab, only on a tab.
  assert.equal(has(fileMenu({ path: PLAN }, 'tab', base), 'Keep as a tab'), false);
  assert.equal(has(fileMenu({ path: PLAN, keep: () => {} }, 'tab', base), 'Keep as a tab'), true);
  assert.equal(has(fileMenu({ path: PLAN, keep: () => {} }, 'places', base), 'Keep as a tab'), false);
  // Save, Read changes and Discard changes, only with unsaved changes.
  assert.ok(!['Save', 'Read changes', 'Discard changes'].some((t) => has(fileMenu({ path: PLAN }, 'tab', base), t)));
  assert.deepEqual(groups(fileMenu({ path: PLAN }, 'tab', stand({ unsaved: [PLAN] }).env)).find((g) => g.includes('Save')), ['Pin', 'Save', 'Read changes', 'Discard changes']);
  // Take off the list, only in Places' open-files list.
  assert.equal(has(fileMenu({ path: PLAN }, 'places', base), 'Take off the list'), false);
  assert.equal(has(fileMenu({ path: PLAN, takeOff: () => {} }, 'tab', base), 'Take off the list'), false);
  // Close rows, only on a tab.
  const close = { close: () => {}, others: () => {}, right: () => {}, reopen: () => {}, closeChord: 'Alt+W' };
  assert.deepEqual(groups(fileMenu({ path: PLAN, close }, 'tab', base)).at(-1), ['Close', 'Close others', 'Close to the right', 'Reopen the closed tab']);
  assert.equal(fileMenu({ path: PLAN, close }, 'tab', base).rows.find((r) => r.title === 'Close')?.chord, 'Alt+W');
  assert.equal(has(fileMenu({ path: PLAN, close }, 'places', base), 'Close'), false);
  assert.deepEqual(groups(fileMenu({ path: PLAN, close: { close: () => {} } }, 'tab', base)).at(-1), ['Close'], 'the others only when there are some');
  // Open with the system, never for a program; neither it nor Reveal where the system cannot be reached.
  assert.equal(has(fileMenu({ path: '/r/setup.exe' }, 'places', stand({ programs: ['/r/setup.exe'] }).env), 'Open with the system'), false);
  assert.equal(has(fileMenu({ path: '/r/setup.exe' }, 'places', stand({ programs: ['/r/setup.exe'] }).env), 'Reveal in Explorer'), true, 'a program is still revealed');
  const browser = fileMenu({ path: PLAN }, 'places', stand({ open: false, reveal: false }).env);
  assert.equal(has(browser, 'Open with the system') || has(browser, 'Reveal in Explorer'), false);
  // Two answers: Reveal stays where only Open with the system is refused.
  const shows = fileMenu({ path: PLAN }, 'places', stand({ open: false }).env);
  assert.deepEqual([has(shows, 'Open with the system'), has(shows, 'Reveal in Explorer')], [false, true]);
  // Show in the other pane, with two.
  assert.equal(has(fileMenu({ path: PLAN }, 'places', stand({ two: true }).env), 'Show in the other pane'), true);
  // A scratch document's tab: no file to copy, show, reveal or pin.
  assert.deepEqual(groups(fileMenu({ path: 'untitled:1', close: { close: () => {} } }, 'tab', base)), [['Show'], ['Open beside'], ['Close']]);
});

test('a folder: Open in columns and Search here, then the same groups without Read as', () => {
  const { env, calls } = stand();
  const menu = fileMenu({ path: '/r/data', folder: true }, 'column', env);
  assert.equal(menu.label, 'data/');
  assert.deepEqual(groups(menu), [['Open in columns', 'Search here'], ['Open with the system'], ['Copy path', 'Copy link'], ['Reveal in Explorer']]);
  assert.equal(menu.rows[0]!.chord, 'Enter');
  run(menu, 'Open in columns');
  run(menu, 'Search here');
  assert.deepEqual(calls, ['open-in-columns /r/data', 'search-here /r/data']);
});

test('an archive\'s entry: Open, Copy path in the archive, Its metadata, and nothing that needs the disk', () => {
  const { env, calls } = stand();
  const entry = 'archive-entry:3/docs/config.md';
  assert.deepEqual(groups(fileMenu({ path: entry, entry: true }, 'search', env)), [['Open'], ['Copy path in the archive'], ['Its metadata']]);
  const tab = fileMenu({ path: entry, entry: true, close: { close: () => {} } }, 'tab', env);
  assert.deepEqual(groups(tab), [['Show'], ['Copy path in the archive'], ['Its metadata'], ['Close']]);
  run(tab, 'Copy path in the archive');
  assert.deepEqual(calls, ['copy docs/config.md Copied the path']);
});

test('a file kept online: every verb that would fetch it goes, but Open, which says it fetches', () => {
  const { env } = stand();
  const menu = fileMenu({ path: '/c/cloud/report.pdf', online: true }, 'column', env);
  assert.deepEqual(groups(menu), [['Open'], ['Copy path', 'Copy link'], ['Show in Places', 'Reveal in Explorer'], ['Pin']]);
  assert.equal(menu.rows[0]!.detail, 'fetches it');
  assert.equal(fileMenu({ path: PLAN }, 'column', env).rows[0]!.detail, undefined, 'a file on the disk says nothing of it');
});

test('Open all opens one file at a time, each settled before the next starts, the first last', async () => {
  const { env } = stand();
  const log: string[] = [];
  let live = 0;
  env.open = async (p, how) => {
    assert.equal(live, 0, `${p} started while another open was still running`);
    live++;
    log.push(`open ${p}${how?.stay ? ' stay' : ''}`);
    await new Promise((r) => setTimeout(r, 5));
    live--;
  };
  const third = new Promise<void>((resolve) => {
    const open = env.open;
    env.open = async (p, how) => {
      await open(p, how);
      if (p === '/r/a.md') resolve();
    };
  });
  run(tickedMenu({ paths: ['/r/a.md', '/r/b.md', '/r/c.md'] }, 'places', env), 'Open all');
  await third;
  assert.deepEqual(log, ['open /r/b.md stay', 'open /r/c.md stay', 'open /r/a.md']);
});

test('Open all stops when the reader has asked for something else: nothing more is opened', async () => {
  const { env } = stand();
  const log: string[] = [];
  let sawC!: () => void;
  const asked = new Promise<void>((resolve) => (sawC = resolve));
  env.open = async (p, how) => {
    log.push(p);
    if (p === '/r/c.md') {
      how!.run!.stopped = true;
      sawC();
    }
  };
  run(tickedMenu({ paths: ['/r/a.md', '/r/b.md', '/r/c.md', '/r/d.md'] }, 'places', env), 'Open all');
  await asked;
  for (let i = 0; i < 10; i++) await Promise.resolve();
  assert.deepEqual(log, ['/r/b.md', '/r/c.md']);
});

test('ticked rows: the head counts them; Open all, Compare them with exactly two, Copy paths, Unpin', async () => {
  const three = ['/r/a.md', '/r/b.md', '/r/c.md'];
  const { env, calls } = stand({ pinned: ['/r/b.md'] });
  const menu = tickedMenu({ paths: three }, 'places', env);
  assert.equal(menu.label, '3 files');
  assert.deepEqual(groups(menu), [['Open all'], ['Copy paths'], ['Unpin']]);
  assert.deepEqual(groups(tickedMenu({ paths: three.slice(0, 2) }, 'places', stand().env)), [['Open all'], ['Copy paths'], ['Compare them']], 'Compare with two; Unpin only with a pin');
  run(menu, 'Open all');
  await new Promise((r) => setTimeout(r, 0));
  run(menu, 'Copy paths');
  run(menu, 'Unpin');
  assert.deepEqual(calls, ['open /r/b.md stay', 'open /r/c.md stay', 'open /r/a.md', 'copy /r/a.md\n/r/b.md\n/r/c.md Copied 3 paths', 'pin /r/b.md']);
});

test('what waits behind All actions… in a full menu: Show in columns, Copy link, Its metadata, Compare', () => {
  const { env } = stand();
  const menu = fileMenu({ path: PLAN, takeOff: () => {}, own: [{ title: 'Tick', bind: 'Space', run: () => {} }] }, 'places', env);
  assert.deepEqual(menu.rows.filter((r) => r.wait).map((r) => r.title), ['Show in columns', 'Copy link', 'Compare with notes.md', 'Its metadata']);
  const shaped = shapeMenu(menu.rows, ctx);
  assert.ok(shaped.groups.flat().length <= MENU_ROW_LIMIT, 'kept to twelve, All actions… counted');
  assert.deepEqual(shaped.waiting.map((r) => r.title), ['Copy link', 'Compare with notes.md', 'Its metadata'], 'from the end of the menu up, until it fits');
  assert.ok(shaped.groups.flat().some((r) => r.title === 'Open'), 'Do never waits');
});

test('Reveal\'s words by system, and the system read from the browser\'s platform', () => {
  assert.equal(revealWords('windows'), 'Reveal in Explorer');
  assert.equal(revealWords('mac'), 'Reveal in Finder');
  assert.equal(revealWords('linux'), 'Reveal in Files');
  assert.deepEqual(['Win32', 'MacIntel', 'Linux x86_64', ''].map(osOf), ['windows', 'mac', 'linux', 'linux']);
  for (const os of ['mac', 'linux'] as const) assert.ok(titles(fileMenu({ path: PLAN }, 'tab', stand({ os }).env)).includes(revealWords(os)));
});

test('each row runs its verb on the file it names', () => {
  const { env, calls } = stand();
  const menu = fileMenu({ path: '/r/docs/install guide.md' }, 'places', env);
  for (const t of ['Open', 'Open beside', 'Show in columns', 'Open with the system', 'Read as…', 'Copy path', 'Copy link', 'Export…', 'Reveal in Explorer', 'Compare with notes.md', 'Its metadata', 'Pin']) run(menu, t);
  const f = '/r/docs/install guide.md';
  assert.deepEqual(calls, [
    `open ${f}`, `beside ${f}`, `columns ${f}`, `hand ${f} open`, `read-as ${f}`, `copy ${f} Copied the path`,
    'copy [install guide.md](docs/install%20guide.md) Copied a link', `export ${f}`, `hand ${f} reveal`, `compare ${f} ${NOTES}`, `metadata ${f}`, `pin ${f}`,
  ]);
});

test('Copy link: the path from the open document\'s folder, in Markdown', () => {
  assert.equal(linkText('/r/notes.md', '/r/plan.md'), '[plan.md](plan.md)');
  assert.equal(linkText('/r/a/notes.md', '/r/b/c (1).md'), '[c (1).md](../b/c%20%281%29.md)');
  assert.equal(linkText('C:/Dev/notes.md', 'C:/Dev/docs/x.md'), '[x.md](docs/x.md)');
  // A `%` is the file's own, not an escape; a square bracket would end the name or the address early.
  assert.equal(linkText('/r/notes.md', '/r/100%.md'), '[100%.md](100%25.md)');
  assert.equal(linkText('/r/notes.md', '/r/100%25.md'), '[100%25.md](100%2525.md)');
  assert.equal(linkText('/r/notes.md', '/r/a [draft].md'), '[a \\[draft\\].md](a%20%5Bdraft%5D.md)');
});

test('the file commands in the Line act on the file in front, and hand-over says why it cannot', async () => {
  const { env, calls } = stand({ front: PLAN });
  const listed = fileCommands(() => env);
  assert.deepEqual(listed.map((c) => c.id), [FILE_COMMANDS.copyPath.id, FILE_COMMANDS.reveal.id, FILE_COMMANDS.openInSystem.id]);
  const c = { closePalette: () => calls.push('closed') } as unknown as AppContext;
  for (const cmd of listed) {
    assert.equal(cmd.when(c), true, cmd.id);
    await cmd.run(c);
  }
  assert.deepEqual(calls, ['closed', `copy ${PLAN} Copied the path`, 'closed', `hand ${PLAN} reveal`, 'closed', `hand ${PLAN} open`]);
  assert.equal(fileCommands(() => stand({ front: null }).env)[0]!.when(c), false, 'nothing in front: nothing to copy');
  const said: string[] = [];
  const asked: string[] = [];
  const shell = { can: { openFiles: true, reveal: true }, openInSystem: async (p: string, how: string) => void asked.push(`${how} ${p}`), markOpened: async (p: string) => {
    asked.push(`mark ${p}`);
    return p;
  } };
  await handOver(shell, '/r/setup.exe', 'open', () => {}, { program: true, asked: true });
  await handOver(shell, PLAN, 'reveal', () => {}, { asked: true });
  assert.deepEqual(asked, [`mark ${PLAN}`, `reveal ${PLAN}`], 'a program is never started');
  // Each answer is read at the press, so one that turned to no since the row was drawn refuses it before the file is marked.
  shell.can.openFiles = false;
  await handOver(shell, PLAN, 'open', (t, k) => said.push(`${k}: ${t}`), { asked: true });
  await handOver(shell, PLAN, 'reveal', (t, k) => said.push(`${k}: ${t}`));
  assert.deepEqual(asked.slice(2), [`reveal ${PLAN}`], 'Reveal still works');
  shell.can.reveal = false;
  await handOver(shell, PLAN, 'reveal', (t, k) => said.push(`${k}: ${t}`));
  assert.equal(asked.length, 3);
  assert.deepEqual(said, ['refused: Marxy does not open files in other programs here · plan.md was not opened', 'refused: Marxy cannot show a file in its folder here · plan.md was not shown']);
});
