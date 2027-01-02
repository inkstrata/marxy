// `tauri dev`, with its page let through. On Windows and Linux the web view has no network, this machine's own servers
// included (`additionalBrowserArgs` in src-tauri/tauri.windows.conf.json, `proxyUrl` in tauri.linux.conf.json), and a debug
// build's page comes from Vite on port 1420. The opening is made here, for this launch alone, so the app that ships has none.
// Run as the package's `dev` script, which has the Tauri CLI on its path.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const args = ['dev', ...process.argv.slice(2)];
const env = { ...process.env };
const windows = process.platform === 'win32';
if (windows) {
  // Of two of the same argument the later wins.
  const vite = '--proxy-bypass-list=<-loopback>;localhost:1420 --host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE localhost"';
  env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = [env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS, vite].filter(Boolean).join(' ');
}
if (process.platform === 'linux') {
  // The window as the base file has it, over the platform file's.
  const base = JSON.parse(readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
  args.splice(1, 0, '--config', JSON.stringify({ app: { windows: base.app.windows } }));
}
// On Windows the CLI is a .cmd file, which only a shell starts, and a shell takes one line.
const child = windows
  ? spawn(['tauri', ...args.map((a) => (/[\s"]/.test(a) ? `"${a.replaceAll('"', '\\"')}"` : a))].join(' '), { shell: true, stdio: 'inherit', env })
  : spawn('tauri', args, { stdio: 'inherit', env });
child.on('exit', (code) => process.exit(code ?? 1));
