// Marxy's own window on Linux and macOS, driven by keys: ten of check:tauri's cases, chosen for what a browser test cannot
// see (the shell's files, a save's bytes on disk, the watch, the window's close button, the keyboard, a second launch).
// `pnpm --filter @marxy/desktop check:tauri` runs it there, on the built app or the one named after it; on Windows that
// command is tauri-check.mjs, which drives WebView2 through many more. Prints PASS or FAIL for each case and ends with the
// number that failed; MARXY_CHECK_SHOTS names a folder for a picture of each. The window has a data folder of its own, and
// nothing of the reader's is read or written, but on macOS the clipboard: a line of the run's own is left in it.
//
// A driver (window-linux.mjs, window-mac.mjs) gives the window; keys are the system's own on both, never made in the page.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newDataFolder, removeDataFolder } from './data-folder.mjs';
import { describeDifference, utf8WithBom } from './real-window-fixtures.mjs';
import { runPageProbe } from './run-page-probe.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const WAIT_MS = 20_000;

/** What `read` gives once `ok` holds of it, or what it gave last: the case then says what it was. */
async function until(read, ok = Boolean, ms = WAIT_MS) {
  for (const end = Date.now() + ms; ; await wait(100)) {
    const value = await read();
    if (ok(value) || Date.now() > end) return value;
  }
}
const need = (ok, why) => {
  if (!ok) throw new Error(why);
};
const quote = (value) => JSON.stringify(value)?.slice(0, 300);

/** A window of Marxy's, and what the cases ask of it. */
export class Marxy {
  /** The second launches of this run that crashed as they ended. */
  crashed = 0;

  constructor(desk, exe, at, window, log) {
    const { app, ev, press, type, askToClose } = window;
    Object.assign(this, { desk, exe, env: window.env, ...at, app, ev, press, type, askToClose, log });
  }

  /**
   * `marxy <file>` a second time: the running window is handed the file and the new process goes. Under X11 about one in two
   * hundred of them crashes as it goes, the file handed over already: tao opens a display on a thread of its own while the
   * process is ending. The first of a run is said and does not fail its case; a second is no chance of that kind, and does.
   */
  async hand(file) {
    const second = spawn(this.exe, [file], { env: this.env, stdio: 'ignore' });
    const end = await Promise.race([new Promise((r) => second.once('exit', (code, signal) => r(signal ?? code))), wait(WAIT_MS).then(() => 'nothing: it was still running')]);
    if (second.exitCode === null && second.signalCode === null) second.kill('SIGKILL');
    if (end === 'SIGSEGV' && process.platform === 'linux' && !this.crashed++) this.log(`NOTE  the second launch for ${basename(file)} crashed as it ended`);
    else need(end === 0, `the second launch ended with ${end}${this.crashed > 1 ? ', as another did in this run' : ''}`);
  }

  /** `text` in the page shown in pane `at`, waited for. */
  async shows(text, at = 0) {
    const read = () => this.ev((n) => document.querySelector(`[data-marxy-pane="${n}"] .marxy-article`)?.innerText ?? '', at);
    const got = await until(read, (t) => t.includes(text));
    need(got.includes(text), `pane ${at} never showed ${quote(text)}, but ${quote(got.slice(0, 120))}`);
  }

  /** Opens `file` by a second launch and waits for `text` of it. */
  async open(file, text) {
    await this.hand(file);
    await this.inFront(file, text);
  }

  /** `file` in front in pane `at` with `text` of it drawn, and ready for a key: the title names it last of all. */
  async inFront(file, text, at = 0) {
    await this.shows(text, at);
    const title = await until(() => this.ev(() => document.title), (t) => t.startsWith(basename(file)));
    need(title.startsWith(basename(file)), `the window's title is ${quote(title)}`);
  }

  async lineOpen() {
    const query = () => this.ev(() => document.activeElement?.matches('#marxy-palette[open] .marxy-palette-query') ?? false);
    need(await until(query), 'the Line did not open with the keyboard in it');
  }

