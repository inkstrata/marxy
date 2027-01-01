// A display of its own on Linux and Marxy's own window in it, for window-check.mjs. Three programs stand in for a desktop:
// Xvfb (the screen), openbox (which gives a new window the keyboard and asks one to close, as a desktop's does) and a session
// bus (a second launch finds the running app over it). They are the check's own even where a desktop is running, so its keys
// can only ever go to the window it opened.
//
// Keys come from the X server (XTEST, by xdotool) and so take the way a person's do: the server, the window that has the
// keyboard, GTK, WebKit, the page. The page is read through WebKitWebDriver, WebKitGTK's own, which connects to a WebKitGTK
// that was started to be automated. That is a thing Tauri asks of WebKitGTK when TAURI_WEBVIEW_AUTOMATION is set
// (tauri-runtime-wry), in any app it builds: Marxy has no code for it, so what is driven is the release binary as it ships.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// By Ubuntu's names; before 26.04 the last is webkit2gtk-driver.
const PACKAGES = { Xvfb: 'xvfb', openbox: 'openbox', 'dbus-daemon': 'dbus', xdotool: 'xdotool', xclip: 'xclip', WebKitWebDriver: 'webkitgtk-webdriver' };
/** What a page answers a question asked of it within, by the driver's own clock. */
const SCRIPT_MS = 30_000;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const onPath = (name) => (process.env.PATH ?? '').split(delimiter).some((dir) => dir && existsSync(join(dir, name)));

/** The programs this machine lacks, by the packages that hold them. */
const missing = () => Object.keys(PACKAGES).filter((name) => !onPath(name)).map((name) => PACKAGES[name]);

