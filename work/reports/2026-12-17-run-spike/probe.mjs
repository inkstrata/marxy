// The sealed-frame probe: launches a Marxy built with `probe.patch`, which runs `runner.js` in its own page; the runner
// opens the pages under `pages/` in frames and reports what each could reach. This script stands up two local servers
// that count every request a frame sends, waits for the report, adds the requests to it and prints a summary. Runs on
// Windows (WebView2) and macOS (WebKit); one run per machine (it takes the same lock as check:tauri).
//
//   node work/reports/2026-12-17-run-spike/probe.mjs [path to the built app's binary]
//
// Writes probe.<platform>.out.json beside this file.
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
const exe = process.argv[2] ?? join(repo, 'apps', 'desktop', 'src-tauri', 'target', 'release', binary);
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
  },
  stdio: 'ignore',
});
const stop = () => {
  if (app.exitCode !== null) return;
  if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' });
  else app.kill();
};

for (let i = 0; i < 240 && !existsSync(report); i++) await wait(500);
stop();
allowed.server.close();
other.server.close();
await removeDataFolder(dataDir);
if (!existsSync(report)) {
  console.log(`probe: no report after two minutes; is ${exe} built with probe.patch?`);
  process.exit(1);
}

const out = JSON.parse(readFileSync(report, 'utf8'));
if (out.runnerError) {
  console.log(`probe: the runner failed: ${out.runnerError}`);
  process.exit(1);
}
for (const c of out.cases) {
  c.hitsAllowed = allowed.hits.filter((h) => h.path.includes(`/${c.name}/`));
  c.hitsOther = other.hits.filter((h) => h.path.includes(`/${c.name}/`));
}
writeFileSync(join(here, `probe.${process.platform}.out.json`), `${JSON.stringify(out, null, 2)}\n`);

console.log(`${out.userAgent}\ncontrol: the app's own page set the title to "${out.control}"`);
for (const c of out.cases) {
  const origin = c.message === 'no message' ? 'no report' : `origin=${c.message.origin}`;
  const reached = c.titleAfter !== 'PROBE-baseline' ? `TITLE ${c.titleAfter}` : 'no command';
  console.log(
    `${c.name.padEnd(19)} ${origin} ${reached}; requests allowed=${c.hitsAllowed.length} other=${c.hitsOther.length}; app moved=${c.appUrlChanged}; windows=${c.windows}`,
  );
}
const failed = out.fonts.filter((f) => !f.endsWith(': loaded'));
console.log(`fonts: ${out.fonts.length - failed.length} loaded, ${failed.length} not${failed.length ? ` (${failed.join('; ')})` : ''}`);
