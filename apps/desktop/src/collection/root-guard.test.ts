import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { judgeRoot, type RootNamer } from './root-guard.ts';

const OWN = ['C:/Users/ada/AppData/Roaming/Marxy', 'C:/Users/ada/AppData/Local/Marxy'];

/** A shell that names (canonically, as the real one does: `Marxy.` comes back `Marxy`) only what lies under `C:` (as the desktop shell's scope would) and refuses a share or device path. */
const shell: RootNamer = {
  async realPath(path) {
    if (/^(\\\\|\/\/)/.test(path)) throw Object.assign(new Error(`${path} is outside`), { code: 'outside' });
    if (!/^[A-Za-z]:[\\/]/.test(path)) throw Object.assign(new Error('invalid'), { code: 'invalid' });
    // As Windows names a folder: one separator, no trailing dot or space on a part, `.` and `..` taken, the stored case.
    const parts: string[] = [];
    for (const raw of path.replace(/\\/g, '/').split('/').slice(1)) {
      const part = raw.replace(/[. ]+$/, '');
      if (raw === '..') parts.pop();
      else if (part !== '' && raw !== '.') parts.push(part);
    }
    return `${path.slice(0, 2)}/${parts.join('/')}`.replace(/\/$/, '');
  },
};

test('Marxy’s own folder is refused in every spelling the shell names', async () => {
  for (const hostile of [
    'C:/Users/ada/AppData/Roaming/Marxy',
    'c:/users/ada/appdata/roaming/marxy',
    'C:\\Users\\ada\\AppData\\Roaming\\Marxy\\',
    'C:/Users/ada/AppData/Roaming/Marxy.',
    'C:/Users/ada/AppData/Roaming/Marxy ',
    'C:/Users/ada/AppData/Roaming\\Marxy',
    'C:/Users/ada/AppData/Roaming/Marxy/../Marxy',
    'C:/Users/ada/AppData/Roaming/./Marxy',
    'C:/Users/ada/AppData',
    'c:/USERS/ADA/',
  ]) assert.deepEqual(await judgeRoot(shell, hostile, OWN), { ok: false, why: 'own' }, hostile);
});

test('a path the shell will not name is refused, never judged by its spelling', async () => {
  for (const hostile of ['\\\\.\\C:\\Users\\ada\\AppData\\Roaming\\Marxy', '\\\\localhost\\C$\\Users\\ada\\AppData\\Roaming\\Marxy', '\\\\?\\C:\\Users\\ada\\AppData\\Roaming\\Marxy', 'relative/Marxy']) {
    const v = await judgeRoot(shell, hostile, OWN);
    assert.equal(v.ok, false, hostile);
    assert.equal(v.ok === false && v.why, 'unnamed', hostile);
  }
});

test('an unrelated folder or a sibling of the own folder is added, under the name the shell gave', async () => {
  for (const fine of ['C:/Users/ada/Notes', 'C:/Users/ada/AppData/Roaming/Marxy2', 'D:/Users/ada/AppData/Roaming/Marxy']) {
    assert.deepEqual(await judgeRoot(shell, fine, OWN), { ok: true, root: fine });
  }
});
