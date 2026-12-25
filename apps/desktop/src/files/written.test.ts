// Marxy's own writes are said once they are on the disk, and a refused one is not.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { sayingWrites } from './written.ts';

test('each write is said after it is done, with its path; a refused one says nothing; one that stopped listening hears no more', async () => {
  const disk: string[] = [];
  const heard: string[] = [];
  const shell = sayingWrites({
    writeFileAtomic: async (path) => void disk.push(path),
    writeFileNew: async (path) => {
      if (path === '/r/taken.md') throw Object.assign(new Error('taken'), { code: 'exists' });
      disk.push(path);
    },
  });
  const off = shell.onWritten((path) => heard.push(`${path} ${disk.includes(path)}`));
  await shell.writeFileAtomic('/r/a.md', new Uint8Array());
  await shell.writeFileNew('/r/b.md', new Uint8Array());
  await assert.rejects(shell.writeFileNew('/r/taken.md', new Uint8Array()), { code: 'exists' });
  assert.deepEqual(heard, ['/r/a.md true', '/r/b.md true']);
  off();
  await shell.writeFileAtomic('/r/c.md', new Uint8Array());
  assert.equal(heard.length, 2);
});
