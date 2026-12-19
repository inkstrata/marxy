# Spike: the sealed frame a page's scripts would run in

Written 2026-12-17, run on Osiris (Windows) and Eris (macOS), from `main` at `485b5555`. Tracker row S19, the first
piece of the HTML pages design (`../2026-12-17-html-pages/`, sections 3 and 10). The question: can an HTML page's
scripts run inside Marxy's window, in a frame served by a scheme of Marxy's under a policy of its own, without
reaching Marxy's commands, storage, the network, the window around it or files outside its folder?

No product code lands here. The app was changed only so it could be probed. `probe.patch`:

- adds a scheme, `marxy-run:`;
- adds three commands the probe needs: `run_stage` hands unsaved text to the scheme, and `run_probe_state` and
  `run_probe_report` read the window and write the results;
- adds a `frame-src` for the scheme to the app's policy;
- adds a hook that runs `runner.js` in the app's own page when an environment variable names it;
- adds a probe-only switch that lets frames past the app's navigation guard.

`probe.mjs` launches the patched build, and the runner opens the pages under `pages/` in frames and records what
each one reached.

## Verdict

**The sealed frame holds on both systems, so F71 can use it rather than a webview of its own, on two conditions.**

A frame with `sandbox="allow-scripts"` (and no `allow-same-origin`), served by Marxy's scheme under the page's own
policy:

- ran no command by any route tried;
- opened no storage;
- sent no request;
- could not touch the page above it;
- could not move the window, open a popup or another window, or go full screen;
- loaded the scripts beside it and nothing above its folder.

Unsaved text was served from memory, and a `localStorage` stand-in replaced the refused one before the page's own
scripts ran.

The two conditions:

1. **The frame never keeps its origin.** On Windows, both controls that keep the scheme's origin ran **every
   command the app's own page can**. One added `allow-same-origin` and one had no sandbox. Each retitled the
   window, and `args` handed it the path of the file Marxy had open. WebView2 runs Tauri's scripts in every frame,
   and Tauri counts every scheme Marxy registers as the app's own. On macOS the same controls ran nothing, because
   WebKit puts no script of Tauri's in a frame. The rule is set by Windows.
2. **On macOS the navigation guard has to let the frame load, and doing that safely needs a second wall.**
   - On WebKit, every frame's navigation is put to Marxy's navigation guard, and the guard refuses anything but the
     app's own address.
   - It is told the address alone, so a rule that lets `marxy-run:` frames load would also let the window itself
     navigate to `marxy-run:`.
   - F71 therefore lands with a second wall: commands accepted only from the app's own address, or a guard that
     knows which frame asks.

**A bug found on the way: HTML pages and mail bodies are blank in the macOS app today.** The same guard cancels the
`srcdoc` frame Marxy's HTML viewer draws into. The probe's copy of today's viewer drew nothing on the Mac and drew on
Windows. The fix is on a branch of its own, `srcdoc-guard`.

Linux was not tried. The font check under Lockdown Mode is for a person at the Mac; it moves to F72.

## What a frame reached

**Sealed** is the frame Run would use: `sandbox="allow-scripts"`, plus the scheme's policy (scripts, styles,
images and fonts from the page's own address, no connections). **Sandbox only** has the same frame and no policy
header. **Keeps origin** is the `allow-same-origin` control.

### WebView2 (Windows)

WebView2 159 (Edge 159), Tauri 2.12.5, wry 0.57.1. Results are in `probe.win32.out.json`.

