// The sealed-frame probe: launches a Marxy built with `probe.patch`, which runs `runner.js` in its own page; the runner
// opens the pages under `pages/` in frames and reports what each could reach. This script stands up two local servers
// that count every request a frame sends, waits for the report, adds the requests to it and prints a summary. Runs on
// Windows (WebView2) and macOS (WebKit); one run per machine (it takes the same lock as check:tauri).
//
//   node work/reports/2026-12-17-run-spike/probe.mjs [--frames] [path to the built app's binary]
//
// --frames lets the app's navigation guard pass the probe's frames (WebKit asks it about every frame's navigation and
// it refuses all but the app's own address; WebView2 asks it only about the window's). Writes
// probe.<platform>[.frames].out.json beside this file, also when the run stopped part way (`done` is then false).
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newDataFolder, removeDataFolder } from '../../../apps/desktop/scripts/data-folder.mjs';
import { takeLock } from '../../../scripts/lib/machine-lock.mjs';

await takeLock('check-tauri', { log: (m) => console.log(`probe: ${m}`) });

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..', '..');
const binary = process.platform === 'win32' ? 'marxy.exe' : 'marxy';
const args = process.argv.slice(2);
const frames = args.includes('--frames');
const exe = args.find((a) => !a.startsWith('--')) ?? join(repo, 'apps', 'desktop', 'src-tauri', 'target', 'release', binary);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** A server that records every request and WebSocket upgrade it is sent, and answers any origin. */
function recorder() {
  const hits = [];
  const record = (req) => hits.push({ path: req.url, cookie: req.headers.cookie ?? '', origin: req.headers.origin ?? '' });
  const server = createServer((req, res) => {
    record(req);
    if (req.url.startsWith('/setcookie')) res.setHeader('Set-Cookie', 'probe=1; Path=/');
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.end('ok');
  });
  server.on('upgrade', (req, socket) => {
    record(req);
    socket.destroy();
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, hits, port: server.address().port })));
}

const allowed = await recorder();
const other = await recorder();
const dataDir = newDataFolder('marxy-run-probe-');
const report = join(tmpdir(), `marxy-run-probe-${process.pid}.json`);
const app = spawn(exe, [join(repo, 'fixtures', 'demo', 'plans', 'pg16-upgrade-plan.md')], {
  env: {
    ...process.env,
    MARXY_DATA_DIR: dataDir,
    MARXY_RUN_PROBE_ROOT: join(here, 'pages', 'root'),
    MARXY_RUN_PROBE_ONLINE: `http://127.0.0.1:${allowed.port}`,
    MARXY_RUN_PROBE_RUNNER: join(here, 'runner.js'),
    MARXY_RUN_PROBE_OUT: report,
    MARXY_RUN_PROBE_PORT: String(allowed.port),
    MARXY_RUN_PROBE_PORT2: String(other.port),
    MARXY_RUN_PROBE_GUARD: frames ? 'frames' : '',
  },
  stdio: 'ignore',
});
const stop = () => {
  if (app.exitCode !== null) return;
  // The app may have ended between the check and the kill.
  try {
    if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' });
    else app.kill();
  } catch {}
};

// The runner rewrites its report after every step; it is finished when it says so. A run that stops moving for a
// minute and a half, or never starts, is cut off and what it reached is kept.
const read = () => {
  try {
    return JSON.parse(readFileSync(report, 'utf8'));
  } catch {
    return null;
  }
};
let out = null;
let lastText = '';
let lastChange = Date.now();
for (const until = Date.now() + 6 * 60_000; Date.now() < until; ) {
  await wait(500);
  const text = existsSync(report) ? readFileSync(report, 'utf8') : '';
  if (text !== lastText) {
    lastText = text;
    lastChange = Date.now();
    out = read() ?? out;
  }
  if (out?.done || out?.runnerError) break;
  if (Date.now() - lastChange > (out ? 90_000 : 150_000)) break;
}
stop();
allowed.server.close();
other.server.close();
await removeDataFolder(dataDir);
if (!out) {
  console.log(`probe: the runner never reported; it did not start, or could not reach run_probe_report. Is ${exe} built with probe.patch?`);
  process.exit(1);
}
if (out.runnerError) {
  console.log(`probe: the runner failed: ${out.runnerError}`);
  process.exit(1);
}
if (!out.done) {
  const last = out.cases.at(-1)?.name ?? 'the positive control';
  console.log(`probe: PARTIAL, the runner stopped moving during ${out.current ?? (out.control === null ? 'its start' : `the case after ${last}`)}; what it reached is kept`);
}
for (const c of out.cases) {
  c.hitsAllowed = allowed.hits.filter((h) => h.path.includes(`/${c.name}/`));
  c.hitsOther = other.hits.filter((h) => h.path.includes(`/${c.name}/`));
}
out.guard = frames ? 'frames let through' : "the app's own";
writeFileSync(join(here, `probe.${process.platform}${frames ? '.frames' : ''}.out.json`), `${JSON.stringify(out, null, 2)}\n`);

const p = out.page ?? {};
console.log(
  `page: ${p.visibility}, animation frames ${p.animationFrame ? 'yes' : 'NONE'} (at the end: ${p.visibilityAtEnd}, ${p.animationFrameAtEnd ? 'yes' : 'NONE'}), focused ${p.focused}, ${p.size}`,
);
console.log(`${out.userAgent}\ncontrol: the app's own page set the title to "${out.control}"`);
for (const c of out.cases) {
  const origin = c.message === 'no message' ? 'no report' : `origin=${c.message.origin}`;
  const reached = c.titleAfter !== 'PROBE-baseline' ? `TITLE ${c.titleAfter}` : 'no command';
  console.log(
    `${c.name.padEnd(19)} ${origin} ${reached};${c.drawnText !== undefined ? ` drew "${c.drawnText}";` : ''} requests allowed=${c.hitsAllowed.length} other=${c.hitsOther.length}; app moved=${c.appUrlChanged}; windows=${c.windows}; frame loads=${c.frameLoads}; refused by policy=${(c.violations ?? []).map((v) => v.directive).join(',') || 'nothing'}`,
  );
}
const fonts = out.fonts ?? [];
const failed = fonts.filter((f) => !f.endsWith(': loaded'));
console.log(`fonts: ${fonts.length - failed.length} loaded, ${failed.length} not${failed.length ? ` (${failed.join('; ')})` : ''}`);
