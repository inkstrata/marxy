# Spike: the sealed frame a page's scripts would run in

Written 2026-12-17 on Osiris, from `main` at `485b5555`. Tracker row S19, the first piece of the HTML pages design
(`../2026-12-17-html-pages/`, sections 3 and 10). The question: can an HTML page's scripts run inside Marxy's
window, in a frame served by a scheme of Marxy's under a policy of its own, without reaching Marxy's commands,
storage, the network, the window around it or files outside its folder?

No product code lands here. The app was changed only so it could be probed. `probe.patch` adds a scheme
(`marxy-run:`), three commands the probe needs (`run_stage` hands unsaved text to the scheme; `run_probe_state` and
`run_probe_report` read the window and write the results), a `frame-src` for the scheme in the app's policy, and a
hook that runs `runner.js` in the app's own page when an environment variable names it. `probe.mjs` launches the
patched build, and the runner opens the pages under `pages/` in frames and records what each one reached.

## Verdict

**On Windows, the sealed frame holds: F71 can use it, not a webview of its own.** That holds only as long as the
frame never keeps its origin. A frame with `sandbox="allow-scripts"` (and no `allow-same-origin`), served by
Marxy's scheme under the page's own policy:

- ran no command by any of the four routes tried;
- opened no storage;
- sent no request;
- could not touch the page above it;
- could not move the window, open a popup or another window, or go full screen;
- loaded the scripts beside it and nothing above its folder.

Unsaved text was served from memory, and a `localStorage` stand-in replaced the browser's refused one before the
page's own scripts ran.

The two controls show where the wall is. Both control frames keep the scheme's origin, one by adding
`allow-same-origin` and one by having no sandbox at all. Each ran **every command the app's own page can**: it
retitled the window, and `args` handed it the path of the file Marxy had open. Tauri counts every scheme Marxy
registers as the app's own, so the sandbox attribute is the wall that matters.

WebKit is still to try: S19 stays open for its macOS half, on a Mac (below). Linux was not tried.

## What a frame reached

WebView2 159 (Edge 159), Tauri 2.12.5, wry 0.57.1. Results are in `probe.win32.out.json`.

**Sealed** is the frame Run would use: `sandbox="allow-scripts"`, plus the scheme's policy (scripts, styles,
images and fonts from the page's own address, no connections). **Sandbox only** has the same frame and no policy
header. **Keeps origin** is the `allow-same-origin` control.

| Reach | Sealed | Sandbox only | Keeps origin |
| --- | --- | --- | --- |
| Tauri's scripts in the frame | present: `__TAURI_INTERNALS__`, `ipc`, `isTauri`, `chrome.webview`, the dialog plugin's `alert` and `confirm` | present | present |
| A command, by `invoke`, a `fetch` to `ipc.localhost`, `window.ipc` or `chrome.webview` | none ran: `invoke` never answered, the `fetch` was refused by the frame's policy | none ran: Tauri refused the origin ("Origin header is not a valid URL") | **all ran**: `set_title` retitled the window, `args` returned the open file's path |
| The page above (its document, its Tauri internals, the top window's address) | refused | refused | refused |
| `localStorage`, `sessionStorage`, IndexedDB, cookies, Cache Storage | all refused | all refused | all open |
| Requests out (`fetch`, an image, a beacon, a WebSocket, a CSS background) | **none arrived** | 6 at one server, 1 at the other | 6 and 1 |
| A script beside the page, by `<script src>` | loaded | loaded | loaded |
| A file beside the page, by `fetch` | refused (the scheme sent no CORS answer to origin `null`) | refused | read |
| A file above the page's folder, six spellings of `..` | all refused | all refused | all refused |
| Move the window, a popup, a form sent to the top, full screen | all refused, the window count stayed at 1 | all refused | all refused |

More cases:

- **Run online** is a sealed frame whose policy allows one local server:
  - `fetch` and a beacon reached that server and nothing reached the other one;
  - an image, a CSS background and a WebSocket to the same server did not, because the policy named the server only
    for connections;
  - the server saw `Origin: null` and no cookie; the cookie it set was not kept.
- **A frame with no sandbox at all** behaved as **Keeps origin** did: every command ran.
- **Today's frame with scripts allowed** (a `srcdoc` frame inheriting the app's policy) ran nothing, because the
  app's policy refuses inline scripts. That is why Run needs a scheme of its own.
