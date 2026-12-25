// The shell that lives in memory, held to what every shell promises (test/support/shell-promises.ts). Another program at work on its
// disk is the harness's own `plant` and `remove`, each followed by the event a real watch would have seen: this shell's
// watches hear what they are told of.
import { test } from 'node:test';
import { createMemoryShell } from './memory.ts';
import { keeps, PROMISES, type Elsewhere, type SuiteHost } from '../../test/support/shell-promises.ts';

function host(): SuiteHost {
  const shell = createMemoryShell({}, { scoped: true });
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
