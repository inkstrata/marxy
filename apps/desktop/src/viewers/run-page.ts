// An HTML page whose own scripts run, after one press the reader makes for that file: the offer and its answer above the
// page, never inside it (a page can draw anything in its own area, a false prompt of Marxy's too), and the frame it runs in.
// Where it is loaded from and what holds it there is the shell's (src-tauri/src/run_page.rs). What was allowed is kept in
// trust.json, and taken back here.
import type { AppShell, RunningPage } from '../app-types.ts';
import { pageText } from '../document/encoding.ts';
import { el } from '../frame/dom.ts';
import { onLockdown } from '../lockdown.ts';
import { notHere } from '../notices/not-here.ts';
import { notify } from '../notices/index.ts';
import type { TrustController } from '../trust/controller.ts';
import { createPageConsole, withConsoleTap, type PageConsole } from './run-console.ts';
import { withShippedFonts } from './run-fonts.ts';

/** What the page asks of trust.json. */
export type RunTrust = Pick<TrustController, 'load' | 'runs' | 'allowRun' | 'onRuns'>;

/** A page typed in or written again runs again once its text has been still this long. */
const STILL_MS = 400;
/** A page shown this long has started: one that never lets go of the window does it at once. */
const STARTED_MS = 1500;
/**
 * The page that is starting, kept across launches. Where the engine runs the page on the window's own thread (WebKit), a
 * script that never ends takes the window with it, and the file would be opened, and run, again at the next start.
 */
const STARTING = 'marxy-run-starting';

const keep = {
  read(): string | null {
    try {
      return localStorage.getItem(STARTING);
    } catch {
      return null;
    }
  },
  write(path: string | null): void {
    try {
      if (path === null) localStorage.removeItem(STARTING);
      else localStorage.setItem(STARTING, path);
    } catch {
      // Without it, a page that hangs the window is run again at the next start, and Source still opens it.
    }
  },
};
/** What was starting when Marxy last ended: read before this launch starts any page. */
let endedStarting: string | null | undefined;

const same = (a: Uint8Array, b: Uint8Array): boolean => a === b || (a.length === b.length && a.every((x, i) => x === b[i]));

export interface PageRunnerOptions {
  readonly shell: Pick<AppShell, 'can' | 'lockdown' | 'runPage' | 'sealsPages'>;
  readonly trust: RunTrust;
  readonly path: string;
  /** The page's text as the reader has it, saved or not. */
  readonly text: () => Uint8Array;
  /** The frame's name for a screen reader. */
  readonly label: () => string;
  readonly pane: () => HTMLElement | undefined;
  /** What `bar` and `frame` give has changed: the page is drawn again. */
  readonly redraw: () => void;
  /** Shows the page's console in the Side; unset where there is no Side to show it in, and the bar offers none. */
  readonly openConsole?: (console: PageConsole) => void;
}

export interface PageRunner {
  /** The page runs, or is about to: `frame` is drawn in place of the sandbox. */
  on(): boolean;
  /** The frame the page runs in, made anew for each place it is drawn; empty until the shell holds the page. */
  frame(): HTMLIFrameElement;
  /** The line above the page: the offer, or that it runs and how to stop it. */
  bar(): HTMLElement;
  /** What the page that runs says and what it is refused; empty until a run starts, and again at each start. */
  readonly console: PageConsole;
  /** The page's text may have changed. */
  again(): void;
  /** The page is no longer on screen: nothing of it runs on. */
  rest(): void;
  destroy(): void;
}

