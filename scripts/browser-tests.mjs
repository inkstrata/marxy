// Runs desktop browser test files with one Vite dev server, one set of production builds and one WebKit,
// started once and shared by every file. Usage: node scripts/browser-tests.mjs [--jobs n] [--reruns n] <test/file.test.mjs>...
// (paths relative to apps/desktop). A file run by itself with `node --test` still starts its own.
//
// `--reruns n` (default 0): when a few files are red (at most three), run them again alone, one at a time, up to n
// times; if they pass, the run passes and says which files were flaky (a warning on GitHub Actions).
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { failingFiles, RERUN_MAX_FILES } from './verify.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const desktop = join(root, 'apps', 'desktop');
const support = (name) => pathToFileURL(join(desktop, 'test', 'support', name)).href;

const args = process.argv.slice(2);
let jobs = 1;
let reruns = 0;
const files = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--jobs') jobs = Number(args[++i]);
  else if (args[i] === '--reruns') reruns = Number(args[++i]);
  else files.push(args[i]);
}
if (!files.length || !(jobs >= 1) || !(Number.isInteger(reruns) && reruns >= 0)) {
  console.error('usage: node scripts/browser-tests.mjs [--jobs n] [--reruns n] <test/file.test.mjs>...');
  process.exit(2);
}

// A run killed hard leaves its builds behind; clear the ones nobody can still be using.
for (const name of readdirSync(tmpdir())) {
  if (!name.startsWith('marxy-browser-tests-')) continue;
  const dir = join(tmpdir(), name);
  try {
    if (Date.now() - statSync(dir).mtimeMs > 3600_000) rmSync(dir, { recursive: true, force: true });
  } catch {}
}

const cache = mkdtempSync(join(tmpdir(), 'marxy-browser-tests-'));
// Only values this runner sets reach the files, never ones inherited from the caller's shell.
delete process.env.MARXY_BROWSER_WS;
delete process.env.MARXY_HARNESS_URL;
const env = { ...process.env, MARXY_BUILD_CACHE: cache };
let browserServer;
let twoPane;
let child;
const stop = async () => {
  await browserServer?.close().catch(() => {});
  await Promise.resolve(twoPane?.closeHarness?.()).catch(() => {});
  rmSync(cache, { recursive: true, force: true });
};

for (const signal of ['SIGINT', 'SIGTERM', 'SIGBREAK']) {
  process.on(signal, () => {
    child?.kill();
    stop().finally(() => process.exit(130));
  });
}

try {
  const { webkit } = await import('playwright');
  // Without WebKit installed the files skip themselves, as they do alone.
  if (existsSync(webkit.executablePath())) {
    browserServer = await webkit.launchServer({ headless: process.env.MARXY_BROWSER_HEADED !== '1' });
    env.MARXY_BROWSER_WS = browserServer.wsEndpoint();
  }
  twoPane = await import(support('two-pane.mjs'));
  env.MARXY_HARNESS_URL = await twoPane.harnessBase();

  // The output is passed through as it comes and kept, so the red files can be read from it.
  const run = (list, concurrency) =>
    new Promise((done) => {
      const chunks = [];
      child = spawn(
        process.execPath,
        ['--test', '--experimental-strip-types', `--test-concurrency=${concurrency}`, '--import', support('shared-browser.mjs'), ...list],
        { cwd: desktop, env, stdio: ['inherit', 'pipe', 'pipe'] },
      );
      child.stdout.on('data', (d) => {
        chunks.push(d);
        process.stdout.write(d);
      });
      child.stderr.on('data', (d) => {
        chunks.push(d);
        process.stderr.write(d);
      });
      const result = (c) => ({ code: c ?? 1, text: Buffer.concat(chunks).toString('utf8') });
      // 'close' comes once the pipes have drained, so the red files are all in the text; a process the tests left
      // holding a pipe must not hang the run, so 'exit' settles it a little later if 'close' has not.
      child.on('close', (c) => done(result(c)));
      child.on('exit', (c) => setTimeout(() => done(result(c)), 5000).unref());
    });
  let { code, text } = await run(files, jobs);
  const red = code === 0 ? [] : failingFiles(text);
  if (reruns > 0 && red.length > 0 && red.length <= RERUN_MAX_FILES) {
    for (let n = 1; n <= reruns && code !== 0; n++) {
      console.log(`\nbrowser-tests: ${red.join(' ')} red; run ${n} of ${reruns} alone\n`);
      ({ code } = await run(red, 1));
    }
    if (code === 0) {
      console.log(`\nbrowser-tests: flaky, red in the run and green alone: ${red.join(' ')}`);
      if (process.env.GITHUB_ACTIONS === 'true') console.log(`::warning title=Flaky browser test file::${red.join(' ')} failed in the run and passed alone`);
    }
  }
  await stop();
  process.exit(code);
} catch (err) {
  console.error(err);
  await stop();
  process.exit(1);
}
