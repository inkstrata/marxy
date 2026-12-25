import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createMemoryShell } from './memory.ts';
import { pathsOnce } from './paths-once.ts';

test('the paths are asked for once, and a shell that has since said it has no folder refuses for itself', async () => {
  const shell = createMemoryShell({});
  const paths = pathsOnce(shell);
  assert.equal(await paths(), await paths());
  assert.equal(shell.calls.filter((c) => c.method === 'configPaths').length, 1);
  shell.allow({ ownFolder: false });
  await assert.rejects(paths(), { code: 'unsupported' }, 'the answer from before is not handed out');
});