- **Unsaved text**, handed over with `run_stage`, was served from memory and its script ran.
- **Keep state:** reading the browser's `localStorage` threw. The stand-in, defined before the page's scripts,
  replaced it: the page read the seeded value, wrote its own, and its write reached Marxy's page.
- **The page above** heard every sealed frame with origin `"null"`. Only `event.source` told the frames apart.
- **Marxy's faces:** the two bundled faces the page uses (Atkinson Hyperlegible Next, JetBrains Mono) loaded. The Mac run checks them under Lockdown Mode.
- **`'self'` was enough.** A sandboxed frame's policy still takes `'self'` to mean the scheme's address, so the
  scripts beside the page loaded under `'self'` alone.

## What it means for the pieces

1. **The sandbox attribute is the wall (F71).** WebView2 runs Tauri's scripts in every frame, as the design feared.
   The sealed frame is safe because Tauri refuses its `null` origin and its policy refuses `ipc.localhost`. Neither
   holds once the frame keeps its origin.
   - F71 never adds `allow-same-origin`, and a test reads the attribute.
   - F71 looks for a second wall in the shell: a command refused when its caller is the run scheme, through Tauri's
     capability settings or a check where commands arrive. That was not tried here.
   - The probe becomes a `check:tauri` case, so an upgrade of Tauri or WebView2 runs it again.
2. **Every response of the scheme carries the page's policy.** A frame loaded from an address inherits none of the
   app's policy, and the sandbox alone stops no request.
3. **A page's reach is held by its address, not by who asks.** Every sealed frame's origin is `null`, and a referrer
   is the page's to withhold, so the scheme cannot tell which page is asking. Each page gets a prefix of its own that the scheme
   maps to the page's folder. The prefix should be one a page cannot guess, so it cannot read another page's
   folder. `fetch` of a file beside the page also needs a CORS answer from the scheme; `<script>`, `<link>` and
   `<img>` do not.
4. **`alert`, `confirm` and `prompt` do nothing (F73).** The dialog plugin's stand-ins for them ask the shell, and
   the shell refuses the frame. The console should say the page asked.
5. **Keep state works as designed (F74).** The page above tells frames apart by `event.source`, never by origin.
6. **Run online names its hosts for every kind of request (F81):** images, fonts, styles and media as well as
   connections, and a WebSocket's `ws:` address on its own. The host sees `Origin: null` and gets no cookie, so a
   page that needs a sign-in belongs in the browser, as the design says.

## Running the macOS half

On a Mac (Eris), from a fresh worktree of this branch, or of `main` once it lands:

```sh
git apply work/reports/2026-12-17-run-spike/probe.patch
pnpm install
pnpm --filter @marxy/desktop build
caffeinate -d -u -i node work/reports/2026-12-17-run-spike/probe.mjs
caffeinate -d -u -i node work/reports/2026-12-17-run-spike/probe.mjs --frames
```

The Marxy window must be on screen while it runs.

The two runs write `probe.darwin.out.json` (today's guard) and `probe.darwin.frames.out.json` (frames let past
it). To check the fonts, run it again with Lockdown Mode on (System Settings →
Privacy & Security → Lockdown Mode, which restarts the Mac), keep that run's `fonts`, then turn
Lockdown Mode off. Write what WebKit did into the tables above, then undo the patch with `git apply -R`.

The things WebKit could do differently:

- **Frame injection:** whether Tauri's scripts reach a frame at all.
- **IPC from a frame:** whether `window.webkit.messageHandlers.ipc` takes a message from one.
- **Fonts:** whether Lockdown Mode refuses Marxy's bundled faces.

**The first runs on Eris, 17 December, did not test the seal.**

- **Before `caffeinate`:** the first two runs got no report within the old two-minute limit, the first with the
  display asleep and the second with it held awake.
- **With reports after every case:** the run finished, but no frame fired a load event in any case, not even the
  `srcdoc` control. The app's own page retitled the window and its fonts loaded.
- **What it means:** WebKit put the frames in the page and never loaded them, so "no command, no request" there
  says nothing about the seal.
- **Ruled out:** the next run showed the page visible, getting animation frames and focused, with the window in
  front. The app's policy refused nothing. Only the empty `about:blank` control loaded.
