// *Show as* follows a renamed file: kinds.json is rewritten under the new path, folded as it keeps every path.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { kindsMoved } from './kind.ts';
import { createMemoryShell } from '../shell/memory.ts';

const dec = (b: Uint8Array): { kinds: Record<string, string> } => JSON.parse(new TextDecoder().decode(b));
const file = (kinds: Record<string, string>): Uint8Array => new TextEncoder().encode(`${JSON.stringify({ version: 1, kinds })}\n`);

test('the kind chosen for a file is chosen for it under its new path; a folder takes those under it', async () => {
  const shell = createMemoryShell({ '/data/kinds.json': file({ '/r/a.md': 'log', '/r/d/x.txt': 'article', '/r/keep.md': 'code' }) });
  const told: unknown[] = [];
  const holder = kindsMoved(shell as never, { setKinds: (k) => void told.push(k) });
  await holder({ from: '/r/A.md', to: '/r/b.md', folder: false });
  assert.deepEqual(dec(await shell.readFile('/data/kinds.json')).kinds, { '/r/b.md': 'log', '/r/d/x.txt': 'article', '/r/keep.md': 'code' });
  await holder({ from: '/r/D', to: '/r/E', folder: true });
  assert.deepEqual(dec(await shell.readFile('/data/kinds.json')).kinds, { '/r/b.md': 'log', '/r/e/x.txt': 'article', '/r/keep.md': 'code' });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(told.length, 2);
});

test('a rename that changes only the case writes nothing, and a missing kinds.json is left missing', async () => {
  const shell = createMemoryShell({ '/data/kinds.json': file({ '/r/a.md': 'log' }) });
  const holder = kindsMoved(shell as never, { setKinds: () => {} });
  const writes = () => shell.calls.filter((c) => c.method === 'writeFileAtomic').length;
  await holder({ from: '/r/a.md', to: '/r/A.md', folder: false });
  assert.equal(writes(), 0);
  const bare = createMemoryShell({});
  await kindsMoved(bare as never, { setKinds: () => {} })({ from: '/r/a.md', to: '/r/b.md', folder: false });
  assert.equal(bare.calls.filter((c) => c.method === 'writeFileAtomic').length, 0);
});
