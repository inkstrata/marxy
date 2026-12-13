import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { volumeRoot } from './computer-paths.ts';

test('a drive root keeps its slash and a backslash in a Unix name is left alone', () => {
  assert.equal(volumeRoot('C:\\'), 'C:/');
  assert.equal(volumeRoot('/'), '/');
  assert.equal(volumeRoot('/mnt/a b\\c'), '/mnt/a b\\c');
  assert.equal(volumeRoot('/Volumes/Back\\up'), '/Volumes/Back\\up');
});
