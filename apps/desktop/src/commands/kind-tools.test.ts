// The changelog's Copy release notes over a store that has not parsed: asking whether it is offered makes no parse, and
// running it reads the store's own, once.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCount } from '@marxy/core';
import { openDocumentStore } from '../document/store.ts';
import { setAppHandle } from './app-handle.ts';
import { kindToolCommands } from './kind-tools.ts';

test('Copy release notes on a lazy store: offered without a parse, run on the store\'s one parse', async () => {
  const text = '# Changelog\n\n## 2.0.0\n\n- new\n\n## 1.0.0\n\n- old\n';
  const store = openDocumentStore({ writeFileAtomic: async () => {} }, '/t/CHANGELOG.md', new TextEncoder().encode(text), undefined, { lazy: true });
  setAppHandle({ panes: () => ({ focused: { kind: () => 'changelog', view: { store: () => store } } }), foldSourceOf: async () => {} } as never);
  const command = kindToolCommands().find((c) => c.id === 'changelog.copy-release-notes')!;
  const at = parseCount();
  assert.equal(command.when!({} as never), true);
  assert.equal(command.unavailable!({} as never), null);
  assert.equal(store.parsed(), false);
  assert.equal(parseCount(), at, 'asking made no parse');
  const copied: string[] = [];
  const notices: string[] = [];
  const ctx = {
    shell: { clipboardWriteItem: async (reps: { bytes: Uint8Array }[]) => void copied.push(new TextDecoder().decode(reps[0]!.bytes)) },
    closePalette: () => {},
    showNotice: (n: string) => void notices.push(n),
  };
  await command.run(ctx as never);
  assert.deepEqual(copied, ['## 2.0.0\n\n- new\n\n'], notices.join(' | '));
  await command.run(ctx as never);
  assert.equal(parseCount() - at, 1, 'one parse, the store\'s, however often it runs');
});
