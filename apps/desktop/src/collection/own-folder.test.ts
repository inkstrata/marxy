import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { holdsOwnFolder } from './own-folder.ts';

const OWN_WIN = ['C:/Users/ada/AppData/Roaming/Marxy', 'C:/Users/ada/AppData/Local/Marxy'];
const OWN_POSIX = ['/home/ada/.config/marxy', '/home/ada/.local/share/marxy'];

test('Marxy’s own folder is refused in every spelling Windows takes for it', () => {
  for (const hostile of [
    'C:/Users/ada/AppData/Roaming/Marxy',
    'c:/users/ada/appdata/roaming/marxy',
    'C:\\Users\\ada\\AppData\\Roaming\\Marxy',
    'C:\\Users\\ada\\AppData\\Roaming\\Marxy\\',
    'C:/Users/ada/AppData/Roaming/Marxy.',
    'C:/Users/ada/AppData/Roaming/Marxy ',
    'C:/Users/ada/AppData/Roaming/Marxy. .',
    'C:/Users/ada/AppData/Roaming\\Marxy',
    'C:/Users/ada/AppData/Roaming/Marxy/../Marxy',
    'C:/Users/ada/AppData/Roaming/./Marxy',
    'C:/Users/ada/AppData/Roaming/Marxy/Sub/..',
    '\\\\?\\C:\\Users\\ada\\AppData\\Roaming\\Marxy',
    // A folder that holds it is refused too.
    'C:/Users/ada/AppData',
    'c:/USERS/ADA/',
  ]) assert.ok(holdsOwnFolder(hostile, OWN_WIN), hostile);
});

test('a sibling or an unrelated folder is not taken for it', () => {
  for (const fine of ['C:/Users/ada/AppData/Roaming/Marxy2', 'C:/Users/ada/Notes', 'C:/Users/ada/AppData/Roaming/Marx', 'D:/Users/ada/AppData/Roaming/Marxy'])
    assert.ok(!holdsOwnFolder(fine, OWN_WIN), fine);
});

test('elsewhere a name is exact (a different case is another folder), and `..` is still resolved', () => {
  assert.ok(holdsOwnFolder('/home/ada/.config/marxy', OWN_POSIX));
  assert.ok(holdsOwnFolder('/home/ada/.config/marxy/x/..', OWN_POSIX));
  assert.ok(holdsOwnFolder('/home/ada/.config/../.config/marxy', OWN_POSIX));
  assert.ok(holdsOwnFolder('/home/ada', OWN_POSIX));
  assert.ok(!holdsOwnFolder('/home/ada/.config/Marxy', OWN_POSIX));
  assert.ok(!holdsOwnFolder('/home/ada/.config/marxy2', OWN_POSIX));
});
