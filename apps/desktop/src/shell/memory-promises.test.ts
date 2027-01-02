// The shell that lives in memory, held to what every shell promises (test/support/shell-promises.ts). Another program at work on its
// disk is the harness's own `plant` and `remove`, each followed by the event a real watch would have seen: this shell's
// watches hear what they are told of.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import type { ShellCan } from '@marxy/shell-api';
import { createMemoryShell, type MemoryShell } from './memory.ts';
import { keeps, LOCKDOWN, PROMISES, type Elsewhere, type SuiteHost } from '../../test/support/shell-promises.ts';

function host(can?: Partial<ShellCan>): SuiteHost & { readonly shell: MemoryShell } {
  const shell = createMemoryShell({}, { scoped: true, can });
  const folder = '/home/ada/scratch';
  // A folder on this disk is one a file has lain in.
  shell.plant(`${folder}/.keep`, new Uint8Array());
  shell.remove(`${folder}/.keep`);
  const elsewhere: Elsewhere = {
    async write(path, bytes) {
      const kind = shell.hasFile(path) ? 'modified' : 'created';
      shell.plant(path, bytes);
      shell.emit([{ kind, path }]);
    },
    async remove(path) {
      shell.remove(path);
      shell.emit([{ kind: 'removed', path }]);
    },
    async rename(from, to) {
      if (!shell.hasFile(from)) {
        for (const name of shell.namesIn(from)) await elsewhere.rename(`${from}/${name}`, `${to}/${name}`);
        return;
      }
      shell.plant(to, shell.bytesAt(from)!);
      shell.remove(from);
      shell.emit([{ kind: 'renamed', path: from, to }]);
    },
    read: async (path) => shell.bytesAt(path),
    names: async (dir) => shell.namesIn(dir),
    async link(path, target) {
      if (shell.hasFile(target) || !shell.namesIn(target).length) shell.symlink(path, target);
      else shell.link(path, target);
      return true;
    },
  };
  return { shell, folder, own: '/data', elsewhere };
}

for (const promised of PROMISES) {
  test(promised.name, async (t) => {
    const why = await keeps(promised, host());
    if (why) t.diagnostic(why);
  });
}

// The browser build's own record says yes to most; here one says no to everything, from the start and while it runs.
const NOTHING: ShellCan = {
  files: 'granted', ownFolder: false, watch: false, pick: false, openLinks: false, openFiles: false, reveal: false,
  runPrograms: false, readHistory: false, fetchImages: false, drawHtml: false, runPages: false, menuBar: false,
};
test(LOCKDOWN.name, async () => {
  const locked = host();
  assert.equal(await keeps(LOCKDOWN, locked), undefined);
  assert.deepEqual(heard(locked.shell).filter((m) => ASKED.includes(m)), ['fetchRemoteImage', 'historyLog', 'historyRead', 'openDialog', 'openExternal', 'openInSystem', 'revealInExternalEditor', 'runCommand', 'runPage']);
});

test('a shell in Lockdown from the start says why', () => {
  for (const why of ['set', 'unreadable'] as const) {
    const shell = createMemoryShell({}, { lockdown: why });
    assert.equal(shell.lockdown.why, why);
    assert.equal(shell.can.openLinks, false);
    assert.equal(shell.can.ownFolder, true);
  }
});

const refusals = PROMISES.find((p) => p.name.startsWith('what the record says'))!;
/** Each call the shell heard, once, but the harness's own: what the case must have asked for the test to say anything. */
const heard = (shell: MemoryShell): string[] => [...new Set(shell.calls.map((c) => c.method).filter((m) => m !== 'remove'))].sort();
const ASKED = ['computer', 'configPaths', 'fetchRemoteImage', 'historyLog', 'historyRead', 'openDialog', 'openExternal', 'openInSystem', 'revealInExternalEditor', 'runCommand', 'runPage', 'watch'];

test('a shell that can do nothing refuses every call its record speaks for', async () => {
  const none = host(NOTHING);
  assert.equal(await keeps(refusals, none), undefined);
  assert.deepEqual(heard(none.shell), ASKED);
});

test('an answer that turns to no while the shell runs is refused from then on, by the record it had all along', async () => {
  const later = host();
  const { can } = later.shell;
  later.shell.allow(NOTHING);
  assert.equal(later.shell.can, can);
  assert.equal(await keeps(refusals, later), undefined);
  assert.deepEqual(heard(later.shell), ASKED);
});

test('each answer refuses its own calls alone: a file is still shown in its folder where none is opened elsewhere', async () => {
  const { shell } = host({ openFiles: false, reveal: true, runPrograms: true, openLinks: false });
  const refused = (e: { code?: string }): boolean => e.code === 'unsupported';
  await assert.rejects(shell.openInSystem('/home/ada/scratch/a.md', 'open'), refused);
  await shell.openInSystem('/home/ada/scratch/a.md', 'reveal');
  await assert.rejects(shell.openExternal('https://example.org/'), refused);
  assert.equal((await shell.runCommand('any', new Uint8Array([0x61]), null)).status, 0);
});
