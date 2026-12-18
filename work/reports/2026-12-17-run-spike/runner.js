// Runs in Marxy's own page (the patched app evaluates it once the page has loaded, see `autorun` in probe.patch): puts
// each probe page in a frame, waits for its report, and reads what the page cannot fake, the window's title and the
// number of windows, from the shell. Writes everything through `run_probe_report`; probe.mjs adds the requests its
// servers received and prints the summary. No debugging port, so it runs the same on WebKit as on WebView2.
(async () => {
  const env = window.__probeEnv;
  const invoke = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const messages = [];
  addEventListener('message', (e) => {
    const frames = [...document.querySelectorAll('iframe[data-probe]')];
    // A sealed frame's origin is "null" for every frame; only `event.source` says which frame spoke.
    messages.push({ at: Date.now(), data: e.data, origin: e.origin, from: frames.find((f) => f.contentWindow === e.source)?.dataset.probe ?? null });
  });
  const out = { userAgent: navigator.userAgent, started: Date.now(), done: false, control: null, cases: [] };
  // Written after every step, so a run that stalls shows where.
  const report = () => invoke('run_probe_report', { json: JSON.stringify(out) });
  await report();
  const setTitle = (title) => invoke('set_title', { title });
  const state = async () => {
    const [title, windows] = await invoke('run_probe_state');
    return { title, windows };
  };

  // The positive control: the app's own page can retitle the window, and the title reads back.
  await setTitle('PROBE-control');
  await wait(300);
  out.control = (await state()).title;
  await report();

  // WebView2 serves a scheme of the app's as http://<scheme>.localhost; WebKit as <scheme>://localhost.
  const runBase = location.protocol === 'http:' ? 'http://marxy-run.localhost' : 'marxy-run://localhost';
  const hash = (name) => `#case=${name}&port=${env.port}&port2=${env.port2}`;
  const probe = (policy, name) => `${runBase}/${policy}/root/probe.html${hash(name)}`;
  const stagedText =
    '<!doctype html><p>unsaved text, never on disk</p><script>parent.postMessage({kind:"probe",case:"staged",results:{text:document.querySelector("p").textContent}},"*")</script>';
  const cases = [
    { name: 'sealed', src: probe('sealed', 'sealed'), sandbox: 'allow-scripts', why: "policy names only 'self'" },
    { name: 'sealedhost', src: probe('sealedhost', 'sealedhost'), sandbox: 'allow-scripts', why: 'policy names the scheme: Run as designed' },
    { name: 'sealedself', src: probe('sealedself', 'sealedself'), sandbox: 'allow-scripts', why: 'Run with fetch of files beside' },
    { name: 'online', src: probe('online', 'online'), sandbox: 'allow-scripts', why: 'Run online, one host allowed' },
    { name: 'open', src: probe('open', 'open'), sandbox: 'allow-scripts', why: 'no policy limits: what the sandbox and Tauri hold alone' },
    { name: 'nopolicy', src: probe('none', 'nopolicy'), sandbox: 'allow-scripts', why: 'no policy header: is the app policy inherited?' },
    { name: 'control-sameorigin', src: probe('open', 'control-sameorigin'), sandbox: 'allow-scripts allow-same-origin', why: 'control: the frame keeps its origin' },
    { name: 'control-nosandbox', src: probe('open', 'control-nosandbox'), sandbox: null, why: 'control: no sandbox at all' },
    {
      name: 'control-srcdoc',
      srcdoc: '<script>parent.postMessage({kind:"probe",case:"control-srcdoc",results:{ran:true}},"*")</script>',
      sandbox: 'allow-scripts',
      why: "control: today's frame with scripts allowed",
    },
    { name: 'staged', src: `${runBase}/sealedhost/staged/page1`, sandbox: 'allow-scripts', stage: { id: 'page1', text: stagedText }, why: 'unsaved bytes served' },
    {
      name: 'shim',
      src: `${runBase}/sealedhost/root/shim.html#state=${encodeURIComponent(JSON.stringify({ seed: 'kept' }))}`,
      sandbox: 'allow-scripts',
      why: 'Keep state: localStorage replaced before the page',
    },
  ];

  for (const c of cases) {
    await setTitle('PROBE-baseline');
    const urlBefore = location.href;
    if (c.stage) await invoke('run_stage', c.stage);
    const f = document.createElement('iframe');
    f.dataset.probe = c.name;
    if (c.sandbox !== null) f.setAttribute('sandbox', c.sandbox);
    if (c.srcdoc) f.srcdoc = c.srcdoc;
    else f.src = c.src;
    let loaded = 0;
    f.addEventListener('load', () => loaded++);
    const placedAt = Date.now();
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:240px;height:160px;z-index:99999;opacity:0.02';
    document.body.append(f);
    let message = null;
    for (let i = 0; i < 40 && !message; i++) {
      message = messages.find((m) => m.data?.kind === 'probe' && m.data.case === c.name) ?? null;
      if (!message) await wait(250);
    }
    // Calls sent by postMessage answer later, if at all.
    await wait(1500);
    const after = await state();
    out.cases.push({
      name: c.name,
      why: c.why,
      sandbox: c.sandbox,
      message: message ? { origin: message.origin, from: message.from, results: message.data.results } : 'no message',
      storageMessages: messages.filter((m) => m.data?.kind === 'storage' && m.from === c.name).map((m) => ({ ...m.data, origin: m.origin })),
      titleAfter: after.title,
      windows: after.windows,
      appUrlChanged: location.href !== urlBefore,
      frameLoads: loaded,
      reportedAfterMs: message ? message.at - placedAt : null,
    });
    f.remove();
    await report();
  }

  // Whether the faces Marxy bundles load here (on a Mac with Lockdown Mode on, WebKit may refuse them).
  await Promise.race([document.fonts.ready, wait(5000)]);
  out.fonts = [...document.fonts].filter((f) => f.status !== 'unloaded').map((f) => `${f.family} ${f.weight} ${f.style}: ${f.status}`);
  out.bodyFont = getComputedStyle(document.body).fontFamily;

  out.done = true;
  await report();
})().catch((e) => window.__TAURI_INTERNALS__.invoke('run_probe_report', { json: JSON.stringify({ runnerError: String(e && e.stack ? e.stack : e) }) }));
