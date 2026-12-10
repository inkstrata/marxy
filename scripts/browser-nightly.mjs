#!/usr/bin/env node
// Every browser test file on a hosted runner, in two groups, then each red file again alone (the browser-nightly
// workflow). Usage: node scripts/browser-nightly.mjs --logs <dir> [--jobs n] [--reruns n]
//
// - `suite`: every file but the timing ones, `--jobs n` at a time (default 2).
// - `timing`: the files of scripts/browser-timing.json, one at a time after the suite, so no other file's load
//   lands on the stall or wait they time.
// - A red file is run alone up to `--reruns` times (default 3). One that passes every time is `load`; one that fails
//   any of them is `real`. A group that fails with no file to name is `real` too (a crash, a timeout).
//
// Writes `<logs>/01-browser.log`, `02-browser-timing.log`, `03-reruns.log`, `red-files.txt` (one `load <file>` or
// `real <file>` per line, read by the day run's triage) and `summary.json`; exits 1 when any red is real.
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { allBrowserTests, formatCounts, runStep, SCRIPT_ROOT } from './verify.mjs';

/** The timing files named in `scripts/browser-timing.json`. */
export function timingFiles(root = SCRIPT_ROOT) {
  return JSON.parse(readFileSync(join(root, 'scripts/browser-timing.json'), 'utf8')).files;
}

/** `all` split into the suite and the timing group, both sorted; a timing name with no file is left out. */
export function splitGroups(all, timing) {
  const t = new Set(timing);
  return { suite: all.filter(f => !t.has(f)).sort(), timing: all.filter(f => t.has(f)).sort() };
}

/**
 * The test files a node --test log names as failing, as `test/<file>.test.mjs`, sorted. Node writes the location
 * with the platform's separator (`test at test\x.test.mjs:21:28` on Windows), so both are read.
 */
export function parseRedFiles(text) {
  const out = new Set();
  for (const line of text.split(/\r?\n/)) {
    if (!/not ok|✖|test at /.test(line)) continue;
    for (const [, name] of line.matchAll(/test[\\/]([A-Za-z0-9_.-]+\.test\.mjs)/g)) out.add(`test/${name}`);
  }
  return [...out].sort();
}

/** `load` when every rerun alone passed, `real` otherwise. */
export const classify = (passes, runs) => (runs > 0 && passes === runs ? 'load' : 'real');

/** Runs `runOnce()` up to `runs` times, stopping at the first failure (that already makes it real). */
export async function rerun(runOnce, runs) {
  let passes = 0;
  for (let i = 0; i < runs; i++) {
    if (!(await runOnce())) break;
    passes++;
  }
  return { passes, runs, class: classify(passes, runs) };
}

/** The lines of red-files.txt. */
export const redLines = reds => reds.map(r => `${r.class} ${r.file}`);

/**
 * A GitHub Actions warning per `load` file: a night with only load reds is green, and the warning keeps each one on
 * the run's page, so a file that is red under load night after night is still seen.
 */
export const loadWarnings = reds =>
  reds
    .filter(r => r.class === 'load')
    .map(r => `::warning title=Load red in browser-nightly::${r.file} failed in the ${r.group} run and passed ${r.passes} of ${r.runs} alone`);

export function parseArgs(argv) {
  const o = { logs: null, jobs: 2, reruns: 3 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--logs') o.logs = argv[++i];
    else if (a === '--jobs') o.jobs = Number(argv[++i]);
    else if (a === '--reruns') o.reruns = Number(argv[++i]);
    else throw new Error(`unknown argument ${a}`);
  }
  if (!o.logs) throw new Error('--logs <dir> is required');
  if (!(o.jobs >= 1) || !(o.reruns >= 1)) throw new Error('--jobs and --reruns must be 1 or more');
  return o;
}

const browserStep = (name, files, jobs) => ({
  name,
  cmd: 'node',
  args: ['scripts/browser-tests.mjs', '--jobs', String(jobs), ...files.map(f => `test/${f}`)],
  cwd: '.',
  // A hosted runner's slowest file takes a few minutes; this ends a hung group and leaves time for the reruns.
  timeout: Math.max(1800, 90 * Math.ceil(files.length / jobs)),
});

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const root = SCRIPT_ROOT;
  mkdirSync(o.logs, { recursive: true });
  const groups = splitGroups(allBrowserTests(root), timingFiles(root));
  const runs = [
    { group: 'suite', step: browserStep('browser', groups.suite, o.jobs), log: '01-browser.log' },
    { group: 'timing', step: browserStep('browser-timing', groups.timing, 1), log: '02-browser-timing.log' },
  ];
  const summary = { groups: [], reds: [] };
  const reds = [];
  for (const r of runs) {
    const logFile = join(o.logs, r.log);
    const res = await runStep(r.step, { root, logFile });
    const files = parseRedFiles(readFileSync(logFile, 'utf8'));
    summary.groups.push({ name: r.group, files: r.step.args.length - 3, seconds: res.seconds, ok: res.ok, timedOut: res.timedOut, tests: formatCounts(res.counts), log: logFile });
    console.log(`${r.group}: ${res.ok ? 'pass' : 'FAIL'} in ${res.seconds.toFixed(0)} s, ${formatCounts(res.counts) || 'no counts'}${files.length ? `; red: ${files.join(' ')}` : ''}`);
    for (const f of files) reds.push({ file: f, group: r.group });
    if (!res.ok && !files.length) reds.push({ file: `(${r.group} failed, no file named)`, group: r.group, unnamed: true });
  }

  const rerunLog = join(o.logs, '03-reruns.log');
  writeFileSync(rerunLog, '');
  for (const red of reds) {
    if (red.unnamed) {
      summary.reds.push({ ...red, passes: 0, runs: 0, class: 'real' });
      continue;
    }
    let n = 0;
    const once = async () => {
      n++;
      const logFile = join(o.logs, `rerun.tmp.log`);
      const res = await runStep(browserStep('rerun', [red.file.slice('test/'.length)], 1), { root, logFile });
      appendFileSync(rerunLog, `=== ${red.file} alone, run ${n}: ${res.ok ? 'pass' : 'FAIL'} in ${res.seconds.toFixed(0)} s\n${readFileSync(logFile, 'utf8')}\n`);
      return res.ok;
    };
    const result = await rerun(once, o.reruns);
    summary.reds.push({ ...red, ...result });
    console.log(`${result.class} ${red.file}: passed ${result.passes} of ${n} alone`);
  }

  const lines = redLines(summary.reds);
  if (process.env.GITHUB_ACTIONS === 'true') for (const w of loadWarnings(summary.reds)) console.log(w);
  writeFileSync(join(o.logs, 'red-files.txt'), lines.length ? `${lines.join('\n')}\n` : '');
  writeFileSync(join(o.logs, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const groupLines = summary.groups.map(g => `- ${g.name}: ${g.ok ? 'pass' : 'fail'}, ${g.files} files, ${Math.round(g.seconds)} s, ${g.tests}`);
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Browser groups\n${groupLines.join('\n')}\n\n### Red browser files\n${lines.length ? lines.map(l => `- ${l}`).join('\n') : 'none'}\n`);
  }
  process.exit(summary.reds.some(r => r.class === 'real') ? 1 : 0);
}

if (import.meta.main) {
  main().catch(e => {
    console.error(e);
    process.exit(1);
  });
}