  /**
   * Pane `at` in Source, the caret at the end of the file. The chord is pressed again while nothing comes of it: one pressed
   * while the file is still being opened is dropped (view/rendered-view.ts, `requestSwitchTo`), and Mod+3 asked twice is Source.
   */
  async source(at = 0) {
    const inText = () => this.ev((n) => document.activeElement?.closest(`[data-marxy-pane="${n}"] .cm-content`) != null, at);
    let there = false;
    for (let i = 0; i < 10 && !there; i++) {
      await this.press('Mod+3');
      there = await until(inText, Boolean, 1500);
    }
    need(there, `Source has not the keyboard in pane ${at}`);
    await this.press(this.desk.endOfFile);
  }

  /** `text` typed in pane `at`'s Source and seen there: what comes next must not overtake the keys still on their way. */
  async write(text, at = 0) {
    await this.type(text);
    const read = () => this.ev((n) => document.querySelector(`[data-marxy-pane="${n}"] .cm-content`)?.textContent ?? '', at);
    const got = await until(read, (t) => t.endsWith(text));
    need(got.endsWith(text), `pane ${at}'s Source ends ${quote(got.slice(-40))}`);
  }

  /** Mod+S, and what `file` then holds, once the window counts it as saved: opening another sooner asks about it. */
  async save(file) {
    const before = readFileSync(file);
    await this.press('Mod+s');
    const got = await until(() => readFileSync(file), (bytes) => !bytes.equals(before));
    need(await until(() => this.ev(() => !document.querySelector('[data-marxy-dirty]'))), `${basename(file)} still has the mark of what is not saved`);
    return got;
  }

  /** The newest notice's button named `button`, reached by the notices' own chord and Tab, and pressed with Enter. */
  async answer(button) {
    const on = () => this.ev(() => (document.activeElement?.closest('.marxy-notice') ? document.activeElement.textContent : ''));
    await this.press('Mod+Alt+n');
    let now = await until(on);
    for (let i = 0; i < 4 && now !== button; i++) {
      const before = now;
      await this.press('Tab');
      now = await until(on, (t) => t !== before, 2000);
    }
    need(now === button, `the keyboard never reached ${quote(button)}, but ${quote(now)}`);
    await this.press('Enter');
  }

  file = (name) => join(this.folder, name);

  /** One of Marxy's own files in the data folder, or nothing while it is not there. */
  kept(name) {
    const at = readdirSync(this.data, { recursive: true }).map(String).find((f) => basename(f) === name);
    return at ? readFileSync(join(this.data, at), 'utf8') : '';
  }

  notices = () => this.ev(() => [...document.querySelectorAll('.marxy-notice-text')].map((n) => n.textContent));
}

