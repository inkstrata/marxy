# Marxy: where `main` stands

As of 2026-12-04 (`main` at `eebbaf6c`), after the first week of the standing automation. Rewritten by each landing run;
history is in `ledger.md` and the run folders. Paths are relative to `work/` unless they start with a
top-level folder of the repository.

## Bottom line

`main` holds the reader architecture imported on 2026-11-26 (Windows `master` `663a7f7f`, wave 4; the earlier
architecture is archived at the tag `archive/pre-reader-2026-11-26`), plus the big-files work of 2026-11-27 and
28 and the first week of the standing automation (`scripts/auto/README.md`). That week put the page's byte
model into core (#845), moved large Markdown parses into a worker (#829, which does not yet start in the
browser build: B23) and removed most whole-file reparses from keys and panels (#800, #856; B36 is what is left).

Seven more pieces were built and approved that week and wait to merge: the lines-of-text budget (#846), the
CRLF caret (#853), the byte map's checkpoints (#854), the scale record's store half (#860), a triage fix (#859)
and two tracker clean-ups (#855, #858). They wait because the Osiris tasks that run the merge tick and the
Windows nightly run nothing (`todo.md`, B56). Until B56 lands, nothing merges between agent runs.

The app is verified by `ci` on macOS and Windows for every push to `main` (green at `eebbaf6c`); no full
nightly verify has run yet on any device. On macOS 14 browser test files still fail (M4). Linux is built and
tested in CI but nobody has run it on a desktop (M3). Round 16 and wave 5 never landed; their rows are being
rebuilt (M1).

## The automation

Nights (00:20), days (08:45), the Friday final sweep (14:05) and this weekly plan (Friday 08:15) are Claude
desktop app tasks on Osiris; the merge tick (every 30 minutes) and the nightly verify are Task Scheduler jobs
(`scripts/auto/osiris.ps1`). The week's plan is `weeks/<Friday>.md`; summaries are on the `auto-state` branch;
the pinned "Marxy dashboard" issue shows where things stand. In its first week the runs built ten pieces on
small allowances (one or two pieces a run), merged two, and ran no hunt (`weeks/2026-11-27.md`, Outcome).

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
  1 to 5 MB are still slow in places (`todo.md`, Big files): windowing (E22, L22, L23) is being built.
- **Hostile input.** Work budgets cover mail, RTF, JSON Lines, TOML, the Outline, punycode, gzip, ICC
  profiles and the sanitiser (rounds 14 and 15). The lines-of-text budget is approved (#846) and waits to
  merge; containers (P12) are still to rebuild.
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

All of it is in `todo.md`; the week's order is in `weeks/2026-12-04.md`.

- **Approved, waiting to merge:** #846 (P11), #853 (B43), #854 (B24), #855, #858 (B25, B26 already fixed by
  #841), #859, #860 (L21's store half). Held for the owner: #861 (L33's first slice, folding B27 and B28).
- **Carry over:**
  - M1: the Windows checkout's unlanded branches are lost; their rows are rebuilt on `main`.
  - M3: use it on a Linux desktop. M4: the 14 browser test files that fail on macOS. M5: hosted Windows browser
    files.
- **The cycle:** B56 (the tick and nightly tasks run nothing), B57 (`browser-nightly` red every night, the
  Windows aesthetics step at its time limit).
- **Next:** the hunts' rows B23, B29, B30, B36 to B41, B44 to B48; L32; E22's readers.
- **Big files:** L27 (after #860), L33, L22, L23, L10 and the rest in build order.
- **To try in a real window:** W5 to W11 and B11.
- **Waiting on the owner:** R14 (the release), B13, R20.
- **Later:** the S3 rows from the hunts, F5, F6, F26, S9, S10, S17, P4 to P7.

Lost with the Windows checkout (M1), and what survives of each:

- **Round 16:** integration `1f141eb1`, verified 16/17. Its briefs, account and reviews are in
  `runs/2026-11-24-round-16/README.md`.
- **Wave 5:** integration `0a9eeb68`, full verify 17/18; its account, reports, reviews and measurements are in
  `runs/2026-11-26-wave-05/`. E22's core is rebuilt (#845); the rebuild of its readers has to answer wave 5's
  five browser reds (`live-reload`, three in `mode-swap`, one in `splice-all`).
- **`web-shell`** (S17) and **`open-with`** (F26): notes under Later.

## Risks and loose ends

- **Merges wait on agent runs.** Until B56 lands, the gate merges only when a run calls it, one pull request at a
  time; approved branches go stale against `main` and their `todo.md` edits conflict (#846 and #853 twice).
- **Red every night.** `browser-nightly` failed every night of the first week, mostly big-file timing under
  load (B57), so a real regression there would not stand out.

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
