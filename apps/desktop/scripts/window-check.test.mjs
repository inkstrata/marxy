// The parts of check:tauri off Windows that need no window: the keys it asks macOS for, and that no release has its way in.
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CASES, Marxy } from './window-check.mjs';
import { keyOf } from './window-mac.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('a chord is one key on a US keyboard, with the character it makes and what is held', () => {
  const held = { command: false, option: false, shift: false };
  assert.deepEqual(keyOf('j'), { ...held, code: 38, text: 'j' });
  assert.deepEqual(keyOf('#'), { ...held, code: 20, text: '#', shift: true });
  assert.deepEqual(keyOf('Mod+3'), { ...held, code: 20, text: '3', command: true });
  assert.deepEqual(keyOf('Mod+Shift+\\'), { ...held, code: 42, text: '|', command: true, shift: true });
  assert.deepEqual(keyOf('Mod+Alt+n'), { ...held, code: 45, text: 'n', command: true, option: true });
  assert.equal(keyOf('Escape').code, 53);
  assert.throws(() => keyOf('é'), /no key makes "é"/);
});

test('every key the cases type or press is one macOS can be asked for', () => {
  const source = read('window-check.mjs');
  const pressed = [...source.matchAll(/\.press\('([^']+)'\)/g)].map((m) => m[1].replaceAll('\\\\', '\\'));
  const typed = [...source.matchAll(/\.(?:type|write)\('([^']+)'/g)].flatMap((m) => [...m[1]]);
  assert.ok(pressed.length > 8 && typed.length > 20);
  for (const key of [...pressed, ...typed]) assert.doesNotThrow(() => keyOf(key), key);
  assert.equal(new Set(CASES.map(([name]) => name)).size, CASES.length, 'two cases have one name');
});

test('the way into the window is in no release: its feature stops one, and only the check builds with it', () => {
  const main = read('../src-tauri/src/main.rs');
  assert.match(main, /#\[cfg\(all\(feature = "window-check", not\(debug_assertions\)\)\)\]\s*compile_error!/);
  assert.match(main, /#\[cfg\(all\(feature = "window-check", target_os = "macos"\)\)\]\s*mod window_check;/);
  const manifest = read('../src-tauri/Cargo.toml');
  assert.doesNotMatch(manifest, /^default\s*=/m, 'a default feature could bring it in');
  const configs = readdirSync(new URL('../src-tauri/', import.meta.url)).filter((f) => /^tauri\..*conf\.json$/.test(f));
  assert.ok(configs.length > 1, 'and the platforms\' own configurations');
  const builds = ['../package.json', '../../../package.json', ...configs.map((f) => `../src-tauri/${f}`), ...readdirSync(new URL('../../../.github/workflows/', import.meta.url)).map((f) => `../../../.github/workflows/${f}`)];
  for (const path of builds) assert.doesNotMatch(read(path), /--features|--all-features|window-check\b(?!\.)/, `${fileURLToPath(new URL(path, import.meta.url))} builds with a feature`);
});

test('a second launch may crash as it ends once in a run: a second one is a fault', { skip: process.platform !== 'linux' && 'only X11 does it' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'marxy-second-'));
  try {
    const exe = join(dir, 'app');
    writeFileSync(exe, '#!/bin/sh\nkill -SEGV $$\n', { mode: 0o755 });
    const said = [];
    const marxy = new Marxy({}, exe, {}, {}, (line) => said.push(line));
    await marxy.hand('/a/one.md');
    assert.deepEqual(said, ['NOTE  the second launch for one.md crashed as it ended']);
    await assert.rejects(marxy.hand('/a/two.md'), /ended with SIGSEGV/);
    assert.equal(said.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