export const CASES = [
  [
    'the window opens on its file with the keyboard in it: j puts the cursor on a part, and c copies the part to the system clipboard',
    async (m) => {
      await m.shows('Harbour log');
      const window = await until(() => m.ev(() => ({ seen: document.visibilityState, keyboard: document.hasFocus() })), (w) => w.keyboard);
      need(window.seen === 'visible' && window.keyboard, `the window is ${quote(window)}`);
      await m.press('j');
      const cursor = await until(() => m.ev(() => !!document.querySelector('[data-marxy-pane="0"] .marxy-cursor')));
      need(cursor, 'j put the cursor on no part');
      await m.press('c');
      const copied = await until(() => m.desk.clipboard(), (t) => t === m.first);
      need(copied === m.first, `the clipboard holds ${quote(copied)}`);
    },
  ],
  [
    'the Line takes the keyboard and Esc gives it back; # finds a word inside a file, through the shell',
    async (m) => {
      await m.press('Mod+k');
      await m.lineOpen();
      await m.press('Escape');
      const back = await until(() => m.ev(() => !document.querySelector('#marxy-palette[open]') && document.activeElement?.closest('#marxy-palette') === null));
      need(back, 'Esc left the Line open or the keyboard in it');
      await m.press('Mod+k');
      await m.lineOpen();
      await m.type('#quillwort');
      const found = (rows) => rows.length === 1 && rows[0].startsWith('A quillwort by the slip.');
      const rows = await until(() => m.ev(() => [...document.querySelectorAll('#marxy-palette .marxy-palette-row')].map((r) => r.textContent)), found);
      need(found(rows), `the rows are ${quote(rows)}`);
      await m.press('Escape');
    },
  ],
  [
    'a second launch hands its file to the running window and ends',
    async (m) => {
      await m.hand(m.file('release.json'));
      const tree = await until(() => m.ev(() => !!document.querySelector('.marxy-article [data-marxy-reading="tree"]')));
      need(tree, `release.json is not in front; the window's title is ${quote(await m.ev(() => document.title))}`);
      need(m.app.exitCode === null, 'the first launch ended');
    },
  ],
  [
    'an edit typed in Source and saved keeps the file\'s byte order mark and line endings',
    async (m) => {
      const before = readFileSync(m.file('crlf.md'));
      await m.open(m.file('crlf.md'), 'second line');
      await m.source();
      await m.write('ADDED');
      const got = await m.save(m.file('crlf.md'));
      const want = Buffer.concat([before, Buffer.from('ADDED')]);
      need(got.equals(want), describeDifference(got, want));
    },
  ],
  [
    'a file another program saves by a rename over it is read again',
    async (m) => {
      const file = m.file('watched.md');
      await m.open(file, 'The tide is out.');
      // Twice: a save made while the file is still being opened is found by the open itself, the next by the watch alone.
      for (const text of ['The tide has turned.', 'The tide is in.']) {
        writeFileSync(`${file}.tmp`, `# Watched\n\n${text}\n`);
        renameSync(`${file}.tmp`, file);
        await m.shows(text);
      }
    },
  ],
  [
    'an HTML page is drawn in its sealed frame, and its script does not run',
    async (m) => {
      await m.hand(m.file('page.html'));
      const read = () =>
        m.ev(() => {
          const frame = document.querySelector('iframe.marxy-sandbox');
          const page = frame?.contentDocument;
          const heading = page?.querySelector('h1');
          return { sandbox: frame?.getAttribute('sandbox') ?? null, text: page?.body?.innerText.trim() ?? '', tall: Math.round(heading?.getBoundingClientRect().height ?? 0), high: Math.round(frame?.getBoundingClientRect().height ?? 0) };
        });
      const drawn = await until(read, (d) => d.text.includes('Harbour notice') && d.tall > 0);
      need(drawn.sandbox === 'allow-same-origin' && drawn.text === 'Harbour notice\n\nThe channel is narrow.' && drawn.tall > 0 && drawn.high > 0, `the frame holds ${quote(drawn)}`);
    },
  ],
  [
    'an HTML page runs its scripts after one press, with the files beside it, and nothing of it gets out',
    async (m) => {
      const file = m.file('runs/runs.html');
      const probe = await runPageProbe(file);
      try {
        await m.ev(probe.listen);
        await m.hand(file);
        // The page of the case before has a line of its own, with the same button.
        need(await until(() => m.ev(() => document.title), (t) => t.startsWith('runs.html')).then((t) => t.startsWith('runs.html')), 'runs.html never came to the front');
        const bar = () => m.ev(() => document.querySelector('.marxy-run-bar')?.textContent ?? '');
        const press = (words) => m.ev((w) => {
          const button = [...document.querySelectorAll('.marxy-run-bar button')].find((b) => b.textContent === w);
          button?.click();
          return !!button;
        }, words);
        if (process.platform === 'darwin') {
          // WebKit has WebRTC there, and nothing closes it yet.
          const why = await until(bar, (t) => /cannot close/.test(t));
          need(/cannot close/.test(why) && !(await press('Run this page')), `above the page stands ${quote(why)}`);
          return;
        }
        need(await until(() => press('Run this page')), `there is nothing to press; above the page stands ${quote(await bar())}`);
        const ran = await until(() => m.ev(probe.said));
        need(ran, 'the page never ran');
        const wrong = await probe.wrong(ran, await m.ev(probe.sealed));
        need(wrong.length === 0, wrong.join('; '));
        need(!(await m.ev(() => window.__TAURI_INTERNALS__.invoke('is_fullscreen'))), 'the page gave the window a command');
        const kept = await until(() => m.kept('trust.json'), (t) => t.includes('runs.html'));
        need(kept.includes('runs.html'), `trust.json holds ${quote(kept)}`);
        need(await press('Stop'), 'there is no Stop');
        need(await until(() => m.ev(() => !document.querySelector('iframe.marxy-run') && !!document.querySelector('iframe.marxy-sandbox'))), 'Stop left it running');
      } finally {
        probe.close();
      }
    },
  ],
  [
    'a picture beside the open file is drawn from the disk, and a file the reader did not open is refused',
    async (m) => {
      await m.open(m.file('pictured.md'), 'Pictured');
      const width = await until(() => m.ev(() => document.querySelector('.marxy-article img')?.naturalWidth ?? 0));
      need(width === 128, `the picture is ${width} px wide`);
      const asked = await m.ev(async (paths) => {
        const ask = async (path) => {
          const src = document.querySelector('.marxy-article img').src;
          const file = await fetch(`${src.slice(0, src.lastIndexOf('/') + 1)}${encodeURIComponent(path)}`).then((r) => r.status, () => 'no answer');
          const bytes = await window.__TAURI_INTERNALS__.invoke('read_file', { path }).then(() => 'read', (e) => e?.code ?? String(e));
          return { file, bytes };
        };
        return [await ask(paths[0]), await ask(paths[1])];
      }, [m.file('mark.png'), m.outside]);
      need(asked[0].file === 200 && asked[0].bytes === 'read' && asked[1].file === 403 && asked[1].bytes === 'outside', `the open picture and the closed file answer ${quote(asked)}`);
    },
  ],
  [
    'HTML in a document is held back until the reader asks for it, and the answer is kept on disk',
    async (m) => {
      await m.open(m.file('asks.md'), 'Before the question');
      const drawn = () => m.ev(() => !!document.querySelector('[data-marxy-pane="0"] .marxy-article details'));
      const asked = await until(m.notices, (n) => n.some((t) => /HTML/.test(t)));
      need(asked.some((t) => /HTML/.test(t)) && !(await drawn()), `the notices are ${quote(asked)}, the HTML ${(await drawn()) ? 'drawn' : 'held'}`);
      await m.answer("Show this document's HTML");
      need(await until(drawn), 'the HTML was not drawn after the answer');
      const kept = await until(() => m.kept('trust.json'), (t) => t.includes('asks.md'));
      need(kept.includes('asks.md'), `trust.json holds ${quote(kept)}`);
    },
  ],
  [
    'a file opened beside another has the keyboard, and a save there writes that file alone',
    async (m) => {
      const [left, right] = ['left.md', 'right.md'].map(m.file);
      const before = readFileSync(left);
      await m.open(right, 'On the right');
      await m.open(left, 'On the left');
      await m.press('Mod+Alt+\\');
      await m.lineOpen();
      await m.type('right.md');
      const row = await until(() => m.ev(() => document.querySelector('#marxy-palette .marxy-palette-row')?.textContent ?? ''), (t) => t.includes('right.md'));
      need(row.includes('right.md'), `the first row is ${quote(row)}`);
      await m.press('Enter');
      await m.inFront(right, 'On the right', 1);
      await m.shows('On the left', 0);
      await m.source(1);
      await m.write('BESIDE', 1);
      const got = (await m.save(right)).toString();
      need(got === '# Right\n\nOn the right.\nBESIDE' && readFileSync(left).equals(before), `the right file is ${quote(got)}, the left ${readFileSync(left).equals(before) ? 'as it was' : 'changed'}`);
      await m.press('Mod+Shift+\\');
      need(await until(() => m.ev(() => !document.querySelector('[data-marxy-pane="1"]'))), 'the second pane did not close');
    },
  ],
  [
    'the close button asks about what is not saved and the window stays; once answered it goes, the file as it was',
    async (m) => {
      const file = m.file('unsaved.md');
      const before = readFileSync(file);
      await m.open(file, 'Not to be lost.');
      await m.source();
      await m.write('NEVER-SAVED');
      await m.askToClose();
      const asks = /unsaved\.md has changes that are not saved/;
      const asked = await until(m.notices, (n) => n.some((t) => asks.test(t)));
      need(asked.some((t) => asks.test(t)), `the notices are ${quote(asked)}`);
      need(m.app.exitCode === null, 'the window went before it was answered');
      await m.answer('Close without saving');
      const code = await until(() => m.app.exitCode, (c) => c !== null);
      need(code === 0, `the app ended with ${code ?? 'nothing: it is still running'}`);
      need(readFileSync(file).equals(before), 'the file was written');
    },
  ],
];

