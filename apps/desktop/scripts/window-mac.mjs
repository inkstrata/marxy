// Marxy's own window on macOS, for window-check.mjs. macOS has no driver for a WKWebView inside an app (safaridriver drives
// Safari alone), so the app answers for itself: a debug build with the cargo feature `window-check`
// (src-tauri/src/window_check.rs) reads requests on its standard input. No release can be built with it, so what is driven
// here is a build of its own and not the one that ships; it is made first, which takes some minutes the first time.
//
// A key is an AppKit event put in the app's queue, where the window server puts one: the menu bar, the window, WebKit and the
// page each have their say, as with a key pressed. Two things it does not show: that the window server gave the window the
// keyboard (a program started from a terminal is not the front one, so the window is asked to the front first), and the
// character Option makes of a letter, for the event says the letter.
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const desktop = fileURLToPath(new URL('..', import.meta.url));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The build that answers, made from this tree. */
export function appToDrive() {
  for (const args of [['vite', 'build'], ['tauri', 'build', '--debug', '--no-bundle', '--features', 'window-check', '--', '--locked']]) {
    const { status } = spawnSync('pnpm', ['exec', ...args], { cwd: desktop, stdio: 'inherit' });
    if (status !== 0) throw new Error(`pnpm exec ${args.join(' ')} ended with ${status}`);
  }
  return join(desktop, 'src-tauri', 'target', 'debug', 'marxy');
}

// A US keyboard: each key's place (`kVK_ANSI_…`), and the character it makes alone and with Shift.
const PLACES = {
  0: 'aA', 1: 'sS', 2: 'dD', 3: 'fF', 4: 'hH', 5: 'gG', 6: 'zZ', 7: 'xX', 8: 'cC', 9: 'vV', 11: 'bB', 12: 'qQ', 13: 'wW', 14: 'eE', 15: 'rR',
  16: 'yY', 17: 'tT', 18: '1!', 19: '2@', 20: '3#', 21: '4$', 22: '6^', 23: '5%', 24: '=+', 25: '9(', 26: '7&', 27: '-_', 28: '8*', 29: '0)',
  30: ']}', 31: 'oO', 32: 'uU', 33: '[{', 34: 'iI', 35: 'pP', 37: 'lL', 38: 'jJ', 39: '\'"', 40: 'kK', 41: ';:', 42: '\\|', 43: ',<', 44: '/?',
  45: 'nN', 46: 'mM', 47: '.>', 49: '  ',
};
const NAMED = { Enter: [36, '\r'], Tab: [48, '\t'], Escape: [53, '\u001b'], ArrowDown: [125, '\uf701'] };
const KEYS = new Map(Object.entries(PLACES).flatMap(([code, [alone, shifted]]) => [[shifted, { code: Number(code), text: shifted, shift: true }], [alone, { code: Number(code), text: alone, shift: false }]]));

/** `Mod+Shift+k`, or one character, as the app is asked for it. */
export function keyOf(chord) {
  const held = chord.split('+');
  const name = held.pop();
  const key = NAMED[name] ? { code: NAMED[name][0], text: NAMED[name][1], shift: false } : KEYS.get(name);
  if (!key) throw new Error(`no key makes ${JSON.stringify(name)}`);
  const shift = key.shift || held.includes('Shift');
  return { code: key.code, text: shift ? (PLACES[key.code]?.[1] ?? key.text) : key.text, command: held.includes('Mod'), option: held.includes('Alt'), shift };
}

export async function openDesk() {
  const running = [];
  return {
    endOfFile: 'Mod+ArrowDown',
    clipboard: async () => spawnSync('pbpaste', [], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'en_US.UTF-8' } }).stdout,
    async close() {
      for (const app of running) app.kill('SIGKILL');
    },
    open: (exe, file, more) => openWindow({ exe, file, env: { ...process.env, ...more }, running }),
  };
}

async function openWindow({ exe, file, env, running }) {
  const app = spawn(exe, [file], { env, stdio: ['pipe', 'pipe', 'inherit'] });
  running.push(app);
  app.stdin.on('error', () => {}); // the app has gone, which the case waiting for an answer says
  const waiting = new Map();
  let asked = 0;
  createInterface({ input: app.stdout }).on('line', (line) => {
    const [, id, value] = /^CHECK (\d+) (.*)$/.exec(line) ?? [];
    waiting.get(Number(id))?.(value);
    waiting.delete(Number(id));
  });
  const ask = async (what, ms = 10_000) => {
    const id = ++asked;
    const answered = new Promise((r) => waiting.set(id, r));
    app.stdin.write(`${JSON.stringify({ id, ask: what })}\n`);
    const value = await Promise.race([answered, wait(ms).then(() => null)]);
    waiting.delete(id);
    if (value === null) throw new Error(`the window did not answer in ${ms} ms${app.exitCode === null ? '' : `: the app ended with ${app.exitCode}`}`);
    return value === '' ? null : JSON.parse(value);
  };
  const told = async (what) => {
    const error = await ask(what);
    if (error !== null) throw new Error(error);
  };
  // WebKit answers a script with a value, never with what a promise comes to: that is left in the page and read from there.
  const read = async (script) => JSON.parse((await ask({ eval: script })) ?? 'null');
  const ev = async (fn, arg = null) => {
    const name = `answer${++asked}`;
    await read(`(() => { const all = (window.__marxyCheck ??= {}); Promise.resolve(${JSON.stringify(arg)}).then(${fn}).then((v) => (all.${name} = { v }), (e) => (all.${name} = { e: String(e) })); return 'null'; })()`);
    for (const end = Date.now() + 30_000; Date.now() < end; await wait(20)) {
      const answer = await read(`JSON.stringify(window.__marxyCheck?.${name} ?? null)`);
      if (answer?.e !== undefined) throw new Error(`in the page: ${answer.e}`);
      if (answer) return answer.v;
    }
    throw new Error('the page gave no answer in 30 s');
  };
  const press = (chord) => told({ key: keyOf(chord) });
  // The window is made, and the page is there to ask, some time after the process starts.
  for (const end = Date.now() + 60_000; ; await wait(250)) {
    if (app.exitCode !== null) throw new Error(`the app ended with ${app.exitCode} before its window could be read`);
    try {
      if ((await ev(() => document.readyState)) === 'complete') break;
    } catch (error) {
      if (Date.now() > end) throw new Error(`no window to read in 60 s: ${error.message}`);
    }
  }
  // Asked again until it has the keyboard: the system brings an app to the front in its own time.
  for (const end = Date.now() + 20_000; ; await wait(250)) {
    const why = await ask('front');
    if (why === null) break;
    if (Date.now() > end) throw new Error(why);
  }
  return {
    app,
    env,
    ev,
    press,
    async type(text) {
      for (const char of text) {
        await press(char);
        await wait(15);
      }
    },
    /** The window's close button, pressed. */
    askToClose: () => told('close'),
    /** The screen, a PNG: the window is in front of it. */
    shot: async (path) => void spawnSync('screencapture', ['-x', path]),
    async kill() {
      if (app.exitCode !== null || app.signalCode !== null) return;
      const gone = once(app, 'exit');
      app.kill('SIGKILL');
      await gone;
    },
  };
}