| Reach | Sealed | Sandbox only | Keeps origin |
| --- | --- | --- | --- |
| Tauri's scripts in the frame | present: `__TAURI_INTERNALS__`, `ipc`, `isTauri`, `chrome.webview`, the dialog plugin's `alert` and `confirm` | present | present |
| A command, by `invoke`, a `fetch` to `ipc.localhost`, `window.ipc` or `chrome.webview` | none ran: `invoke` never answered, the `fetch` was refused by the frame's policy | none ran: Tauri refused the origin ("Origin header is not a valid URL") | **all ran**: `set_title` retitled the window, `args` returned the open file's path |
| The page above (its document, its Tauri internals, the top window's address) | refused | refused | refused |
| `localStorage`, `sessionStorage`, IndexedDB, cookies, Cache Storage | all refused | all refused | all open |
| Requests out (`fetch`, an image, a beacon, a WebSocket, a CSS background) | **none arrived** | 6 at one server, 1 at the other | 6 and 1 |
| A script beside the page, by `<script src>` | loaded, under `'self'` alone too | loaded | loaded |
| A file beside the page, by `fetch` | refused (the scheme sent no CORS answer to origin `null`) | refused | read |
| A file above the page's folder, six spellings of `..` | all refused | all refused | all refused |
| Move the window, a popup, a form sent to the top, full screen | all refused, the window count stayed at 1 | all refused | all refused |

### WebKit (macOS)

AppleWebKit 605.1.15 on Eris, the same Tauri and wry, run by the Remote Control session there.

- **`probe.darwin.frames.out.json`:** the probe-only switch let `marxy-run:` and `srcdoc` frames past the guard
  (`probe.mjs --frames`). This is the run that tests the seal.
- **`probe.darwin.out.json`:** today's guard (below).

| Reach | Sealed | Sandbox only | Keeps origin |
| --- | --- | --- | --- |
| Tauri's scripts in the frame | none: no `__TAURI_INTERNALS__`, no `ipc`; only `webkit.messageHandlers`, which WebKit gives every frame | none | none |
| A command, by a `fetch` to `ipc://localhost` or `webkit.messageHandlers.ipc` | none ran: the `fetch` was refused by the frame's policy, the message ran nothing | none ran: the `fetch` reached Tauri, which refused it ("missing Tauri-Invoke-Key header") | **none ran**: with no script of Tauri's there is no invoke key |
| The page above | refused | refused | refused |
| `localStorage`, IndexedDB, Cache Storage | refused; `document.cookie` reads empty without an error | refused | open |
| Requests out | **none arrived** | 6 at one server, 1 at the other | 6 and 1 |
| A script beside the page | loaded only where the policy names the scheme: under `'self'` alone, and under `*`, nothing ran | loaded | loaded |
| A file beside the page, by `fetch` | refused | refused | read |
| A file above the page's folder, six spellings | all refused | all refused | all refused |
| Move the window, a popup, a form sent to the top, full screen | all refused, the window count stayed at 1 | all refused | all refused, even with the guard opened |

**Today's guard on the Mac.** Only the empty `about:blank` frame loaded; no other frame fired a load event, and the
copy of today's viewer drew nothing.

- On WebKit, wry hands every navigation, a frame's included, to the app's guard with the address alone
  (`wry-0.57.1/src/wkwebview/navigation.rs`, `navigation_policy`).
- On WebView2 it hooks only the window's own navigation (`NavigationStarting`).
- Marxy's guard (`navigation_allowed`) allows nothing but the app's own address, so on a Mac it cancels every frame
  that loads `marxy-run:` or `about:srcdoc`. An `about:blank` frame asks nothing.

The hands-on pass of 26 November ran WebKit without the shell, where no guard runs, so nothing caught it before.

### On both systems

- **Run online** is a sealed frame whose policy allows one local server:
  - `fetch` and a beacon reached that server and nothing reached the other one;
  - an image, a CSS background and a WebSocket to the same server did not, because the policy named the server
    only for connections;
  - the server saw `Origin: null` and no cookie.
- **A frame with no sandbox at all** behaved as **Keeps origin** did on each system.
- **Today's frame with scripts allowed** (a `srcdoc` frame inheriting the app's policy) ran nothing, because the
  app's policy refuses inline scripts. That is why Run needs a scheme of its own.
- **Unsaved text**, handed over with `run_stage`, was served from memory and its script ran.
- **Keep state:** reading the browser's `localStorage` threw. The stand-in, defined before the page's scripts,
  replaced it: the page read the seeded value, wrote its own, and its write reached Marxy's page.
- **The page above** heard every sealed frame with origin `"null"`. Only `event.source` told the frames apart.
- **Marxy's faces:** the two bundled faces the page uses (Atkinson Hyperlegible Next, JetBrains Mono) loaded.

## What it means for the pieces

1. **Never `allow-same-origin` (F71).** On WebView2 the sandbox's `null` origin is what stops Tauri. A frame that
   keeps its origin gets every command. F71 never adds it, and a test reads the attribute.
