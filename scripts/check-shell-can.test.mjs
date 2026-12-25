// check-shell-can counts where the app looks whether the shell has a call instead of reading its record, and fails only on growth.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { grown, looksIn, measure, membersIn } from './check-shell-can.mjs';

const shell = `export interface Shell { readonly can: ShellCan; watch(root: string): void; stat(p: string): void }
export interface Other { nothing?(): void }`;
const appShell = `export type AppShell = Pick<Shell, 'watch'> & { runIt?(id: string): void; readonly name: string };`;
const members = new Map([...membersIn(shell, 'Shell'), ...membersIn(appShell, 'AppShell')]);
const looks = (text) => looksIn(text, 'a.ts', members).map((l) => l.member);

test('the members are those of the two types, with which are optional', () => {
  assert.deepEqual([...members], [['can', false], ['watch', false], ['stat', false], ['runIt', true], ['name', false]]);
});

test('each way of asking whether a call is there is a look', () => {
  for (const text of [
    'if (!shell.watch) return;',
    'if (shell.watch) go();',
    'const x = handle.shell.watch ? 1 : 2;',
    'const x = shell.watch !== undefined;',
    'const x = undefined === shell.watch;',
    `const x = typeof shell.watch === 'function';`,
    'const f = shell.watch ?? other;',
    'const x = ready && deps.shell?.watch && more;',
    'void shell.watch?.(root);',
    'const f = shell.watch?.bind(shell);',
    'void shell.watch!(root);',
    'const s = handle.shell; if (!s.watch) return;',
    `if ('watch' in shell) go();`,
  ]) assert.deepEqual(looks(text), ['watch'], text);
});

test('a call, a call handed on and a read of the record are none, nor is a look at something that is no shell', () => {
  for (const text of [
    'await shell.watch(root);',
    'const deps = { watch: shell.watch };',
    'if (!shell.can.watch) return;',
    'const x = handle?.shell.can.watch && ready;',
    'if (await shell.stat(path)) go();',
    'if (options.watch) go();',
    '// if (!shell.watch) return;',
    `const s = 'if (!shell.watch) return;';`,
  ]) assert.deepEqual(looks(text), [], text);
});

test('a call taken out of the shell first is still looked for', () => {
  assert.deepEqual(looks('const { watch, stat } = ctx.shell; if (!watch || !stat) return;'), ['watch', 'stat']);
  assert.deepEqual(looks('const { watch: follow } = shell; if (follow) follow(root);'), ['follow']);
  assert.deepEqual(looks('const run = shell?.runIt; if (!run) return;'), ['run']);
  assert.deepEqual(looks('const { watch } = options; if (watch) go();'), []);
});

test('the counts are per folder, and only growth is reported', () => {
  const at = (path, text) => ({ path: `apps/desktop/src/${path}`, text });
  const now = measure([at('left/a.ts', 'if (shell.watch) go();\nshell.runIt?.(id);'), at('app.ts', 'if (!shell.runIt) stop();'), at('find/b.ts', 'shell.watch(root);')], { shell, appShell });
  assert.deepEqual(now.looks, { '.': 1, left: 2 });
  assert.equal(now.optional, 1);
  assert.deepEqual(now.places, ['apps/desktop/src/left/a.ts:1 watch', 'apps/desktop/src/left/a.ts:2 runIt', 'apps/desktop/src/app.ts:1 runIt']);
  assert.deepEqual(grown(now, { looks: { '.': 1, left: 3 }, optional: 4 }), []);
  assert.deepEqual(grown(now, { looks: { left: 1 }, optional: 0 }), ['. 1 (recorded 0)', 'left 2 (recorded 1)', 'optional members of AppShell 1 (recorded 0)']);
});
