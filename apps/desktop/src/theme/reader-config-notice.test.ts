// A config.toml that cannot be read says so; one that is not there says nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readReaderConfig, saysLockdown, takeConfigNotices } from './reader-config.ts';

const enc = new TextEncoder();
const shellFor = (read: () => Promise<Uint8Array>) => ({
  can: { ownFolder: true },
  configPaths: async () => ({ config: '/c/config.toml', data: '/d' }),
  readFile: read,
});

test('a config.toml that cannot be read is reported with the reason, and the defaults stand', async () => {
  const config = await readReaderConfig(
    shellFor(async () => {
      throw { code: 'io', message: '/c/config.toml: Access is denied. (os error 5)', path: '/c/config.toml' };
    }),
  );
  assert.equal(config.size, 20);
  const notices = takeConfigNotices();
  assert.equal(notices.length, 1);
  assert.match(notices[0]!, /config\.toml could not be read \(Access is denied\)/);
  assert.match(notices[0]!, /default/);
  assert.doesNotMatch(notices[0]!, /os error|\/c\/config/);
});

test('a config.toml that is not valid TOML is reported with the parser\'s reason', async () => {
  const config = await readReaderConfig(shellFor(async () => enc.encode('size = \n[[')));
  assert.equal(config.size, 20);
  const notices = takeConfigNotices();
  assert.equal(notices.length, 1);
  assert.match(notices[0]!, /config\.toml is not valid TOML \(.+\)/);
});

test('a missing config.toml says nothing', async () => {
  await readReaderConfig(
    shellFor(async () => {
      throw Object.assign(new Error('not found: /c/config.toml'), { code: 'not-found' });
    }),
  );
  assert.deepEqual(takeConfigNotices(), []);
});

test('a readable config.toml says nothing', async () => {
  await readReaderConfig(shellFor(async () => enc.encode('size = 22\n')));
  assert.deepEqual(takeConfigNotices(), []);
});

test('where Lockdown is on because config.toml cannot be read, the notice does not say every setting is at its default', async () => {
  await readReaderConfig(shellFor(async () => enc.encode('size = \n[[')));
  const [text] = takeConfigNotices();
  assert.match(saysLockdown(text!), /every setting is at its default, but for Lockdown, which is on · fix the file/);
});

test('each value a key does not take is told once, with the one in force; a name inside a list is Settings\' to list', async () => {
  await readReaderConfig(shellFor(async () => enc.encode('size = 12\nmeasure = 20\ntheme = 5\nchrome_size = 40\ntypeset = "no"\nrail = ["places", "gone"]\n')));
  assert.deepEqual(takeConfigNotices(), [
    'theme was invalid; using ink',
    'size 12 is outside 15–50 px; using 15',
    'chrome_size 40 is outside 11–26 px; using 26',
    'measure 20 is outside 45–80 characters; using 45',
    'typeset was invalid; using true',
  ]);
  assert.deepEqual(takeConfigNotices(), []);
});
