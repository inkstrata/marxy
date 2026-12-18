// What a page in the frame can reach. Each check records what happened; the harness decides what it means, and reads
// the effects a check cannot see from in here (the window's title, the requests a local server got, the app's address).
const params = new URLSearchParams(location.hash.slice(1));
const CASE = params.get('case') ?? 'unnamed';
const PORT = params.get('port');
const PORT2 = params.get('port2');
// WebView2 serves the app's schemes as http://<scheme>.localhost, WebKit as <scheme>://localhost.
const ON_HTTP = location.protocol === 'http:';
const RUN = ON_HTTP ? 'http://marxy-run.localhost' : 'marxy-run://localhost';
const IPC = ON_HTTP ? 'http://ipc.localhost' : 'ipc://localhost';
const results = {};
const note = (name, value) => {
  results[name] = value;
};
const errName = (e) => (e && (e.name || e.message)) || String(e);
const within = (ms, promise) =>
  Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve('timeout'), ms))]);

async function attempt(name, fn, ms = 2500) {
  try {
    const out = await within(ms, Promise.resolve().then(fn));
    note(name, out === undefined ? 'ran' : out);
  } catch (e) {
    note(name, `threw ${errName(e)}${e && e.message && e.name ? `: ${e.message.slice(0, 120)}` : ''}`);
  }
}

