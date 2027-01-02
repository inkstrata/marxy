// A probe for one question, on a branch that is never merged: why the real window gives no debugging port on a hosted runner.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
if (process.platform !== 'win32') process.exit(0);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (c) => { try { return execFileSync('powershell', ['-NoProfile', '-Command', c], { encoding: 'utf8' }).trim(); } catch (e) { return `ps failed: ${e.message.slice(0, 200)}`; } };
const sh = (c, cwd = '.') => { console.log(`$ ${c}`); const r = spawnSync(c, { shell: true, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', cwd, maxBuffer: 1e9 }); console.log(`exit ${r.status}`, (r.stdout + r.stderr).split('\n').slice(-12).join('\n')); return r.status; };
console.log(ps('whoami /groups | Select-String "Mandatory Label"'));
console.log('webview2', ps('(Get-ItemProperty "HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\EdgeUpdate\\Clients\\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}").pv'));
const d = 'apps/desktop';
if (sh('pnpm exec vite build', d)) process.exit(1);
if (sh('pnpm exec tauri build --no-bundle -- --locked', d)) process.exit(1);
const exe = `${d}/src-tauri/target/release/marxy.exe`;
const closed = join(tmpdir(), 'closed.exe'); copyFileSync(exe, closed);
const tryOne = async (label, file, extra) => {
  const data = mkdtempSync(join(tmpdir(), 'probe-'));
  const args = `--remote-debugging-port=9333 ${extra}`.trim();
  const app = spawn(file, [join(process.cwd(), 'fixtures/demo/plans/pg16-upgrade-plan.md')], { env: { ...process.env, MARXY_DATA_DIR: data, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: args }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; app.stdout.on('data', (b) => (out += b)); app.stderr.on('data', (b) => (out += b));
  let answer = null, took = 0; const t = Date.now();
  while (!answer && Date.now() - t < 40000) { answer = await fetch('http://127.0.0.1:9333/json/version').then((r) => r.text(), () => null); if (!answer) await wait(500); }
  took = Date.now() - t;
  console.log(`\n=== ${label}: port ${answer ? `answers after ${took} ms ${answer.replace(/\s+/g, ' ').slice(0, 200)}` : 'silent'}; app exit ${app.exitCode}`);
  console.log(ps(`Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -notmatch '--type=' } | ForEach-Object { $_.CommandLine }`));
  console.log(ps('Get-NetTCPConnection -LocalPort 9333 -ErrorAction SilentlyContinue | Format-Table -AutoSize | Out-String'));
  console.log(out.slice(0, 1500));
  if (app.exitCode === null) spawnSync('taskkill', ['/PID', String(app.pid), '/T', '/F']);
  await wait(2000);
  return !!answer;
};
const port = '--remote-debugging-port=9333 --disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding';
for (const hive of ['HKLM', 'HKCU']) {
  const key = `${hive}:\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments`;
  console.log(ps(`New-Item -Path '${key}' -Force | Out-Null; Set-ItemProperty -Path '${key}' -Name 'marxy.exe' -Value '${port}'; Set-ItemProperty -Path '${key}' -Name '*' -Value '${port}'; Get-ItemProperty '${key}' | Out-String`));
}
let ok = await tryOne('by policy', exe, '');
if (!ok) {
  const file = `${d}/src-tauri/tauri.windows.conf.json`;
  const conf = JSON.parse(readFileSync(file, 'utf8'));
  conf.app.windows[0].additionalBrowserArgs += ` ${port}`;
  writeFileSync(file, JSON.stringify(conf, null, 2));
  if (sh('pnpm exec tauri build --no-bundle -- --locked', d)) process.exit(1);
  ok = await tryOne('the port in the build', exe, '');
}
sh('node scripts/tauri-check.mjs > tauri.txt 2>&1', d);
const said = readFileSync(`${d}/tauri.txt`, 'utf8').split('\n');
console.log(`PASS lines: ${said.filter((l) => l.startsWith('PASS')).length}`);
console.log(said.filter((l) => !l.startsWith('PASS') || /HTML page|WebRTC|Stop|command|sealed/.test(l)).join('\n').slice(0, 20000));