- **The cause: Marxy's navigation guard.**
  - On WebKit, wry hands every navigation, a frame's included, to the app's guard with the address alone and no
    word of which frame it is for (`wry-0.57.1/src/wkwebview/navigation.rs`, `navigation_policy`).
  - On WebView2 it hooks only the window's own navigation (`NavigationStarting`).
  - Marxy's guard allows nothing but the app's own address, so on a Mac it cancels every frame that loads
    `marxy-run:` or `about:srcdoc`. `about:blank` asks nothing, so it loads.
  - Today's HTML viewer and mail bodies draw from `srcdoc`, so they are likely blank in the macOS app too. That is
    for the next run to show; the hands-on pass of 26 November ran in WebKit without the shell, where no guard runs.
- **Next run:** `probe.mjs` now has a case copying today's viewer, which reads what it drew. `--frames` sets a
  probe-only switch that lets the run scheme and `srcdoc` past the guard, so the seal can be tested. The two
  frames that keep their origin run last, because a top-level navigation by one of them would also pass the
  opened guard and end the run.

## How it was probed

1. A Marxy built from `main` with `probe.patch` applied (`pnpm --filter @marxy/desktop build`, which also ran the
   smoke check).
2. `node work/reports/2026-12-17-run-spike/probe.mjs` starts two local servers that record every request. The
   `online` policy allows one of them and no policy allows the other. It then launches the app on a data folder of
   its own, with the runner named.
3. For each case the runner, in the app's own page:
   - retitles the window to a baseline;
   - puts the frame in the page and waits for the page inside to report;
   - then reads what that page cannot fake, from the shell: the window's title, as the OS has it, and the number of
     windows.

   Every route to a command the probe page tries asks `set_title` to retitle the window, so a call that worked
   silently still shows. The app's own page retitling the window first is the positive control. `probe.mjs` adds
   the requests each server received.
4. Inside the frame, the probe page also records:
   - its origin;
   - what Tauri left in it;
   - what storage it can open;
   - what it can read of the page above;
   - which spellings of a path above its folder load (`pages/outside.js` would set a flag);
   - whether full screen, a dialog and `eval` work.

A first run drove the same pages over WebView2's debugging port, reading the title from Windows itself. Its answers
matched this run's in every case.

The cases:

| Case | Frame | Policy the scheme sends | Why |
| --- | --- | --- | --- |
| `control-blank` | no sandbox, no address | none | control: an empty frame loads with no request, so a frame that never loads is the browser's doing, not the scheme's |
| `sealed` | `sandbox="allow-scripts"` | scripts, styles, images and fonts from `'self'`; no connections | whether `'self'` still names the scheme once the sandbox gives the page an opaque origin |
| `sealedhost` | the same | the same, the scheme named outright | Run as designed |
| `sealedself` | the same | connections to the scheme too | a page reading files beside it with `fetch` |
| `online` | the same | connections to one local server | Run online |
| `open` | the same | anything allowed | what the sandbox attribute and Tauri hold on their own |
| `nopolicy` | the same | none | whether a frame loaded from an address inherits the app's policy |
| `control-sameorigin` | `allow-scripts allow-same-origin` | anything allowed | control: the frame keeps the scheme's origin |
| `control-nosandbox` | no sandbox | anything allowed | control: no sandbox at all |
| `control-srcdoc` | `allow-scripts`, from `srcdoc` | the app's, inherited | control: today's frame with scripts allowed |
| `staged` | `allow-scripts` | as `sealedhost` | unsaved text served from memory |
| `shim` | `allow-scripts` | as `sealedhost` | `localStorage` replaced before the page's own scripts |

## Files

| File | What |
| --- | --- |
| `probe.patch` | the app's changes for the probe: the scheme (`run_probe.rs`, with a test that a path climbing out of the folder is refused), its commands, the policy's `frame-src`, the runner hook |
| `probe.mjs` | launches the patched app, counts requests, writes `probe.<platform>.out.json` |
| `runner.js` | the cases, run in the app's own page |
| `pages/root/` | the probe page (`probe.html`, `probe.js`), the files beside it, the Keep state stand-in (`shim.js`, `shim.html`, `shim-page.js`) |
| `pages/outside.js` | the file above the page's folder that no climb should reach |
| `probe.win32.out.json` | the Windows run |
