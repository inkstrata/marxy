# Marxy: where `main` stands

As of 2026-12-17 (`main` at `d77feabe`), after the third week of the standing automation. Rewritten by each landing run;
history is in `ledger.md` and the run folders. Paths are relative to `work/` unless they start with a
top-level folder of the repository.

## Bottom line

`main` holds the reader architecture imported on 2026-11-26 (Windows `master` `663a7f7f`, wave 4; the earlier
architecture is archived at the tag `archive/pre-reader-2026-11-26`), the big-files work of 2026-11-27 and 28, and
three weeks of the standing automation (`scripts/auto/README.md`). The third week, on the owner's boost, merged 93
pull requests: 27 of its 39 queue pieces stand. The explorer reads the whole disk in columns (#911, #990, #998,
#999, #1005, #1019, #1023, #1027) in place of the folder page; History shows a file's git commits read-only in
Versions (#1022); the column sits Offset with a Column setting (#1009 to #1012); and hunts 08 and 09 (#914, #923)
were mostly fixed, data loss and exact bytes first (notes, opens over typing, unsaved changes, undo, part moves,
encodings, Export, copy).

`main` went red at `d77feabe` (#1001's wrapper took the theme's article rules off raw HTML lists); the revert #1031
merged on 17 December. No Windows nightly ran from 11 to 17 December: the keyboard-lights program's writes counted as
input, so presence always read the owner at the machine (fixed outside this repository). On macOS 14 browser test files still fail (M4). Linux installs for one user (#880) but
nobody has run it on a desktop (M3). Round 16 and wave 5 never landed; their rows are being rebuilt (M1).

**Since then (18 December, `main` at `801e18c7`).** About thirty pull requests merged in a day of sessions the owner
drove: the explorer's table, places, glance and narrow window (#1048 to #1056), the file card's bar (#1038), *Show in
columns* (#1044), History's edges (#1035), where a file came from (#1057), one keymap (#1051), one owner and one shape
for every menu and the panels' menus (#1058, #1059, #1065), and Kits in the drawer (#1037, #1042). Five designs were
ruled: HTML pages, Keys and Kits, a menu on every right-click, the file words, and the shapes of hunt 10's fixes; hunt
10 found 58 bugs (#1060). `reports/2026-12-18-where-next/README.md` says where that leaves the project and why the
week is ordered as it is.

Next (`weeks/2026-12-18.md`): nothing typed is lost and the nightly checks pass again (B195, B174, B199 to B203); what
the owner ruled on 17 December is built (one file menu, nothing dead in the frame, the file words); and the file verbs
are designed, delete included (R29), with their first two pieces built (B205, S20).

## The automation

Nights (00:20), days (08:45), the Friday final sweep (14:05)
and this weekly plan (Friday 08:15) are Claude desktop app tasks on Osiris; the merge tick (every 30
minutes) and the nightly verify are Task Scheduler jobs started through `scripts/auto/run.cmd`
(`scripts/auto/osiris.ps1`). The week's plan is `weeks/<Friday>.md`; summaries are on the `auto-state` branch; the
pinned "Marxy dashboard" issue shows where things stand. The owner can tell a session to merge (the override, #887).
The nightly browser run now sorts its reds into load and real (#898). The desktop app tasks run only while the app
is open: none ran from 15 December 14:18 to 17 December 16:12 (`weeks/2026-12-11.md`, Outcome).

## What the app does

A desktop reader for local files (`README.md` at the root and `docs/using-marxy.md` describe it fully):

- **Reading and editing.** Opens Markdown, text, code, data, logs, diffs, notebooks, mail, HTML, archives,
  PDFs, images, audio and video, fonts, spreadsheets, Word documents and decks, certificates, programs and
  SQLite. Each is shown as a typeset page, a tree, a table, a listing, a card of facts, a viewer or the bytes.
  Read and Source switch with the place kept. Every edit is a byte splice, and a save is an atomic replace.
- **Speed on long pages** (waves 1 to 4, then the big-files work). The cursor key, first click, undo, redo,
  Source commit and reload replace only the changed blocks, footnoted and small pages included. The last three
  clean tabs stay warm. Content search uses up to 8 threads. Large Markdown is parsed in a worker in the desktop
  app and handed back in pieces; big pages mount in chunks; panels and commands read the store's parse. Files of
  1 to 5 MB are still slow in places (`todo.md`, Big files, and B58): windowing (E22, L22, L23) is to be built.
- **Hostile input.** Work budgets cover mail, RTF, JSON Lines, TOML, the Outline, punycode, gzip, ICC
  profiles, the sanitiser (rounds 14 and 15) and lines of text (#846); containers (P12) are still to rebuild.
- **Kits.** Each feature is a kit placed in five places of the window: Rail, Drawer, Page, Side, Foot
  (`reports/2026-12-04-mods/`, ruled 2026-12-08). The rail is ordered in `config.toml`; pages of the app's own open
  at `marxy:` addresses in a tab with Back; Notes is the first new kit, behind its proposal in Settings.
- **Lifecycle.** No unowned listeners (enforced by `pnpm check`). Shell subscriptions are disposed on
  teardown.

## Platforms

| Platform | Built | Verified | Run by a person |
| --- | --- | --- | --- |
| Windows (WebView2) | every run, rounds 9 to wave 5; an installer of round 9 (`ee56607d`) | full verify 18/18 at `663a7f7f`, with `check:tauri` driving the real window (117 cases) | rounds up to 6; nothing installed after round 9 has been tried (`todo.md`, W5 to W9) |
| macOS (WKWebView) | 2026-11-26, the release binary, on an Apple-silicon laptop | every verify step but the browser suite, 2026-11-26 (see Verification); no real-window check exists for macOS | not yet (`todo.md`, M2) |
| Linux (WebKitGTK) | 2026-11-27, the release binary, on a hosted `ubuntu-latest` runner (CI `linux`) | unit suites, `check`, gates, `lint-rust`, `cargo test` (656) and the smoke launch under Xvfb; no browser suite | never (`todo.md`, M3) |

Symlink cases skip on Windows without Developer Mode. On macOS they run.

## Verification

**Newest nightly, Windows, `7aa74d49`** (2026-12-10, Osiris): 17 of 20 steps pass; `unit-core`, `unit-scripts` and
`check:tauri` (119 pass, 1 fail) failed on test faults, fixed since by #947 (B159). The installer built, installed
and passed its smoke launch. Every nightly from 11 to 17 December stopped on presence (fixed outside this repository). macOS (Eris) reports each day but slept
through its install check (17 December, `7bb940be`).

The Windows nightly ran again on 18 December at `68892742`: 17 of 19 steps passed; `tauri` (119 pass, 1 fail) and
`cargo` (704 pass, 1 fail) failed, on a stale case of the check (B199) and a watch test whose cause is not known
(B200), and the install check was skipped because Marxy was running.

**Windows, `663a7f7f`** (`runs/2026-11-26-wave-04/logs/wave4-full-verify-2.log`), 18/18 steps: core 4241,
theme 305, typeset 90, scripts 289, desktop 1268, desktop-browser 44, browser 2536 with no failures (4
skipped), cargo 643 (6 skipped), build, `check:tauri` 117. A full run takes about 50 minutes.

**macOS, this import** (2026-11-26, Apple silicon, macOS 26). CI's macOS step set, run locally
(`runs/2026-11-26-import/logs/verify-ci-steps-macos.out`), passed 16 of 16 steps: core 4242, theme 305,
typeset 90, scripts 271 (289 with the slow probe at `--tier full`), desktop 1269, desktop-browser 45,
`check` 10/10, the gates, `lint-rust`, cargo 650 (6 skipped), and the release build with its smoke launch.
The browser suite is the exception: 14 of its files fail on macOS WebKit, each alone too (`todo.md`, M4).

Getting there took fixes to checks and tests that had only ever run on Windows. None of them changes what
the app does; `runs/2026-11-26-import/README.md` has the table.

- **The startup import gate never ran on Windows.** It walks `main.ts`'s static imports to keep grammars,
  KaTeX and CodeMirror out of the entry chunk. It found each module's folder by splitting on `/`. On Windows,
  with `\` paths, the walk stopped at `main.ts`. On macOS it walked the whole graph, and it counted erased
  `import type` lines as imports. It now uses `dirname`, path-safe containment and skips type-only imports. It
  walks 435 modules and finds no forbidden import
  (`apps/desktop/src/startup/static-import-graph.test.mjs`).
- **The smoke check's paint signals.** WKWebView may report `largest-contentful-paint` as the engine paint.
  The app already accepts that signal; the smoke check's own list did not. It now uses the app's list
  (`apps/desktop/scripts/smoke-cli-open.mjs`).
- **Rust lint off Windows.** Five items are used only by Windows modules or on x86_64; each now carries
  `cfg_attr(not(...), allow(dead_code))` with a note. The `cfg(unix)` search branch had one clippy lint.
- **SQLite reader tests.** They passed temp paths straight to `open`, which expects the canonical path the
  scope judged. macOS's temp folder is a link (`/var` to `/private/var`), so all 16 refused. The test
  helper canonicalises; the app's own path already did.
- **Shortcut keys in four browser files.** They pressed `Control+F` and `Control+A`; on a Mac find is Cmd+F.
  They press `ControlOrMeta` now.
- **`check:tauri` is Windows only.** It drives WebView2 over its debugging port, so `pnpm verify --tier full`
  now runs that step only on Windows.

CI (`.github/workflows/ci.yml`) has two jobs. **macOS** runs the 16 steps above at `--tier full`, with no
browser suite until M4 is done. **Windows** runs the same steps but the release build, on a pull request and on
`main`, and any tier by hand. Its first run, on the import pull request, ran the browser suite too: 2521 pass and
14 fail on a hosted runner, against 2536/0 on the Windows desktop; those 14 files now pass there (the `browser-windows` workflow,
`docs/testing.md`). Neither job runs the browser
suite or `check:tauri`, so a person still runs both on a Windows desktop.

**Flaky under load** (passes when run alone): `split-narrow` (waves 2 to 4, round 9, round 16),
`source-looks`, `large-open-panel`, `progressive-large`, `no-displacement`, core's 10 MB notebook timing,
`startup/measure.test.ts`, `transform-sheet`, `tail-follow`. The rule the runs used: a red that passes alone
three times is load and is recorded; one that fails alone is real.

## Performance

On the 195 KB Markdown reference page with 30 footnotes, Windows, wave 3 `b0d9cb52` against wave 4
`663a7f7f` (`reports/2026-11-24-evaluation/marxy-wave4-landed.md`):

- **Reload:** 3.0 s to 0.48 s; blocks replaced fell from 2,465 to 31.
- **Tab back:** 598 ms to 349 ms.
- **Undo of 25 KB:** 229 ms to 87 ms.
- **Layouts on open:** 353, unchanged.

Durations were taken with other work running; the counts are firmer. Cold start was a median of 774 ms to
first text over 10 launches of `ee56607d` (`runs/2026-11-23-round-09/logs/measure-startup.log`). The
installed-size budgets are in `fixtures/perf-budgets.json` (25 MB Linux, 30 MB macOS, gated by
`gate:bundle`). Interaction times are measured but never gated.

## Open work

All of it is in `todo.md`; the week's order is in `weeks/2026-12-18.md`.

- **Open pull requests:** #1066 (B195), the file verbs' design on `agent/file-verbs-design` (held for the owner), and
  the drafts #1006 (B161) and #949 (B58).
- **Carry over:** M1 (the lost branches' rows, rebuilt on `main`), M3 (Linux on a desktop), M4 (14 browser files
  on macOS), M5 (hosted Windows browser files).
- **The cycle:** A1, A2, A3.
- **Next:** the two S1 rows (B195, B174) and the red checks (B199 to B203); the ruled designs still to build: the
  menus (F89 to F93), the file words (F94 to F98, F58 to F60), Keys (F66 to F70), HTML pages (F71 to F81), Look (F50,
  F51) and the explorer's rest (F35, F42, F52); hunt 10's S2 rows (B177 to B183); the file verbs' design (R29) and
  their ground (B205, S20); B204, S21, F99 and the drafts pass (R33); B172; the rests of B89, B112 and B117; E22's
  readers.
- **Big files:** B58, L33, L22, L23, L10, L28 and the rest in build order.
- **To try in a real window:** W5 to W12 and B11.
- **Waiting on the owner:** R29's nine decisions (the file verbs), R14 (the release) and R34 (how it reaches
  readers), B13, R20, R22 (Backup), R25 (Atlas), R27 (the Git kit).
- **Later:** the S3 rows from hunts 07 to 10 (B130 the cause row with the most findings), F5, F6, F26, F27, F38, F82
  to F85, F100 to F106, R35, S9, S10, S17, P4 to P7.

Lost with the Windows checkout (M1), and what survives of each:

- **Round 16:** integration `1f141eb1`, verified 16/17. Its briefs, account and reviews are in
  `runs/2026-11-24-round-16/README.md`.
- **Wave 5:** integration `0a9eeb68`, full verify 17/18; its account, reports, reviews and measurements are in
  `runs/2026-11-26-wave-05/`. E22's core is rebuilt (#845); the rebuild of its readers has to answer wave 5's
  five browser reds (`live-reload`, three in `mode-swap`, one in `splice-all`).
- **`web-shell`** (S17) and **`open-with`** (F26): notes under Later.

## Risks and loose ends

- **No night passes.** The Windows nightly ran again on 18 December and was red on two steps (B199, B200), and
  `browser-nightly` was red on every night from 10 to 18 December (B201 to B203), so a regression that PR CI does not
  run (the theme's browser tests, as #1001 showed) can hide. Seven of the nine red cases are a test or a guard gone
  stale (`reports/2026-12-18-where-next/README.md`, section 3).
- **Pull-request CI runs only the smoke list of browser files.** New browser files and the theme's browser tests
  run only when a builder dispatches `browser-windows`.

- **Only Windows has had a person at the window.** On macOS the checks pass, but nobody has used the app
  there. On Linux the unit tests and the smoke launch pass on a CI runner, but no person has run the app, so
  the `cfg(unix)` paths, such as the save sweep's move-aside and unlink by name, are covered by unit tests only.
- **The browser suite is load-sensitive.** A real regression can hide among the usual load reds; run
  suspects alone.
- **Warm store.** It is lost after a same-tab link and Back, and after a cross-file replace.
  `typeset-view`'s block-list patch applies in about half the cases and may be droppable
  (`reports/2026-11-24-evaluation/marxy-wave4-landed.md`).
- **Windows-only tooling.** `pnpm work installer`, `check:tauri` and `shots --exe` need Windows. macOS has
  the release build and its smoke check, and nothing that drives the real window.
- **Ids.** The tracker's ids (S, P, E, F, W, H, M) and the run names stay in `work/`. The earlier
  architecture's JIRA is defunct. Its `MARXY-<n>` keys survive only as text in a few parser fixtures
  (`fixtures/corpus/README.md`, `15-prose-volume.md`, `28-artifact-fences.md`) and their goldens, where
  changing them would change expected output for nothing. "Copy as Jira wiki" is a text format the app
  writes, not a link to that tracker.
