// The memory shell's `computer()`: the made-up computers the browser tests draw, and the same shape the desktop returns.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createMemoryShell } from './memory.ts';
import { computers } from '../../test/support/computers.mjs';

const KINDS = ['local', 'removable', 'network', 'disc'];

test('a fresh memory shell is one computer with one volume', async () => {
  const c = await createMemoryShell({}).computer();
  assert.equal(c.volumes.length, 1);
  assert.equal(c.volumes[0]?.path, '/');
});

test('each made-up computer comes back as set, startup volume first, with sane sizes and kinds', async () => {
  for (const [name, computer] of Object.entries(computers)) {
    const shell = createMemoryShell({});
    shell.setComputer(computer);
    const got = await shell.computer();
    assert.deepEqual(got, computer, name);
    assert.ok(got.home?.startsWith('/') || /^[A-Z]:\//.test(got.home ?? ''), `${name}: home is absolute`);
    for (const v of got.volumes) {
      assert.ok(KINDS.includes(v.kind), `${name}: ${v.label} kind`);
      assert.ok(v.free <= v.total, `${name}: ${v.label} fits`);
      assert.ok(/^([A-Z]:)?\//.test(v.path), `${name}: ${v.label} root is absolute`);
    }
    assert.equal(new Set(got.volumes.map((v) => v.path)).size, got.volumes.length, `${name}: roots are distinct`);
  }
});

test('the three computers differ the way their systems do', () => {
  const kinds = (c: { volumes: readonly { kind: string }[] }) => new Set(c.volumes.map((v) => v.kind));
  assert.ok(computers.windowsDesk.volumes.every((v) => /^[A-Z]:\/$/.test(v.path)), 'drive letters');
  assert.ok(computers.macLaptop.volumes.slice(1).every((v) => v.path.startsWith('/Volumes/')), 'under /Volumes');
  assert.ok(computers.linuxHandheld.volumes.some((v) => v.path.startsWith('/run/media/')), 'the card');
  for (const c of Object.values(computers)) assert.ok(kinds(c).has('local') && kinds(c).size >= 2);
});

test('computer() is recorded as a call and a browsed volume root is a folder like any other', async () => {
  const shell = createMemoryShell({ '/Volumes/Backup/a.md': new Uint8Array() }, { scoped: true });
  shell.setComputer(computers.macLaptop);
  await shell.computer();
  assert.ok(shell.calls.some((c) => c.method === 'computer'));
  await shell.markBrowsed('/Volumes/Backup');
  assert.deepEqual((await shell.browseDir('/Volumes/Backup')).entries.map((e) => e.name), ['a.md']);
});
