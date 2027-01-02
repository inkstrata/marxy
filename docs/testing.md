# Testing and checks

How Marxy is tested, how to run each layer, and what each repository check guards. Setup is in
[development.md](development.md); where these checks sit in the course of a change, and how to take
pictures of one, is in [working.md](working.md).

## Layers

| Layer | Where | Run |
| --- | --- | --- |
| Core unit tests | `packages/core/src/**/*.test.ts` | `pnpm --filter @marxy/core test` |
| Theme and typeset tests | `packages/theme/{src,test}`, `packages/typeset/{src,test}` (some drive WebKit) | `pnpm --filter @marxy/theme test`, `pnpm --filter @marxy/typeset test` |
| Desktop tests | `apps/desktop/src/**/*.test.*` (Node) and `apps/desktop/test/*.test.mjs` (most boot the app in WebKit) | one file at a time, below |
| Script tests | `scripts/*.test.mjs`, `scripts/lib/*.test.mjs` | `node --test scripts/lib/*.test.mjs scripts/*.test.mjs` |
| Rust tests | `apps/desktop/src-tauri/src/**` | `cargo test` in `apps/desktop/src-tauri` |
| What every shell promises | `apps/desktop/test/support/shell-promises.ts` | over the memory shell `node --test --experimental-strip-types src/shell/memory-promises.test.ts` in `apps/desktop`; over the app's own, with real files, `cargo test shell_suite` in `apps/desktop/src-tauri` |
| Repository checks | `scripts/check.mjs` | `pnpm check` |
| All of the above for a tree, in tiers | `scripts/verify.mjs` | `pnpm verify` |
| Goldens | `packages/core/goldens/` | `pnpm gate:golden` |
| CommonMark spec | `packages/core/scripts/commonmark-spec.ts` | `pnpm --filter @marxy/core test:spec` |
| Byte fidelity | `scripts/gate-fidelity.mjs` | `pnpm gate:fidelity` |
| Smoke of a built binary | `apps/desktop/scripts/smoke-cli-open.mjs` | runs at the end of `pnpm --filter @marxy/desktop build` |
| The real window | `apps/desktop/scripts/tauri-check.mjs`, off Windows `window-check.mjs` | `pnpm --filter @marxy/desktop check:tauri` |

`pnpm test` runs every package's tests and then the script tests; the desktop package's `test` runs its
whole suite one file at a time, which takes more than an hour. For day-to-day work run the files that
cover what changed.

## One command for a tree: `pnpm verify`

`scripts/verify.mjs` runs the checks of a tree in tiers, each step with a timeout and its own log, and prints one line
per step (name, pass or fail, wall seconds, test counts parsed from the output) and a table at the end. It exits
non-zero if any step failed. It uses absolute paths, never changes directory, and works in any worktree (`--root <dir>`
checks another one).

A unit step whose only failures are tests runs its red files again, alone and one at a time (`--reruns`, default 1).
A file that passes alone was slowed by the files running beside it, which is what turns a timing check red on a
loaded runner: the step counts as passed and shows `flaky` in the table, `summary.json` keeps the files, and on
GitHub Actions a warning names them on the run's page. A file that fails alone too, more than three red files, a crash
or a timeout is a failure as before. The browser step does the same through `browser-tests.mjs --reruns`.

`--depth quick|full` sets `MARXY_TEST_DEPTH` for every step: how thorough the core suite's long sweeps over the corpus
are. The `full` tier defaults to `full`, the others to `quick`.