/** `ask`'s answer once it gives one, or `what` as an error after 15 s. */
async function until(ask, what) {
  for (const end = Date.now() + 15_000; ; await wait(50)) {
    const answer = await ask().catch(() => null);
    if (answer) return answer;
    if (Date.now() > end) throw new Error(what);
  }
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer().once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

/** The first line `stream` writes, or an error once `child` has ended or `ms` have passed. */
function firstLine(child, stream, what, ms = 15_000) {
  return new Promise((resolve, reject) => {
    let text = '';
    const timer = setTimeout(() => reject(new Error(`${what} said nothing in ${ms} ms`)), ms);
    child.once('exit', (code) => reject(new Error(`${what} ended with ${code}`)));
    stream.on('data', (chunk) => {
      text += chunk;
      if (!text.includes('\n')) return;
      clearTimeout(timer);
      resolve(text.slice(0, text.indexOf('\n')));
    });
  });
}

const KEY = { Enter: 'Return', '\\': 'backslash' };
/** `Mod+Shift+k` as xdotool writes it. */
const chordOf = (chord) => chord.split('+').map((part) => ({ Mod: 'ctrl', Shift: 'shift', Alt: 'alt' })[part] ?? KEY[part] ?? part).join('+');

/** The release build, as it ships. */
export const appToDrive = () => fileURLToPath(new URL('../src-tauri/target/release/marxy', import.meta.url));

export async function openDesk() {
  const lacks = missing();
  if (lacks.length) throw new Error(`this machine has no ${lacks.join(', ')}: sudo apt-get install --no-install-recommends ${lacks.join(' ')}${lacks.includes(PACKAGES.WebKitWebDriver) ? ` (${PACKAGES.WebKitWebDriver} is webkit2gtk-driver before Ubuntu 26.04)` : ''}`);
  const running = [];
  const start = (cmd, args, options = {}) => {
    const child = spawn(cmd, args, { stdio: 'ignore', ...options });
    running.push(child);
    return child;
  };
  const close = async () => {
    for (const child of running.splice(0).reverse()) {
      if (child.exitCode !== null || child.signalCode !== null) continue;
      const gone = once(child, 'exit');
      child.kill('SIGTERM');
      if (!(await Promise.race([gone, wait(3000)]))) child.kill('SIGKILL');
    }
  };
  try {
    const screen = start('Xvfb', ['-displayfd', '1', '-screen', '0', '1280x1024x24', '-nolisten', 'tcp'], { stdio: ['ignore', 'pipe', 'ignore'] });
    const DISPLAY = `:${await firstLine(screen, screen.stdout, 'Xvfb')}`;
    const bus = start('dbus-daemon', ['--session', '--nofork', '--print-address'], { stdio: ['ignore', 'pipe', 'ignore'] });
    const env = {
      ...process.env,
      DISPLAY,
      DBUS_SESSION_BUS_ADDRESS: await firstLine(bus, bus.stdout, 'dbus-daemon'),
      GDK_BACKEND: 'x11',
      // What a machine with no graphics card needs for WebKitGTK to draw at all, as in smoke-cli-open.mjs.
      WEBKIT_DISABLE_DMABUF_RENDERER: '1',
      WEBKIT_DISABLE_COMPOSITING_MODE: '1',
      LIBGL_ALWAYS_SOFTWARE: '1',
      NO_AT_BRIDGE: '1',
    };
    delete env.WAYLAND_DISPLAY;
    start('openbox', ['--sm-disable'], { env });
    const run = async (cmd, ...args) => {
      const child = spawn(cmd, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      let err = '';
      child.stdout.on('data', (d) => (out += d));
      child.stderr.on('data', (d) => (err += d));
      const [code] = await once(child, 'close');
      if (code !== 0) throw new Error(`${cmd} ${args[0]}: ${err.trim() || `ended with ${code}`}`);
      return out;
    };
    const xdo = (...args) => run('xdotool', ...args);
    // A window made before openbox is there never gets the keyboard; it answers for the desktops once it is.
    await until(() => xdo('get_num_desktops'), 'openbox gave no desktop');
    /** The system clipboard's text; nothing while it holds none. */
    const clipboard = () => run('xclip', '-selection', 'clipboard', '-out').catch(() => '');
    return { env, close, clipboard, endOfFile: 'Mod+End', open: (exe, file, more) => openWindow({ exe, file, env: { ...env, ...more }, start, xdo }) };
  } catch (error) {
    await close();
    throw error;
  }
}

async function openWindow({ exe, file, env, start, xdo }) {
  const inspector = `127.0.0.1:${await freePort()}`;
  const port = await freePort();
  const app = start(exe, file ? [file] : [], { env: { ...env, TAURI_WEBVIEW_AUTOMATION: 'true', WEBKIT_INSPECTOR_SERVER: inspector } });
  const driver = start('WebKitWebDriver', [`--port=${port}`, `--target=${inspector}`], { env });
  const ask = async (method, path, body) => {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, { method, ...(body && { body: JSON.stringify(body) }) });
    const { value } = await res.json();
    if (!res.ok) {
      await wait(200); // an app that is ending takes the page with it a moment before it is gone
      throw new Error(app.exitCode === null ? `${value.error}: ${value.message}` : `the app ended with ${app.exitCode}`);
    }
    return value;
  };
  // The app opens its port once WebKit is up, and the driver answers for a session only then.
  let session;
  for (let end = Date.now() + 60_000; !session; ) {
    if (app.exitCode !== null) throw new Error(`the app ended with ${app.exitCode} before its window could be read`);
    try {
      session = await ask('POST', '/session', { capabilities: { alwaysMatch: { timeouts: { script: SCRIPT_MS } } } });
    } catch (error) {
      if (Date.now() > end) throw new Error(`no window to read in 60 s: ${error.message}`);
      await wait(250);
    }
  }
  const at = `/session/${session.sessionId}`;
  // Given by the window manager as to any new window, never asked for here. The page's own word is no help: under WebDriver
  // it says it has the keyboard when it has not.
  await until(async () => Number(await xdo('getactivewindow', 'getwindowpid')) === app.pid, 'the window was not given the keyboard');
  return {
    app,
    env,
    async ev(fn, arg = null) {
      const answer = await ask('POST', `${at}/execute/async`, {
        script: `const done = arguments[1]; Promise.resolve(arguments[0]).then(${fn}).then((v) => done({ v }), (e) => done({ e: String(e) }));`,
        args: [arg],
      });
      if (answer?.e !== undefined) throw new Error(`in the page: ${answer.e}`);
      return answer?.v;
    },
    press: (chord) => xdo('key', '--clearmodifiers', chordOf(chord)),
    type: (text) => xdo('type', '--clearmodifiers', '--delay', '15', text),
    /** openbox's Alt+F4, which asks the window to close as its close button does. */
    askToClose: () => xdo('key', '--clearmodifiers', 'alt+F4'),
    /** The window as WebKit drew it, a PNG. */
    shot: async (path) => writeFileSync(path, Buffer.from(await ask('GET', `${at}/screenshot`), 'base64')),
    async kill() {
      driver.kill('SIGKILL');
      if (app.exitCode === null && app.signalCode === null) {
        const gone = once(app, 'exit');
        app.kill('SIGKILL');
        await gone;
      }
    },
  };
}
