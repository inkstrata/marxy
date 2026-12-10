// The nightly browser run: how files are grouped, how red files are read from a log, and how a rerun is judged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classify, loadWarnings, parseArgs, parseRedFiles, redLines, rerun, splitGroups, timingFiles } from './browser-nightly.mjs';
import { allBrowserTests } from './verify.mjs';

test('loadWarnings: one Actions warning per load file, none for a real one, so a green night still shows its load reds', () => {
  const reds = [
    { file: 'test/block-cache.test.mjs', group: 'suite', class: 'load', passes: 3, runs: 3 },
    { file: 'test/window.test.mjs', group: 'suite', class: 'real', passes: 0, runs: 3 },
    { file: 'test/compare.test.mjs', group: 'timing', class: 'load', passes: 3, runs: 3 },
  ];
  assert.deepEqual(loadWarnings(reds), [
    '::warning title=Load red in browser-nightly::test/block-cache.test.mjs failed in the suite run and passed 3 of 3 alone',
    '::warning title=Load red in browser-nightly::test/compare.test.mjs failed in the timing run and passed 3 of 3 alone',
  ]);
  assert.deepEqual(loadWarnings([]), []);
});

test('the workflow uploads the logs and red-files.txt on a green night too', () => {
  const wf = readFileSync(join(ROOT, '.github/workflows/browser-nightly.yml'), 'utf8');
  assert.match(wf, /node scripts\/browser-nightly\.mjs/);
  assert.match(wf, /- uses: actions\/upload-artifact@v4\n\s+if: always\(\)\n\s+with:\n\s+name: browser-nightly-logs/);
});

const ROOT = fileURLToPath(new URL('../', import.meta.url));

test('every timing file exists and is in the verify map, and none is in the smoke set', () => {
  const timing = timingFiles(ROOT);
  assert.ok(timing.length > 0);
  const map = JSON.parse(readFileSync(join(ROOT, 'scripts/verify-map.json'), 'utf8'));
  const listed = new Set(Object.values(map.map).flat());
  const smoke = new Set(JSON.parse(readFileSync(join(ROOT, 'scripts/browser-smoke.json'), 'utf8')).files);
  for (const f of timing) {
    assert.ok(existsSync(join(ROOT, 'apps/desktop/test', f)), `${f} is gone`);
    assert.ok(listed.has(f), `${f} is in no verify-map entry`);
    assert.ok(!smoke.has(f), `${f} is a timing file and a smoke file`);
  }
  assert.equal(new Set(timing).size, timing.length, 'a timing file is listed twice');
});

test('splitGroups: every file runs once, the timing ones apart', () => {
  const all = allBrowserTests(ROOT);
  const g = splitGroups(all, timingFiles(ROOT));
  assert.equal(g.suite.length + g.timing.length, all.length);
  assert.deepEqual([...g.suite, ...g.timing].sort(), [...all].sort());
  assert.deepEqual(g.timing, [...timingFiles(ROOT)].sort());
  assert.deepEqual(splitGroups(['b.test.mjs', 'a.test.mjs', 'c.test.mjs'], ['c.test.mjs', 'gone.test.mjs']), { suite: ['a.test.mjs', 'b.test.mjs'], timing: ['c.test.mjs'] });
});

test('parseRedFiles: reads Windows and POSIX locations, and only failing lines', () => {
  const log = [
    '✔ a passing test (12ms)',
    '# Subtest: something in test/passing.test.mjs',
    'test at test\\undo-endings.test.mjs:21:28',
    '✖ Block editor: deleting only the CR of a CRLF (3497.1439ms)',
    '    at file:///D:/a/marxy/marxy/apps/desktop/test/window.test.mjs:248:12',
    'test at test/compare.test.mjs:15:28',
    'test at test\\undo-endings.test.mjs:21:28',
    'not ok 3 - test\\long-run-open.test.mjs',
  ].join('\r\n');
  assert.deepEqual(parseRedFiles(log), ['test/compare.test.mjs', 'test/long-run-open.test.mjs', 'test/undo-endings.test.mjs']);
  assert.deepEqual(parseRedFiles('ℹ pass 12\nℹ fail 0\n'), []);
});

test('parseRedFiles: reads the failing-tests block node prints on Windows', () => {
  // The shape of a hosted Windows runner's log, where the old reader found nothing and the step died.
  const log = [
    '✖ failing tests:',
    '',
    'test at test\\left-work.test.mjs:10:28',
    '✖ Transforms: Alt+6 on a half-megabyte Markdown file with LF line ends never stops the window for long (20238.3655ms)',
    '  AssertionError [ERR_ASSERTION]: the window stopped for 1121 ms at most',
    'test at test\\long-run-open.test.mjs:32:3',
    "✖ Chromium: long.eml with a 400 000 character run opens and answers a key (7.0395ms)",
    '  browserType.launch: Executable doesn\'t exist at C:\\Users\\runneradmin\\AppData\\Local\\ms-playwright\\chrome-headless-shell.exe',
    'test at test\\window.test.mjs:8:28',
    "✖ a long page's spine has a tick for every heading, in order, down to its foot (6554.8346ms)",
    '      at file:///D:/a/marxy/marxy/apps/desktop/test/support/frame.mjs:35:5',
  ].join('\r\n');
  assert.deepEqual(parseRedFiles(log), ['test/left-work.test.mjs', 'test/long-run-open.test.mjs', 'test/window.test.mjs']);
});

test('classify and rerun: load only when every run alone passed, and a failure stops the reruns', async () => {
  assert.equal(classify(3, 3), 'load');
  assert.equal(classify(2, 3), 'real');
  assert.equal(classify(0, 0), 'real');
  let calls = 0;
  assert.deepEqual(await rerun(async () => (calls++, true), 3), { passes: 3, runs: 3, class: 'load' });
  assert.equal(calls, 3);
  calls = 0;
  const seq = [true, false, true];
  assert.deepEqual(await rerun(async () => seq[calls++], 3), { passes: 1, runs: 3, class: 'real' });
  assert.equal(calls, 2, 'the third run is not spent once one failed');
});

test('redLines and parseArgs', () => {
  assert.deepEqual(redLines([{ file: 'test/a.test.mjs', class: 'load' }, { file: '(suite failed, no file named)', class: 'real' }]), ['load test/a.test.mjs', 'real (suite failed, no file named)']);
  assert.deepEqual(parseArgs(['--logs', 'x']), { logs: 'x', jobs: 2, reruns: 3 });
  assert.deepEqual(parseArgs(['--logs', 'x', '--jobs', '3', '--reruns', '1']), { logs: 'x', jobs: 3, reruns: 1 });
  assert.throws(() => parseArgs([]), /--logs/);
  assert.throws(() => parseArgs(['--logs', 'x', '--jobs', '0']), /1 or more/);
  assert.throws(() => parseArgs(['--logs', 'x', '--what']), /unknown argument/);
});
