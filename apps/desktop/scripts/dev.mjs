// `tauri dev`, with its page let through. On Windows the web view has no network, this machine's own servers included
// (`additionalBrowserArgs` in src-tauri/tauri.windows.conf.json), and a debug build's page comes from Vite on port 1420. The
// opening is made here, for this launch alone, so the app that ships has none. Of two of the same argument the later wins.
// Run as the package's `dev` script, which has the Tauri CLI on its path.
import { spawn } from 'node:child_process';

const vite = '--proxy-bypass-list=<-loopback>;localhost:1420 --host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE localhost"';
const WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = [process.env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS, vite].filter(Boolean).join(' ');
// One line for a shell: on Windows the CLI is a .cmd file, which only a shell starts.
spawn(['tauri dev', ...process.argv.slice(2)].join(' '), { shell: true, stdio: 'inherit', env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS } })
  .on('exit', (code) => process.exit(code ?? 1));