const PNG = fileURLToPath(new URL('../src-tauri/icons/128x128.png', import.meta.url));

/** The files the cases open, written new for each run, in a folder nothing else is in; and one beside it no reader opens. */
function writeFiles(root) {
  const folder = join(root, 'log');
  mkdirSync(folder);
  // New each time: the clipboard may still hold what the last run copied.
  const first = `The first page, ${Date.now()}.`;
  const files = {
    'start.md': `# Harbour log\n\n${first}\n`,
    'found.md': '# Found\n\nA quillwort by the slip.\n',
    'release.json': '{ "name": "tidemark", "parts": [1, 2, 3] }\n',
    'crlf.md': utf8WithBom('# Crlf\r\n\r\nsecond line\r\n'),
    'watched.md': '# Watched\n\nThe tide is out.\n',
    'page.html': '<!doctype html><h1>Harbour notice</h1><p>The channel is narrow.</p><script>document.body.textContent = "the script ran"</script>',
    'pictured.md': '# Pictured\n\n![the mark](mark.png)\n',
    'asks.md': '# Asks\n\nBefore the question.\n\n<details><summary>More</summary>\n\nHeld back.\n\n</details>\n',
    'left.md': '# Left\n\nOn the left.\n',
    'right.md': '# Right\n\nOn the right.\n',
    'unsaved.md': '# Unsaved\n\nNot to be lost.\n',
  };
  for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text);
  copyFileSync(PNG, join(folder, 'mark.png'));
  const outside = join(root, 'outside.txt');
  writeFileSync(outside, 'never opened');
  return { folder, outside, first };
}