export function createPageRunner(o: PageRunnerOptions): PageRunner {
  const { shell, trust, path } = o;
  if (endedStarting === undefined) endedStarting = keep.read();
  let gone = false;
  /** Whether the engine lets nothing out; null until it has answered. */
  let sealed: boolean | null = null;
  /** Why it does not run though it is allowed: it was starting when Marxy last ended, or the shell would not have it. */
  let held: string | null = endedStarting === path ? 'It was starting when Marxy last stopped, so it was not run again.' : null;
  let running: RunningPage | null = null;
  /** The text `running` was made from. */
  let ran: Uint8Array | null = null;
  /** Counts the asks: an answer to one that was overtaken is let go. */
  let ask = 0;
  const pageConsole = createPageConsole();
  /** The frame last made: only what it says is taken. */
  let shown: HTMLIFrameElement | null = null;
  /** The bar's console button, for its count to be kept while the page stays where it is. */
  let consoleButton: HTMLButtonElement | null = null;
  const consoleWords = (): string => {
    const bad = pageConsole.entries().filter((e) => e.kind === 'error').length;
    return bad > 0 ? `Console (${bad} ${bad === 1 ? 'error' : 'errors'})` : 'Console';
  };
  const listening = new AbortController();
  window.addEventListener(
    'message',
    (e) => {
      if (shown?.contentWindow && e.source === shown.contentWindow) pageConsole.take(e.data);
    },
    { signal: listening.signal },
  );
  const stopCount = pageConsole.onChange(() => {
    if (consoleButton?.isConnected) consoleButton.textContent = consoleWords();
  });
  let still: ReturnType<typeof setTimeout> | undefined;
  let started: ReturnType<typeof setTimeout> | undefined;

  const on = (): boolean => !gone && sealed === true && held === null && trust.runs(path);

  /**
   * The frame holds something else now: the page was led away, by a link or by itself. Nothing off it loads, so what stands
   * there is empty. It is run again when the reader was at work in it; one that leaves by itself would do so for ever.
   */
  function ledAway(f: HTMLIFrameElement, since: number): void {
    if (!on() || !f.isConnected || running?.address !== f.src) return;
    if (document.activeElement === f && performance.now() - since > STARTED_MS) return void start();
    letGo();
    held = 'It went to another address by itself, where nothing loads, so it was stopped.';
    o.redraw();
  }

  function startedNow(): void {
    clearTimeout(started);
    started = undefined;
    if (keep.read() === path) keep.write(null);
  }

  function letGo(): void {
    ask++;
    clearTimeout(still);
    if (started !== undefined) startedNow();
    running?.stop();
    running = null;
    ran = null;
  }

  async function start(): Promise<void> {
    letGo();
    const mine = ask;
    const text = o.text();
    pageConsole.clear();
    try {
      const html = pageText(text);
      const page = await shell.runPage(path, new TextEncoder().encode(withConsoleTap(withShippedFonts(html))));
      if (mine !== ask || !on()) return page.stop();
      running = page;
      ran = text;
    } catch (e) {
      if (mine !== ask) return;
      held = `It could not be run: ${e instanceof Error ? e.message : String(e)}.`;
    }
    o.redraw();
  }

  async function press(): Promise<void> {
    if (!shell.can.runPages) {
      notify({ kind: 'refused', text: notHere('runPages', 'nothing was run.') }, { pane: o.pane() });
      return o.redraw();
    }
    held = null;
    if (endedStarting === path) endedStarting = null;
    if (trust.runs(path)) o.redraw();
    else await trust.allowRun(path, true);
  }

  const button = (words: string, kind: string, press: () => void): HTMLButtonElement => {
    const b = el('button', kind, words);
    b.type = 'button';
    b.addEventListener('click', press);
    return b;
  };

  function bar(): HTMLElement {
    const box = el('div', 'marxy-pagerun-bar');
    const words = el('p', 'marxy-pagerun-words');
    box.append(words);
    if (on()) {
      box.dataset.marxyOn = '';
      words.append(el('b', '', 'This page runs its own scripts, offline.'), ' Everything below this line is the page’s own. A link that leads off it opens nothing.');
      box.append(
        ...(o.openConsole ? [(consoleButton = button(consoleWords(), 'marxy-linkish', () => o.openConsole!(pageConsole)))] : []),
        button('Start again', 'marxy-linkish', () => void start()),
        button('Stop', 'marxy-btn', () => void trust.allowRun(path, false)),
      );
      return box;
    }
    words.append(el('b', '', 'This page’s scripts are not run.'), ' ');
    if (shell.lockdown.why !== null) words.append('Lockdown is on.');
    else if (!shell.can.runPages) words.append('Marxy does not run a page’s scripts here.');
    else if (sealed === false) words.append('This system’s web view leaves a page a way to the network that Marxy cannot close.');
    else if (sealed) {
      if (held !== null) words.append(held, ' ');
      words.append('If you run it, it stays offline and sees only the files in its folder. It then runs each time you open it, until you stop it.');
      if (trust.runs(path)) box.append(button('Do not run it', 'marxy-linkish', () => void trust.allowRun(path, false)));
      box.append(button('Run this page', 'marxy-btn', () => void press()));
    }
    return box;
  }

  function frame(): HTMLIFrameElement {
    const f = document.createElement('iframe');
    f.className = 'marxy-sandbox marxy-pagerun';
    // Nothing is ever added to this. On WebView2 a frame that kept its origin would have every command of Marxy's.
    f.setAttribute('sandbox', 'allow-scripts');
    f.setAttribute('referrerpolicy', 'no-referrer');
    f.setAttribute('title', o.label());
    shown = f;
    if (running) {
      keep.write(path);
      clearTimeout(started);
      started = setTimeout(startedNow, STARTED_MS);
      f.src = running.address;
      const since = performance.now();
      let shown = false;
      f.addEventListener('load', () => {
        if (shown) ledAway(f, since);
        shown = true;
      });
    } else void start();
    return f;
  }

  function changed(): void {
    if (gone) return;
    if (!on()) letGo();
    o.redraw();
  }
  const ends = [
    trust.onRuns((p) => {
      if (p === path) changed();
    }),
    onLockdown(changed),
  ];
  void Promise.all([shell.can.runPages ? shell.sealsPages() : null, trust.load()]).then(([answer]) => {
    sealed = answer;
    changed();
  });

  return {
    on,
    frame,
    bar,
    console: pageConsole,
    again() {
      if (!on()) return;
      clearTimeout(still);
      still = setTimeout(() => {
        if (on() && ran !== null && !same(ran, o.text())) void start();
      }, STILL_MS);
    },
    rest: letGo,
    destroy() {
      gone = true;
      letGo();
      listening.abort();
      stopCount();
      for (const end of ends) end();
    },
  };
}