| Tier | Runs |
| --- | --- |
| `quick` (default) | `pnpm install --offline`, typecheck, lint, `pnpm check`, `gate:golden`, `gate:fidelity`, `gate:licences`, and the unit suites of the packages that changed (the core suite also when a desktop file that a core test names changed: a guard over desktop sources, a shared fixture) |
| `changed` | `quick`, plus the browser test files that cover the changed folders, `gate:aesthetics --mechanical` when `packages/core/goldens/kinds.json` changed, `lint:rust` and `cargo test` when `apps/desktop/src-tauri` changed, `cargo test` when `apps/desktop/src/shell`, `packages/shell-api` or the promises themselves did; on Linux also the build and `check:tauri` when the shell, or a folder of the app that [its cases](#on-linux-and-macos) go through (`WINDOW_PATHS` in `scripts/verify.mjs`), changed |
| `full` | every unit suite, `lint:rust`, `cargo test`, every browser test file, `gate:aesthetics --mechanical`, `test:mutations`, `pnpm --filter @marxy/desktop build` and `check:tauri` |

A change under `apps/desktop/src-tauri/` or `packages/shell-api/` also runs the desktop unit suite, because `apps/desktop/scripts/shell-boundary.test.mjs` reads the Rust command list (`main.rs`, `build.rs`, the capability file) and the shell-api types.

CI (`.github/workflows/ci.yml`) runs this tool and nothing of its own, in three jobs (macOS, Windows, Linux), and a fourth, `ci` (the check branch
protection requires), which passes when every job that ran did (`linux` joined after two green runs in a row). **The macOS job is
off for now** (since 2026-12-24: GitHub had no machine for a third of its jobs, and each one missing failed `ci`): it runs
only by hand, `gh workflow run ci.yml --ref <branch> -f tier=quick`, and `ci` passes without it, so neither a pull request nor a push to `main` runs anything on a Mac. A pull request runs `--tier changed`, so it pays only for the suites its diff
touches; a push to `main` runs `--tier full`. Both leave out `browser` with `--skip` (it takes
two hours on a hosted runner and 14 of its files fail there), and Windows leaves out `tauri`. A pull request also runs the browser smoke set, a job of its own on Windows (see "Tests that wait for conditions"), with `--reruns 1`. macOS also skips
`unit-desktop-browser`, whose first WebKit boot misses its budget on a hosted macOS runner (Windows runs it), and
`aesthetics`, which runs on Windows only (hosted macOS runners are scarce: a job waits minutes for one, and one not
found within 15 minutes fails `ci`), and runs the release build on `main` only; Windows skips the build. macOS and
Windows run `--depth quick`; Linux on a push to `main` runs the full tier's `full` depth, so every merge still sweeps the
whole corpus once. Linux (`ubuntu-latest`, Tauri's WebKitGTK packages
installed first) skips `browser`, `unit-desktop-browser` and `aesthetics`, runs the release build and `check:tauri` on `main` and on a
pull request that changes what they cover, and
its smoke launch runs under `xvfb`; it is the only place the `cfg(unix)` Rust paths other than macOS's run. The smoke check also launches the document
five times and prints the median time to first text (`smoke-cli-open startup:` in the build log), on a CI runner, so an upper bound on a laptop. A manual run takes any tier on Windows, browser suite
included. Each job uploads its step logs as an artifact.

"Changed" means changed since the merge base with `--base` (default `main`): commits, staged and unstaged edits, and
untracked files. A changed path decides the suites: `packages/core`, `packages/theme`, `packages/typeset`, `scripts/`
and `apps/desktop/src` each run their own (`apps/desktop/scripts` runs the desktop one, its tests among them); a change to `package.json` or the lockfile runs all. The desktop unit
suite is two steps: `unit-desktop` runs every Node-only file side by side (`--unit-jobs` at a time, by default up to
four), and `unit-desktop-browser` runs the files that start WebKit one at a time (`DESKTOP_UNIT_BROWSER` in
`scripts/verify.mjs`; `scripts/verify.test.mjs` fails when a Node-only file itself names Playwright, Vite or a browser helper of
`test/support/`; it does not follow the file's imports).
`scripts/probe-layout.test.mjs` is left out of the script tests in `quick` and `changed`; `full` runs it.

```bash
pnpm verify                                  # quick, against main
pnpm verify --tier changed --base agent/integration
pnpm verify --tier full --logs C:/tmp/run1
pnpm verify --from golden                    # resume at a step, with the rest of the tier
pnpm verify --only lint,check --list         # show the plan without running it
```

| Option | Effect |
| --- | --- |
| `--tier quick\|changed\|full` | the tier |
| `--base <ref>` | the ref changes are measured against |
| `--logs <dir>` | where each step's log (`NN-step.log`) and `summary.json` go; default `marxy-verify/<worktree>-<time>` under the OS temp folder |
| `--from <step>`, `--only a,b` | resume at a step; run only the named steps (any step, whatever the tier or the change) |
| `--skip a,b` | the tier's steps, change gating kept, less the named ones (CI's form) |
| `--list` | print the changes and the steps, run nothing |
| `--jobs <n>` | browser test files at a time (default 2 in the `changed` tier and 3 in `full`; see below) |
| `--unit-jobs <n>` | Node-only desktop unit files at a time (default the cores less one, at most 4) |
| `--lock-wait <sec>` | how long `check:tauri` waits for another run (default 900) |
| `--no-lock` | skip the verify place described below |
| `--timeout-scale <x>` | multiplies every step's timeout (slow machine) |
| `--reruns <n>` | times a unit step's red files are run again alone before the step fails (default 1; 0 for none) |
| `--depth quick\|full` | how thorough the long corpus sweeps are (default `full` in the `full` tier, `quick` otherwise) |
| `--check-map` | lists stale names, test files in no map entry and source folders with no key in the map |

Steps are named `install`, `typecheck`, `lint`, `check`, `golden`, `fidelity`, `licences`, `unit-core`, `unit-theme`,
`unit-typeset`, `unit-scripts`, `unit-desktop`, `unit-desktop-browser`, `lint-rust`, `browser`, `cargo`, `aesthetics`, `mutations`, `build` and `tauri`.

The browser step's timeout is 3600 s or a minute per file divided by `--jobs`, whichever is longer, so a `full` run of every file stays inside it.

### The change-to-test map

`scripts/verify-map.json` says which `apps/desktop/test/*.test.mjs` files cover which folders. Its `map` has one key per
source folder (the longest key that prefixes a changed path wins; the key `apps/desktop/src` stands for the files
directly in `src`, and `packages/*` have keys too). An empty list means the folder is covered by unit tests, cargo or
docs rather than by a browser test. A changed path with no key, and a change to the Playwright helper, Vite's config or
the desktop `package.json`, runs the `fallback` set. A change under `apps/desktop/test/support/`, which every browser
test uses, runs `SUPPORT_SMOKE` in `scripts/verify.mjs`: about thirty files, one or two for each area of the app, and the desktop unit suite, some of whose files import those helpers. A
change under `apps/desktop/scripts/` runs no browser file, only the desktop unit suite. The `full` tier ignores the map and runs every browser test
file. A changed test file always runs itself.

The map is plain JSON and `scripts/verify.test.mjs` fails when it names a file that is gone, omits a browser test file from every entry, or
lacks a key for a folder of `apps/desktop/src`. Add a new test file under the folder or folders it covers, and a new
source folder as a key.

### A turn for the heavy steps

Several runs on one machine starve each other's browser tests, so `pnpm verify` holds one of a few places, as lock
files `marxy-verify-1.lock` and on in the OS temp folder, from its first heavy step to its last: the unit suites of the
packages, `lint-rust`, `browser`, `cargo` and `build`. The cheap steps before (install, typecheck, lint, check, the
gates) and `tauri` after (it has its own lock) run outside it. The number of places is `MARXY_VERIFY_SLOTS`
(default 2). A run that finds every place taken prints who holds them and waits, up to `MARXY_VERIFY_SLOT_WAIT_SEC`
(default 10800). A place whose owner process is gone, or that is over six hours old, is taken over. `--no-lock` skips
the turn (a run that is the only one working, or one already inside another queue). `MARXY_LOCK_DIR` moves every
lock file to another folder, for a proof run that must not meet the machine's real holders. A `--list` run takes no place.

### One `check:tauri` at a time

`check:tauri` takes the lock file `marxy-check-tauri.lock` in the OS temp folder before it launches the app, so two runs
on the machine, from any checkout and with or without `pnpm verify`, never fight over port 9333. A second run fails with
the holder's pid and start time, or waits when `MARXY_LOCK_WAIT_SEC` (set from `--lock-wait` by `pnpm verify`) is above
0. A lock whose process is gone is taken over.

## Running tests

Node's own runner, with TypeScript stripped:

```bash
node --test --experimental-strip-types packages/core/src/parse/parse.test.ts
node --test --experimental-strip-types --test-name-pattern="front matter" packages/core/src/parse/parse.test.ts
```

Desktop tests run from `apps/desktop` (their paths are relative to it):

```bash
node --test --test-concurrency=1 --experimental-strip-types test/save.test.mjs
```

- A browser test run alone starts its own Vite dev server (or builds the app) on a free port, boots
  `src/app.ts` over the memory shell with the files the test names, and drives it in headless WebKit
  (`scripts/playwright-webkit.mjs`). `MARXY_BROWSER_HEADED=1` shows the window.
- `node scripts/browser-tests.mjs [--jobs n] [--reruns n] test/a.test.mjs ...` (from the repo root, paths relative to
  `apps/desktop`) runs a batch with one dev server, one WebKit and one production build per set of
  build options, started once and shared through `MARXY_HARNESS_URL`, `MARXY_BROWSER_WS` and
  `MARXY_BUILD_CACHE`. Each file still gets its own process, connection, browser contexts and pages, but
  the dev server and its module cache are shared; the browser is closed and the build cache deleted when
  the batch ends, including on Ctrl+C. Test files take
  `build` and `createServer` from `test/support/shared-vite.mjs`, which are Vite's own when those
  variables are unset. `pnpm verify`'s `browser` step uses this runner, with `--reruns 1`: when one to three files
  are red, they run again alone, and if they pass the batch passes and names them as flaky.
- Without Playwright's WebKit installed, browser tests skip; `MARXY_BROWSER_TESTS_REQUIRED=1` makes that
  a failure.
- For a wider run, three files at a time (`--test-concurrency=3`) in batches that finish within about
  ten minutes; many files at once starve each other and time out. Do not edit app source while browser
  tests run: the dev server serves the source live and the builds are made from it.
- `test/support/` holds the helpers: `kit.mjs` (the shared kit, below), `two-pane.mjs` (start the harness, boot panes), `frame.mjs` (`withFrame`, in a context of the kit's browser; tab,
  panel and card readers), `store-walk.mjs` (a seeded random walk over the document store), stubs that
  run `src/shell/tauri.ts` under Node.

### Tests that wait for conditions: `test/support/kit.mjs`

A browser test a hosted runner must pass waits for what the reader would see or the app announces, never for a number of
milliseconds. The kit holds what such a test needs:

| Need | Kit |
| --- | --- |
| One browser per file, a context per test | `withApp({ files, open }, (page, app) => …)` boots the app (`bootApplication` on the shipped skeleton over the memory shell) in a fresh context of the file's one browser and waits for the first document to be complete. A test that makes its own pages uses `openBrowser()` where it used `launchWebkit()`: the same `newPage` and `close`, over the shared browser. `closeKit` runs by itself when the file ends |
| Wait for a condition | `until(page, fn, arg)` (polled on animation frames, 60 s ceiling), `present` / `absent` (an element), `markSeen(page, name)` (a startup mark of `scripts/registry.json` the shell was told), `contentComplete`, `typesetIdle` |
| Wait for motion to stop | `scrollSettled` (the scroll position held for six frames), `quiet` (nothing under a root changed for thirty frames), `idle` (nothing under `<body>` changed for twelve: the step after an action that should change nothing), `frames(page, n)` (painted frames, for a window a test observes through), `stable(page, read, arg)` (what `read` returns in the page, held for eight frames, returned: a layout that is moving to its place, compared once at rest), `elapsed(page, ms)` (the page's clock, only where the app itself runs a timer and the test asserts that nothing happened over it) |
| Read what the reader sees | `sees` (title, mode, paths, headings, text, tabs, notices), `textsOf`, `fileText` |
| Timings | `recordTiming(name, ms)` prints `# timing …` and, with `MARXY_TIMINGS=<file>`, appends a JSON line; `holdBudget(assert, name, ms, limit)` records and fails above `limit` times `MARXY_BUDGET_SCALE` |

Rules for a test that uses it:

- No `waitForTimeout` and no timer wait. If nothing observable names the moment, wait for the window to go quiet (`idle`,
  `quiet`), or add a test hook and register it in `scripts/registry.json`.
- A timing is recorded. It fails a test only when the budget is what the test is for, and then its limit is set so far
  above a hosted runner's time that only a real slowdown crosses it.
- A debounce or a timer the app itself runs (a save after 500 ms, a polling interval) is the thing under test: such a
  file keeps its clock and stays out of the smoke set.

`scripts/browser-smoke.json` lists the files a pull request runs on a hosted Windows runner (the `browser-smoke` job in
`ci.yml`, `--jobs 2`, `MARXY_BROWSER_TESTS_REQUIRED=1`; its timings are uploaded as an artifact).
`scripts/browser-smoke.test.mjs` fails when a listed file is gone, is in no map entry, sleeps, or launches its own
browser. A file joins the list once it has passed on the hosted runner three runs in a row; the rest of the suite
(`pnpm verify --tier full`) is converted a slice at a time.

`scripts/browser-windows.json` lists the files proved on GitHub's `windows-latest`, which a person runs on demand with
the `browser-windows` workflow (`gh workflow run browser-windows.yml --ref <branch>`, or `-f files="a.test.mjs b.test.mjs"` for
chosen files, `-f scale=2` for `MARXY_BUDGET_SCALE`; it needs the workflow on `main`). It runs the files `--jobs 2` with
`MARXY_BROWSER_TESTS_REQUIRED=1` and uploads their timings. The same test (`browser-smoke.test.mjs`) keeps these files
sleep-free. A hosted runner is two to ten times slower than a laptop and its frames and idle time come late, so a file
there fails for four reasons, in this order of frequency: a fixed wait that was long enough on a laptop; an assertion read
right after the element appeared, before the pass that draws the rest of it; a budget set at five times a laptop's time;
and a real race in the app that a slow machine shows (a redraw that depends on another panel being open). The first three are
the test's to fix with the kit; the last is the app's: run the file with eight busy processes beside it to find it.

The `browser-nightly` workflow runs every browser test file on `windows-latest` each night
(`scripts/browser-nightly.mjs`): the suite two files at a time, then the files of `scripts/browser-timing.json` (those
that time a stall or a wait over a 1 to 2 MB file) one at a time after it, so no other file's load lands on what they
time. Each red file is then run alone up to three times: one that passes every time is listed `load`, any other `real`,
in `red-files.txt` with the logs and timings; the run is red only when a red is real, and each
`load` file is a warning on the run's page, so a green night still shows it. A file that times work over a big
file joins `browser-timing.json` (`scripts/browser-nightly.test.mjs` keeps every name there a mapped test file).

Size and seed knobs for the heavier tests:

| Variable | Effect |
| --- | --- |
| `MARXY_LOG_MB`, `MARXY_SESSION_MB`, `MARXY_CSV_MB`, `MARXY_DIFF_MB`, `MARXY_JUMP_DIFF_MB`, `MARXY_JUMP_PY_MB` | sizes of generated large inputs |
| `MARXY_COST_RUNS` | runs of the split-cost test |
| `MARXY_WALK_SEED`, `MARXY_WALK_SEEDS` | replay one seed, or set the seed count, of the store walk |
| `MARXY_WALK_PANES_SEEDS`, `MARXY_WALK_PANES_STEPS` | the two-pane walk |
| `MARXY_CASE_SEED` | seed of the generated parse cases |
| `REPARSE_SEEDS`, `INVARIANT_INPUTS` | core's stress runs (`test:reparse-stress`, `test:invariant-stress`) |

### Time budgets

A unit test that holds synchronous work to a budget reads `cpuNow()` (`packages/core/src/testing/cpu-clock.ts`, and a copy
in `apps/desktop/src/testing/` because a relative import never leaves its package): the thread's CPU time, so a machine
busy with other processes does not fail it while a slower implementation still does. Windows charges CPU time in ticks of
about 16 ms, so use it for budgets of 100 ms or more and give a ratio between two timings a floor. Tests that time async
work, a timer, or the page keep the wall clock, since CPU time would miss that work. A reader that counts its work on a budget (`util/budget.ts`) is better proved by the count than by a clock: feed it hostile input and check its `refused`, what it kept, and the line that says it stopped.

### Sweeps over the corpus

The core suite's longest tests sweep the corpus: an operation or transform at every block, range or node of every file,
each checked against the whole file (bytes outside the range, line separators, a minimal diff, a reparse). That grows
with the square of the file, and the corpus's two files over 64 KB took most of the suite's time. A sweep takes its
files from `sweepDocuments()` (`packages/core/src/operations/testing/corpus.ts`, also behind `corpusProperties`):
with `MARXY_TEST_DEPTH=full` every corpus file, otherwise (quick, the default) the files of at most 64 KB. A test that
needs a named file, or reads each file once, takes `corpusDocuments()`, which is always the whole corpus. A new sweep
with a check per range takes `sweepDocuments()`.

### Mutation check

`pnpm --filter @marxy/desktop test:mutations` loads a module with one change patched in at import
time (`scripts/mutation-hooks.mjs`) and requires the named tests to fail and every other test to
pass, proving those tests can catch that change. Product code has no mutation switch. It takes under a minute and
runs in the `full` tier (the `mutations` step), so on a push to `main`.

## The real window

```bash
pnpm --filter @marxy/desktop build
pnpm --filter @marxy/desktop check:tauri
```

On Windows it launches `src-tauri/target/release/marxy.exe` on a file from `fixtures/demo` with a
fresh temporary `MARXY_DATA_DIR` (its own config, data, webview profile and single-instance lock, so it
never touches the reader's own Marxy) and `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` opening debugging port
9333, attaches Playwright over CDP and prints one `PASS` or `FAIL` line per check. It covers the frame,
panels, the Line, a second launch handing over a file, readings, Settings, refusals of unlisted
commands and navigation, saves by rename, versions, staged changes, `marxy-file://` ranges and
refusals, image decoding, a 2 GB sparse video, Source edits, archives and their previews, databases in
archives, fonts, media, PDF with Find, the index sweep, relaunch restoring panel, place and tab order,
tab dragging and Explorer file drops, then cases on a real disk: a save refused after another program changed the file (both conflict choices, nothing added to Versions), UTF-16LE and CRLF UTF-8 files with a BOM saved byte for byte, a save after the file was deleted or renamed from outside, a file opened by another case and shown in columns, the shell's scope (an unopened neighbour refused, the folder crumb, an index root read-only), F11 and Esc read from the window, a 20 MB log as Lines with the window's memory growth bounded at 600 MB, and program cards for a generated minimal program and a copy of a system one, the first launch's own marks (the text is on screen within 1500 ms of the render, not after the 2 s wait for a paint; a frames-only launch must say it was one and why), and a Markdown file and a picture opened on a `subst` drive and on a network path (the loopback administrative share, skipped where the account cannot read it), and WebRTC tried from a sealed frame (`web-rtc-reach.mjs`): STUN, TURN over UDP, TCP and TLS, and a name looked up reach nothing, while a second Marxy on port 9334 with the window's browser arguments undone is heard by the same servers. WebView2 updates itself, so this case is the one that notices an argument it has stopped knowing. An HTML page that runs its scripts tries every way out it can think of (`run-page-probe.mjs`), and a server here hears none. A case that cannot run prints a `SKIP` line, counted apart from `PASS` in the summary. The `subst` drive is removed when the case ends; a run killed in the middle leaves it mapped until logoff, and `subst <letter>: /d` removes it. A run takes several minutes; `MARXY_CHECK_SHOTS=<dir>` keeps
screenshots. Only one run can use port 9333 at a time: it takes a lock file (see `pnpm verify` above).

This is the check that sees what the browser tests cannot (paths, drops, the shell's
file access); run it after changes to the shell, file handling or the frame.

### On Linux and macOS

The same command runs `window-check.mjs`: eleven cases in the app's own window, each on files made for the run and in a data
folder of its own. The keyboard is in the page from the start and a part is copied to the system's clipboard; the Line
takes the keyboard and gives it back, and finds a word in a file; a second launch hands its file over; an edit typed and
saved keeps a byte order mark and CRLF on the disk; a save made elsewhere by a rename is read again; an HTML page draws in
its sealed frame and its script does not run; the same kind of page runs after one press, has the files beside it, and gets
nothing out (`run-page-probe.mjs`, which the Windows check opens too; on macOS, that it is not offered); a picture comes through `marxy-file://` and an unopened file is refused; the
HTML in a document is held back until asked for, and the answer is written; a file beside has the keyboard, is saved alone
and its pane closes; the close button asks, and the answer ends the app with the file as it was. A case that fails prints
what the window showed instead, and `MARXY_CHECK_SHOTS=<dir>` keeps a picture of it.

| | Linux (`window-linux.mjs`) | macOS (`window-mac.mjs`) |
| --- | --- | --- |
| Drives | the release binary, as it ships | a debug build it makes first, with the cargo feature `window-check` |
| Keys | the X server's (`xdotool`), through GTK and WebKit to the page | events in the app's own queue, so the menu bar has its say |
| Reads the page | WebKitGTK's own `WebKitWebDriver` | `src-tauri/src/window_check.rs`, over the app's standard input and output |
| Needs | `xvfb openbox dbus xdotool xclip webkitgtk-webdriver` (the last is `webkit2gtk-driver` before Ubuntu 26.04); it says which are missing | Xcode's command line tools |
| Shows nothing of | Wayland, a tray, a window manager's own look | a click, the Dock, a file opened from Finder, the character Option makes of a letter |

On Linux the window opens on a display of its own, so the check never touches the desktop you work at. On macOS it comes to
the front, has the keyboard for its run and leaves a line in the clipboard. A `NOTE` says a second launch crashed as it
ended, which X11 does to about one in two hundred; the file was handed over all the same. `verify` counts the notes beside
the cases, and a second crash in one run fails the case it falls in.

macOS has no driver for a web view inside another app: `safaridriver` drives Safari. So the app has to answer for itself
there, which is a way in that no reader's Marxy may have. The feature `window-check` holds all of it, nothing turns it on
but the check's own build, and a release with it does not compile. A new case goes in `CASES` in `window-check.mjs` and runs
on both; show that it fails when what it checks is broken.

## Repository checks (`pnpm check`)

`scripts/check.mjs` runs each check as its own process and prints one line per check; a failure prints
the last lines of the check's output, ending in a `fix:` line. `--only=name[,name]` picks checks;
`--staged` limits the registry check to staged files.

| Check | Guards |
| --- | --- |
| `check-boundaries` | import rules: `packages/core` imports no DOM globals, no Node built-ins, no Tauri, no other `@marxy` package but `shell-api` types, and no second Markdown stack; `typeset` and `theme` import no Tauri or Node; `shell-api` imports nothing; in `apps/desktop/src`, `@tauri-apps` and raw `invoke(` appear only under `src/shell/`; no relative import leaves its package |
| `check-registry` | every startup mark, `marxy:` event and `data-marxy-*` attribute is listed in `scripts/registry.json`; class names start `marxy-`; custom properties in CSS are `--marxy-*`; every `--marxy-*` used is a theme token or listed; no registered name is assembled in code; markup from strings only on `innerHtmlAllowedIn` paths |
| `check-deps` | every npm package and Rust crate is in `scripts/allowlists/dependencies.json` and none is on its forbidden list |
| `check-text-owner` | any reference to `TextDecoder` (`new`, `globalThis.`, an alias) in the desktop app and the core only in the files `scripts/allowlists/text-decoders.json` names, each at no more than its recorded count: a file's text is read through `document/encoding.ts` (`textOfPath`, `textOfClosedBytes`, `bytesOnDisk`), so a file that is not UTF-8 reads as the open one does |
| `check-one-parse` | no second Markdown parser or sanitiser in any manifest, the lockfile or the desktop and script sources, and no `parseMarkdown(` call in the desktop app outside the store, the parse worker, the metadata head and the frontispiece (everything else reads the store's parse) |
| `check-tokens` | `packages/theme/src/tokens.css` matches `tokens.contract.json` (names, unit kinds, a comment per token); `--write` updates the contract |
| `gate-font-attrs` | git attributes under `fonts/`: font binaries are `binary` with no line-ending conversion |
| `gate-contrast` | every bundled theme, variant, kind scope and look meets its contrast floors |
| `check-csp` | the release CSP keeps `style-src` free of `'unsafe-inline'`; no runtime `<style>` elements; every CodeMirror view gets the CSP nonce |
| `check-commonplace` | every bundled reading piece is sourced, public domain by its dates, and correctly formed |
| `check-whole-store` | every call to `.undo()`, `.redo()` or `.apply({` in the app (matched by the method, not the receiver's name, also when split over lines) carries a `// folded: <where>` note: the writers of a whole store call `foldWholeStore` (`commands/edits.ts`), which folds the Source text typed in every pane showing the store, whichever pane is focused. It also counts, per file, the reads of a snapshot's text or parse that skip `asTyped` (the same fold, then the snapshot) and fails a file over `scripts/allowlists/whole-store-readers.json`; a read that must not fold says why with `// unfolded: <why>` and is not counted, and a note with no reason or no read fails |
| `check-path-holders` | every state file the app or the core names, and every map or set of a module's own filled under a path, is in `scripts/allowlists/path-holders.json`: carried by a holder registered with `files/moved.ts` when a file is renamed, or with the reason it stays; a holder no longer registered and a line for something no longer kept fail too |
| `check-listeners` | listeners on the window and the document added with no `signal` and no `removeEventListener`, per folder of `apps/desktop/src`, `keydown` handlers outside `keys/` (inline, named, imported, or an `onkeydown`) that read the key (`.key` or a destructured `{ key }`) and never use the answer of `mayAct(`, per file, and key handlers outside `keys/` that read `Enter` or `Escape` and never call `composing(` (or test `isComposing` alone), per file, do not grow past `scripts/allowlists/listeners.json`; `--write` records the counts after a folder's count falls |
| `check-identity` | no git identity with a real address, no home folder outside `scripts/allowlists/home-folders.json`, no author credit and no AI attribution in any tracked file (texts quoted under `docs/research/*/sources` aside); no AI attribution in the branch's commits, and no branch named after an AI tool. A bare name in prose has no shape to check: the reviewer refuses it |
| `check-coupling` | how tied together `apps/desktop/src` is does not grow past `scripts/allowlists/coupling.json`: calls to the global `appHandle()` outside `commands/` and the files directly in `src`, imports of `@marxy/core/src/...`, pairs of folders that import each other when the app runs (a type-only import is not a tie), and files over 1,500 lines, each held to its size rounded up to the next hundred; `--write` records the counts after some fall, and a raise needs `--allow-raise` ([principles.md](principles.md#dependencies-point-one-way)) |
| `check-shell-can` | the places that look whether the shell has a call (a condition on it, `?.(`, `!(`) instead of reading its record `shell.can`, per folder of `apps/desktop/src`, and the calls `AppShell` declares optional, do not grow past `scripts/allowlists/shell-can.json`; `--list` prints the places, `--write` records the counts after some fall, and a raise needs `--allow-raise` ([architecture.md](architecture.md#the-shell-boundary)) |
| `check-scale` | code shapes that grow faster than the file or fail on a big one, per file of the app and the packages, do not grow past `scripts/allowlists/scale.json`; a bounded one is allowed with a `// scale: <why>` comment ([big-files.md](big-files.md)); `--list` prints every unbounded hit, `--write` records the counts after some are removed |

## Gates outside `pnpm check`

| Command | Guards | Notes |
| --- | --- | --- |
| `pnpm gate:licences` | every npm package, crate, Shiki grammar and hyphenation pattern has a permissive licence | reads `node_modules/.pnpm` and the cargo registry; records in `scripts/allowlists/` |
| `pnpm gate:no-network` | rendering every corpus file and every hostile vector makes no request off the machine and leaves the DOM inside the sanitiser's allow-list | WebKit and Chromium; writes `results/no-network.json` |
| `pnpm gate:bundle` | core loads no KaTeX; the shipped entry reaches no harness or memory shell; `dist/` has no test-only code and one HTML file | run after `build:web` for the `dist/` half |
| `pnpm gate:golden` | the parse tree and rendered HTML of every corpus file match `packages/core/goldens/` | `pnpm --filter @marxy/core test:golden -- --update` rewrites them |
| `pnpm gate:fidelity` | saves are byte-exact: compiles `atomic_write.rs` with `rustc` and round-trips every corpus file, checks edits change only their range, and plants broken save paths to prove it fails | needs `rustc` and symlink permission |
| `pnpm gate:aesthetics` | rendered pages over the corpus: baseline grid, measure, contrast, layout shift, rag, hanging punctuation, hierarchy, screenshots | runs in the `full` tier as `--mechanical`, and in `changed` when `packages/core/goldens/kinds.json` changed (both without a screenshot or rag baseline comparison, since the baselines are per machine), about ten minutes; the screenshot comparison is run by hand on the machine the baselines came from. Failures the page has today are listed, not hidden: geometry cases by class with an exact count in `GEOMETRY_CLASSES`, and the rest in `KNOWN_FAILING`, both in `scripts/gate-aesthetics.mjs`. A class not listed, a count that rises, and (on macOS) a count that falls without the list being lowered each fail the gate, so the lists only shrink. A render with no answer in 180 s has hung (a hosted Windows WebKit page has sat for half an hour): it is run once more on a fresh page, and a second hang is a failure, so one stuck page cannot hold the run to its timeout |
| `pnpm --filter @marxy/core test:spec` | every CommonMark 0.31.2 example renders equivalently and keeps the tree's invariants | the spec file is not in the repo: download it from the URL `--print-url` prints to the path `--print-dest` prints |
| `pnpm lint`, `pnpm typecheck`, `pnpm lint:rust` | Biome (unused imports), TypeScript, `cargo fmt` and `clippy` | |

## Fixtures

| Folder | Holds | Used by |
| --- | --- | --- |
| `fixtures/corpus/` | about 47 numbered documents of every shape (long technical, README, plans, source files, pathological tables and nesting, maths, CJK, right-to-left, hostile HTML, empty, CRLF with BOM, no final newline, logs, diffs, CSV, transcripts), stored byte-exact | goldens, fidelity, no-network, aesthetics, perf tools, smoke, many tests |
| `fixtures/demo/` | a sample workspace in 24 folders: plans, handoffs, notes, reading, source, logs, sessions, patches, data (JSON, YAML, JSONL, CSV, SQLite), sheets, documents (a Word document and a deck), Windows shortcuts, images, archives, encodings, fonts, media, mail, notebooks, a site and a sample project | the browser dev loop, the demo build, `check:tauri`, the demo tour, many tests |
| `fixtures/certs/` | test-only certificates and keys built by `make-certs.mjs` (hand-written DER signed with Node's crypto; its helpers also build the unit tests' variants): PEM, DER, a bundle, a private key as PEM and DER, a certificate with a key | the certificate card's core and browser tests |
| `fixtures/programs/` | tiny PE samples built by `make-programs.mjs`: 32-bit, 64-bit and ARM64, with and without a version resource, signed, a reproducible build, a cyclic and an oversized resource tree, a truncated file | the program card's core and browser tests |
| `fixtures/pictures/` | tiny pictures built by `make-pictures.mjs`: pbm, pgm, ppm, pam, farbfeld, DDS (BC1, BC7 and one cut short), SVGZ and a gzip bomb, PSDs with a flattened image (PackBits and raw), with only a thumbnail, with neither, and with a resource longer than the file | the Rust decoders and facts (with fuzzing), core's picture facts, `pictures.test.mjs`, and tauri-check's PSD |
| `fixtures/detect/` | files of assorted types with `expected.json` | detection in Rust and core |
| `fixtures/content-search/cases.json` | content search cases | the Rust search and its TypeScript twin |
| `fixtures/media/`, `fixtures/sheets/` | audio and spreadsheet samples (and their generators) | Rust tests, media tests |
| `fixtures/themes/` | two theme folders | theme loading tests, the aesthetics gate |
| `fixtures/baselines/` | screenshot and rag baselines per engine | the aesthetics gate |
| `fixtures/perf-budgets.json` | installer size budgets | `gate:bundle` |

## Measurement tools

None of these fail on a number; they print measurements. All are run from the repository root and
listed in [scripts/README.md](../scripts/README.md#measurements).

| Command | Measures |
| --- | --- |
| `pnpm perf` (`scripts/perf-harness.mjs`) | open, render, typeset, reload, second-document and palette timings in WebKit over the corpus or generated large files (`--large 256k`, `--transcript`, `--reload`, `--palette`, `--parse`, `--json`, `--record`) |
| `node scripts/measure-typeset-idle.mjs` | on a generated 1 MB Markdown page in WebKit: the article's DOM mutations at rest and through a wheel scroll, and the longest frames, while it is being set and (`--done`) once every paragraph is set (`--mb`, `--settle`, `--json`) |
| `pnpm perf:interactions` (`scripts/measure-interactions.mjs`) | what the reader feels on a 195 KB and a 25 KB page, from this tree's source in headless Edge: open, a cursor key, the first click, undo after a small edit, a reload from disk, a tab switch and Source to Read, each as the browser's own task, script, layout and style time and layout and recalc counts, with the number of the article's top-level nodes an undo or reload took out and put in (`--runs`, `--keys`, `--docs`, `--doc <path>`, `--record`, `--compare`) |
| `node scripts/measure-scale.mjs` | how each thing a reader does grows with the file: every shape of the big-file generator (`--kinds`) at each size (`--sizes 1m,2m,4m`), opened and used in Chromium from this tree's source; main-thread task time, layouts and nodes per step, and the growth per doubling, marked over 2.5 ([big-files.md](big-files.md)) (`--steps`, `--cap`, `--json`) |
| `node scripts/measure-startup.mjs` | cold (and warm) start to first text of the built binary, from its startup marks |
| `node scripts/measure-reload.mjs` | live reload of a large transcript: each stage from the watch event to the reader's place |
| `node scripts/measure-colour.mjs` | time to first coloured token and the longest main-thread hold when a large code file opens |
| `node scripts/measure-source-scroll.mjs` | the longest frame and the frames over 100 ms while a generated 9 MB file is scrolled in Source, in WebKit (`--mb`, `--steps`) |
| `node scripts/bundle-report.mjs` | what each chunk of the desktop build holds, by package or folder |
| `node scripts/probe-layout.mjs` | column, gutter and block geometry of every corpus document over widths, sizes and variants (writes to `results/probe-layout/`) |

### Interactions, before and after a change

Run `pnpm perf:interactions` when a change touches what a long page does on a key, a click, an edit, a
reload, a tab or a mode switch: the reading lookup, the margin notes, the verb bar, the typesetter's
hand-over, the reload path. About ten minutes on a quiet machine; stop other browser runs first.

```bash
pnpm perf:interactions --record work/shots/interactions-before.json     # on the tree before the change
pnpm perf:interactions --compare work/shots/interactions-before.json    # on the tree after: each number beside its old one
pnpm perf:interactions --compare a.json --against b.json             # two saved records, nothing run
```

It serves this tree's source over the memory shell and drives headless Edge, because Chromium reports what
the main thread did (`Performance.getMetrics`: task, script, layout and style-recalc time and their counts)
instead of a wall clock; Edge must be installed (`--browser chrome|chromium` for the others). Every number
is the median of `--runs` repetitions (three), after a warm-up pass that fills the dev server's cache.
Three documents are measured: `long-reference` (195 KB, 30 footnote definitions), `long-reference-plain` (the same
page with every definition line escaped, measured on open, undo and reload only) and `short-document` (25 KB). An
in-place update that numbers the notes differently rebuilds the page whole; otherwise both take the in-place path,
and the two side by side show what the notes cost it. `--doc <path>` measures any other file of the caller's, under its own name.

Compare counts before durations: `removedTop` and `addedTop` (top-level nodes of the article an undo or a
reload took out and put in: a page rebuilt whole shows both near the page's size, an in-place update of one
appended line shows none taken out and a couple put in), nodes, layouts and recalcs do not depend on the machine; durations do, and
moved by half again between a quiet and a busy machine with the same counts. The table leads each step
with its counts and ends with a legend of what each duration covers. `taskMs`, `scriptMs`, `layoutMs`,
`styleMs` run from the action until the main thread has been idle for about a second, so they include the
typesetting that follows and are larger than a time to show or a time to the last long task; a cursor key
is the 150 ms after each press; `shownMs` runs until the tab or mode is current and two frames have
painted. `longestTaskMs` sees only tasks of 50 ms or more, and `handlerMs` of a click only handlers of
16 ms or more (the browser reports no less). The record keeps the commit, whether the tree was dirty, and
the git trees of `apps`, `packages` and `fixtures`, so a baseline taken on another branch's commit still
names the app code it ran; the comparison warns when the documents, steps, runs, machine or record version
differ, or a tree was dirty. Launch time is not here: `measure-startup.mjs`
times the built binary. It is a measurement, never a gate: it exits non-zero only when a number it was asked
for could not be taken.