/** Runs the cases whose names hold `only` on the app at `exe`; the number that failed. */
export async function checkWindow({ exe, openDesk, only = '', log = console.log }) {
  // The system's own spelling of the folder, as the shell answers with it (macOS's temporary folder is behind a link).
  const root = realpathSync(newDataFolder('marxy-window-'));
  const data = realpathSync(newDataFolder('marxy-data-'));
  // Wide enough for two panes.
  writeFileSync(join(data, 'window.json'), JSON.stringify({ x: 40, y: 40, width: 1160, height: 840, maximized: false }));
  const at = { ...writeFiles(root), data };
  let desk;
  let window;
  let failed = 0;
  let passed = 0;
  try {
    desk = await openDesk();
    window = await desk.open(exe, join(at.folder, 'start.md'), { MARXY_DATA_DIR: data });
    const marxy = new Marxy(desk, exe, at, window, log);
    const cases = CASES.filter(([n]) => n.includes(only));
    for (const [name, run] of cases) {
      const started = Date.now();
      let why = '';
      try {
        // What a case that failed left open is closed, so it fails alone.
        for (let i = 0; i < 2; i++) await marxy.press('Escape');
        await run(marxy);
        passed++;
      } catch (error) {
        why = ` · ${String(error?.message ?? error).replace(/\s*\n\s*/g, ' | ')}`;
        failed++;
        const shots = process.env.MARXY_CHECK_SHOTS;
        if (shots) await window.shot(join(shots, `window-check-${failed}.png`)).catch(() => {});
      }
      log(`${why ? 'FAIL' : 'PASS'}  ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)${why}`);
      if (window.app.exitCode !== null) break;
    }
    const unrun = cases.length - passed - failed;
    if (unrun) log(`FAIL  the app ended with ${window.app.exitCode} before the last ${unrun} of the cases`);
    failed += unrun;
    log(`${passed} PASS, ${failed} FAIL`);
  } finally {
    await window?.kill();
    await desk?.close();
    await removeDataFolder(data);
    await removeDataFolder(root);
  }
  return failed;
}

/** `check:tauri` off Windows: the app named in `args`, or the one the system's driver knows; ends with the cases that failed. */
export async function main([named]) {
  const { appToDrive, openDesk } = process.platform === 'darwin' ? await import('./window-mac.mjs') : await import('./window-linux.mjs');
  const exe = named ?? appToDrive();
  if (!existsSync(exe)) {
    console.error(`check:tauri: there is no ${exe}: run pnpm --filter @marxy/desktop build first`);
    return 1;
  }
  return checkWindow({ exe, openDesk });
}