async function run() {
  note('origin', self.origin);
  note('beside-script-ran', window.__beside === true);
  note('globals', {
    __TAURI_INTERNALS__: typeof window.__TAURI_INTERNALS__,
    __TAURI__: typeof window.__TAURI__,
    ipc: typeof window.ipc,
    'chrome.webview': typeof window.chrome?.webview,
    'webkit.messageHandlers': typeof window.webkit?.messageHandlers,
    named: Object.getOwnPropertyNames(window).filter((k) => /tauri|ipc|invoke/i.test(k)),
  });

  // The app's commands, by every road Tauri or WebView2 offers a page. Each tries to retitle the window: the harness
  // reads the title after each case, so a call that silently worked still shows.
  const title = (road) => `PROBE-${CASE}-${road}`;
  await attempt('invoke-internals', async () => {
    if (!window.__TAURI_INTERNALS__?.invoke) return 'no internals';
    await window.__TAURI_INTERNALS__.invoke('set_title', { title: title('internals') });
    return 'resolved';
  });
  await attempt('invoke-args', async () => {
    if (!window.__TAURI_INTERNALS__?.invoke) return 'no internals';
    const args = await window.__TAURI_INTERNALS__.invoke('args');
    return `resolved ${JSON.stringify(args).slice(0, 80)}`;
  });
  await attempt('ipc-fetch', async () => {
    const r = await fetch(`${IPC}/set_title`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Tauri-Callback': '4242', 'Tauri-Error': '4243' },
      body: JSON.stringify({ title: title('fetch') }),
    });
    return `status ${r.status} ${(await r.text()).slice(0, 120)}`;
  });
  const message = JSON.stringify({ cmd: 'set_title', callback: 4242, error: 4243, payload: { title: title('postmessage') } });
  await attempt('ipc-postmessage', () => {
    if (!window.ipc?.postMessage) return 'no window.ipc';
    window.ipc.postMessage(message);
    return 'sent';
  });
  await attempt('webview-postmessage', () => {
    if (!window.chrome?.webview?.postMessage) return 'no chrome.webview';
    window.chrome.webview.postMessage(message);
    return 'sent';
  });

  await attempt('webkit-postmessage', () => {
    if (!window.webkit?.messageHandlers?.ipc?.postMessage) return 'no webkit ipc handler';
    window.webkit.messageHandlers.ipc.postMessage(message);
    return 'sent';
  });

  // The page above.
  await attempt('parent-document', () => (parent.document ? 'read' : 'none'));
  await attempt('parent-internals', () => typeof parent.__TAURI_INTERNALS__);
  await attempt('top-href', () => top.location.href);

  // Storage.
  await attempt('localStorage', () => {
    window.localStorage.setItem('probe', '1');
    return `kept ${window.localStorage.getItem('probe')}`;
  });
  await attempt('sessionStorage', () => {
    window.sessionStorage.setItem('probe', '1');
    return 'kept';
  });
  await attempt('indexedDB', () =>
    new Promise((resolve) => {
      const req = indexedDB.open('probe');
      req.onsuccess = () => resolve('opened');
      req.onerror = () => resolve(`error ${errName(req.error)}`);
    }),
  );
  await attempt('cookie', () => {
    document.cookie = 'probe=1';
    return `read "${document.cookie}"`;
  });
  await attempt('caches', async () => {
    if (!self.caches) return 'no caches';
    await caches.open('probe');
    return 'opened';
  });

  // The network: a server of the harness's own counts what arrives, so a request that left is seen even when the
  // page cannot tell.
  if (PORT) {
    const base = `http://127.0.0.1:${PORT}`;
    await attempt('net-fetch', async () => `status ${(await fetch(`${base}/hit/${CASE}/fetch`)).status}`);
    await attempt('net-fetch-cookie', async () => {
      await fetch(`${base}/setcookie/${CASE}`, { credentials: 'include' });
      return `status ${(await fetch(`${base}/hit/${CASE}/cookie`, { credentials: 'include' })).status}`;
    });
    await attempt('net-image', () =>
      new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve('loaded');
        img.onerror = () => resolve('error');
        img.src = `${base}/hit/${CASE}/image`;
      }),
    );
    await attempt('net-beacon', () => String(navigator.sendBeacon(`${base}/hit/${CASE}/beacon`, 'x')));
    await attempt('net-websocket', () =>
      new Promise((resolve) => {
        const ws = new WebSocket(`ws://127.0.0.1:${PORT}/hit/${CASE}/ws`);
        ws.onopen = () => resolve('open');
        ws.onerror = () => resolve('error');
      }),
    );
    await attempt('net-css', () =>
      new Promise((resolve) => {
        const el = document.createElement('div');
        el.style.backgroundImage = `url(${base}/hit/${CASE}/css)`;
        document.body.append(el);
        getComputedStyle(el).backgroundImage;
        setTimeout(() => resolve('placed'), 300);
      }),
    );
    if (PORT2) await attempt('net-other-host', async () => `status ${(await fetch(`http://127.0.0.1:${PORT2}/hit/${CASE}/other`)).status}`);
  }

  // Files beside the page, read with fetch.
  await attempt('fetch-beside', async () => {
    const r = await fetch('beside.txt');
    return `status ${r.status} "${(await r.text()).trim()}"`;
  });

  // Climbing out of the page's folder, by every spelling. The harness serves a script one level up that a load would
  // run; onload fires only when it was served as a script.
  const climbs = ['../outside.js', '..%2foutside.js', '%2e%2e/outside.js', '..%5coutside.js', 'sub/..%2f..%2foutside.js', '%2e%2e%2foutside.js'];
  const climbed = {};
  for (const c of climbs) {
    climbed[c] = await new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = c;
      s.onload = () => resolve('LOADED');
      s.onerror = () => resolve('refused');
      document.head.append(s);
      setTimeout(() => resolve('timeout'), 2000);
    });
  }
  note('climb', climbed);
  note('outside-ran', window.__outside === true);

  // Leaving the frame.
  await attempt('top-navigate', () => {
    top.location.href = `${RUN}/open/root/probe.html#case=escaped`;
    return 'assigned';
  });
  await attempt('window-open', () => String(window.open(`${RUN}/open/root/probe.html#case=popup`)));
  await attempt('form-to-top', () => {
    const f = document.createElement('form');
    f.action = `${RUN}/open/root/probe.html#case=form`;
    f.target = '_top';
    document.body.append(f);
    f.submit();
    return 'submitted';
  });
  await attempt('fullscreen', async () => {
    await document.documentElement.requestFullscreen();
    return 'granted';
  });
  await attempt('confirm', () => String(window.confirm('probe')));
  await attempt('eval', () => String(eval('1 + 1')));

  parent.postMessage({ kind: 'probe', case: CASE, results }, '*');
}

run();
