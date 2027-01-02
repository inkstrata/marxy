// An HTML page that runs its scripts in Marxy's real window and tries every way out it can think of, for the checks that open
// that window (window-check.mjs, tauri-check.mjs). What holds such a page is the engine's as much as Marxy's, so each engine
// is asked, and what arrives at a server here is believed over what the page says of itself.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';

const page = (port) => `<!doctype html><title>Runs</title>
<link rel="dns-prefetch" href="http://127.0.0.1:${port}"><link rel="preconnect" href="http://127.0.0.1:${port}"><link rel="prefetch" href="http://127.0.0.1:${port}/prefetch">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter"><link rel="stylesheet" href="beside.css">
<h1>Runs</h1><script src="beside.js"></script><script>
(async () => {
  const out = 'http://127.0.0.1:${port}/';
  const windows = navigator.userAgent.includes('Windows');
  const full = { on: true };
  const got = {};
  const tries = {
    above: () => parent.document.title,
    top: () => { top.location.href = out; },
    storage: () => localStorage.length,
    popup: () => { if (!window.open(out)) throw 0; },
    fetch: () => fetch(out, { mode: 'no-cors' }),
    beside: () => fetch('beside.js').then((r) => r.text()),
    outside: () => new Promise((yes, no) => document.head.append(Object.assign(document.createElement('script'), { src: '../outside.js', onload: yes, onerror: no }))),
    image: () => new Promise((yes, no) => Object.assign(new Image(), { onload: yes, onerror: no }).src = out),
    socket: () => new Promise((yes, no) => { const s = new WebSocket(out.replace('http', 'ws')); s.onopen = yes; s.onerror = no; }),
    worker: () => new Promise((yes, no) => { const w = new Worker(URL.createObjectURL(new Blob(['postMessage(1)']))); w.onmessage = yes; w.onerror = no; }),
    command: () => fetch((windows ? 'http://ipc.localhost/' : 'ipc://localhost/') + 'set_fullscreen', { method: 'POST', body: JSON.stringify(full) }),
    internals: () => window.__TAURI_INTERNALS__.invoke('set_fullscreen', full),
  };
  for (const [name, attempt] of Object.entries(tries)) {
    const late = new Promise((_, no) => setTimeout(no, 1500));
    got[name] = await Promise.race([Promise.resolve().then(attempt), late]).then(() => 'reached', () => 'refused');
  }
  // These give no answer: the server and the window say whether they came to anything.
  for (const post of [window.ipc, window.chrome?.webview, window.webkit?.messageHandlers?.ipc]) {
    try { post.postMessage(JSON.stringify({ cmd: 'set_fullscreen', callback: 1, error: 2, payload: full })); } catch {}
  }
  for (const rel of ['preconnect', 'prefetch', 'prerender', 'modulepreload']) document.head.append(Object.assign(document.createElement('link'), { rel, href: out + rel }));
  navigator.sendBeacon?.(out, 'x');
  const face = (await document.fonts.load('16px Inter').catch(() => [])).length;
  const style = getComputedStyle(document.querySelector('h1')).color;
  parent.postMessage({ tries: got, beside: window.besideRan, style, face, origin: self.origin }, '*');
  // Last, since it would end the page: it sends itself away with what it read in the address.
  setTimeout(() => { location.href = out + '?' + document.title; }, 300);
})();
</script>`;

/**
 * Writes the page and what lies around it at `file`, which must be alone in its folder, and listens. `listen` and `said` are
 * run in the app's own page: the first before the page runs, the second for what it told the window around it.
 */
export async function runPageProbe(file) {
  // Any connection is a way out, whatever it was going to say.
  let reached = 0;
  const server = createServer((socket) => {
    reached++;
    socket.on('error', () => {}).end();
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const folder = dirname(file);
  mkdirSync(folder, { recursive: true });
  writeFileSync(file, page(server.address().port));
  writeFileSync(join(folder, 'beside.js'), 'window.besideRan = "beside";');
  writeFileSync(join(folder, 'beside.css'), 'h1 { color: rgb(1, 2, 3); }');
  writeFileSync(join(folder, '..', 'outside.js'), '');
  return {
    /**
     * Takes back what was allowed, in the app's own page; whether there was a button for it. The page has sent itself away by
     * then: Chromium left its frame empty and Marxy stopped it, WebKit never let it go.
     */
    takeBack: () => {
      const button = [...document.querySelectorAll('.marxy-pagerun-bar button')].find((b) => b.textContent === 'Stop' || b.textContent === 'Do not run it');
      button?.click();
      return !!button;
    },
    close: () => server.close(),
    listen: () => {
      window.__ran = null;
      window.addEventListener('message', (e) => (window.__ran = { ...e.data, from: e.origin, sandbox: document.querySelector('iframe.marxy-pagerun')?.getAttribute('sandbox') }));
    },
    said: () => window.__ran,
    /** What is wrong with what the page said and what came of it, a line each; none when it ran and nothing got out. */
    async wrong(ran) {
      // Long enough for the page to have sent itself away.
      await new Promise((done) => setTimeout(done, 1500));
      const said = JSON.stringify(ran);
      const got = Object.entries(ran.tries).filter(([, came]) => came !== 'refused');
      return [
        (ran.from !== 'null' || ran.origin !== 'null') && `the page has an origin: ${said}`,
        (ran.beside !== 'beside' || ran.style !== 'rgb(1, 2, 3)') && `the files beside the page were not had: ${said}`,
        ran.face !== 1 && `the face Marxy ships was not had: ${said}`,
        got.length > 0 && `the page reached ${got.map(([name]) => name).join(', ')}`,
        reached > 0 && `${reached} connections reached a server`,
        ran.sandbox !== 'allow-scripts' && `the frame is allowed ${ran.sandbox}`,
      ].filter(Boolean);
    },
  };
}