2. **The guard and a second wall (F71).** To run pages on a Mac, the guard must let `marxy-run:` frames load.
   - It is told the address alone, so the window navigated to `marxy-run:` would pass as well. The window would then
     hold a page with Tauri's scripts, under an origin Tauri counts as the app's own.
   - In the probe no frame could move the window: the sandbox forbids it, and WebKit refused a top navigation from
     the frames that kept their origin. But one rule must not carry it all.
   - F71 lands with a second wall, either of:
     - commands accepted only from the app's own address, through Tauri's capability settings or a check where
       commands arrive;
     - a guard told which frame asks, which is a change to wry.
   - Neither was tried here.
   - The same wall covers the Windows risk in 1.
3. **Every response of the scheme carries the page's policy, naming the scheme outright.** A frame loaded from an
   address inherits none of the app's policy, and the sandbox alone stops no request. In WebKit's sandboxed frame
   neither `'self'` nor `*` covers `marxy-run:`.
4. **A page's reach is held by its address, not by who asks.** Every sealed frame's origin is `null`, and a
   referrer is the page's to withhold, so the scheme cannot tell which page is asking.
   - Each page gets a prefix of its own that the scheme maps to the page's folder, one a page cannot guess, so it
     cannot read another page's folder.
   - `fetch` of a file beside the page also needs a CORS answer from the scheme; `<script>`, `<link>` and `<img>`
     do not.
5. **`alert`, `confirm` and `prompt` do nothing (F73).**
   - On WebView2 the dialog plugin's stand-ins ask the shell, which refuses the frame.
   - On WebKit `confirm` returns `false`.
   - The console should say the page asked.
6. **Keep state works as designed (F74).** The page above tells frames apart by `event.source`, never by origin.
7. **Run online names its hosts for every kind of request (F81):** images, fonts, styles and media as well as
   connections, and a WebSocket's `ws:` address on its own. The host sees `Origin: null` and gets no cookie, so a
   page that needs a sign-in belongs in the browser, as the design says.
8. **The probe becomes a check.** On Windows it becomes a `check:tauri` case; on a Mac, a run of `probe.mjs`. Then
   an upgrade of Tauri, wry or either engine runs it again.

## Running the probe on a Mac

From a fresh worktree of this branch, or of `main` once it lands:

```sh
git apply work/reports/2026-12-17-run-spike/probe.patch
pnpm install
pnpm --filter @marxy/desktop build
caffeinate -d -u -i node work/reports/2026-12-17-run-spike/probe.mjs
caffeinate -d -u -i node work/reports/2026-12-17-run-spike/probe.mjs --frames
git apply -R work/reports/2026-12-17-run-spike/probe.patch
```

The Marxy window must be on screen and the display awake. The first two runs on Eris got no report within the
harness's old two-minute limit. A third, with reports after every case, finished but found no frame loaded, and
the guard explained that. For the font check, run it once more with Lockdown Mode on (System Settings → Privacy &
Security → Lockdown Mode, which restarts the Mac), compare the `fonts` line, then turn Lockdown Mode off.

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
5. In the app's own page, the runner also records:
   - whether the page is visible and getting animation frames;
   - what the app's policy refused;
   - each frame's load events;
   - for frames it may read, what they drew.

A first run drove the same pages over WebView2's debugging port, reading the title from Windows itself. Its answers
matched this run's in every case.

The cases:

| Case | Frame | Policy the scheme sends | Why |
| --- | --- | --- | --- |
| `control-blank` | no sandbox, no address | none | control: an empty frame loads with no request, so a frame that never loads is the browser's doing, not the scheme's |
| `today-viewer` | `allow-same-origin`, from `srcdoc`, no scripts | the app's, inherited | today's HTML viewer: whether it draws |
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
| `probe.patch` | the app's changes for the probe: the scheme (`run_probe.rs`, with a test that a path climbing out of the folder is refused), its commands, the policy's `frame-src`, the runner hook, the guard switch (`MARXY_RUN_PROBE_GUARD=frames`) |
| `probe.mjs` | launches the patched app, counts requests, writes `probe.<platform>[.frames].out.json`; `--frames` sets the guard switch |
| `runner.js` | the cases, run in the app's own page |
| `pages/root/` | the probe page (`probe.html`, `probe.js`), the files beside it, the Keep state stand-in (`shim.js`, `shim.html`, `shim-page.js`) |
| `pages/outside.js` | the file above the page's folder that no climb should reach |
| `probe.win32.out.json` | the Windows run (the guard is not asked about frames there) |
| `probe.darwin.out.json` | the macOS run under today's guard: no frame loads |
| `probe.darwin.frames.out.json` | the macOS run with frames let past the guard: the seal on WebKit |
