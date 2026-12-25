# Tools

Every tool in the repository is a script run with Node (one is PowerShell); there is no build of the
tools themselves. This file lists the ones here and says where the rest live.

## Where a tool goes

| Folder | Holds | Listed in |
| --- | --- | --- |
| `scripts/` | what judges, measures or works on the repository as a whole, and is run from its root: checks, gates, runners, measurements, the work cycle | this file |
| `scripts/lib/` | modules those scripts share; nothing here is run by itself | below |
| `scripts/allowlists/` | data the checks read: allow-lists and licence records. No scripts | below |
| `scripts/auto/` | the standing automation's scripts: the merge gate, the budget governor, the dashboard, the nightly and device runs | [scripts/auto/README.md](auto/README.md) |
| `apps/desktop/scripts/` | what the desktop package's own scripts and tests call: building, signing, launching and driving the app, and makers of its fixtures | [apps/desktop/README.md](../apps/desktop/README.md) |
| `packages/<name>/scripts/` | what that package's scripts and tests call, and its generators | the package's `README.md` |
| `fixtures/<set>/make-*` | the maker of a fixture set, beside the files it writes | [docs/testing.md](../docs/testing.md#fixtures) |

A new tool goes in the deepest folder whose package calls it. One that is run by hand from the root, or
reads more than one package, goes here. A tool with logic worth testing exports it and keeps
`<name>.test.mjs` beside it; `scripts/readme-index.test.mjs` fails when a script is in none of these
lists or a list names a file that is gone.

## Runners

| Script | Command | Does |
| --- | --- | --- |
| `verify.mjs` | `pnpm verify` | checks a tree in tiers with timings and a log per step ([docs/testing.md](../docs/testing.md#one-command-for-a-tree-pnpm-verify)); `verify-map.json` says which browser tests cover which folders |
| `check.mjs` | `pnpm check` | runs the repository checks below, one line each |
| `browser-tests.mjs` | `node scripts/browser-tests.mjs [--jobs n] [--reruns n] test/<file>.test.mjs ...` | runs desktop browser test files over one shared dev server, build and WebKit; `--reruns` runs a few red files again alone |
| `browser-nightly.mjs` | `node scripts/browser-nightly.mjs --logs <dir> [--jobs n] [--reruns n]` | the `browser-nightly` workflow's run: every browser test file, the big-file timing files of `browser-timing.json` apart and one at a time, then each red file alone, listed as `load` or `real` in `red-files.txt` |
| `work.mjs` | `pnpm work` | the workspace, the tracker, starting and clearing worktrees ([docs/working.md](../docs/working.md)) |
| `installer-macos.mjs` | `pnpm work installer` (macOS) | builds Marxy.app from a ref, checks its seal, keeps a copy, installs it, registers it with Launch Services and writes the `marxy` command |
| `installer-linux.mjs` | `pnpm work installer` (Linux) | builds the .deb from a ref, keeps it, installs its contents under `~/.local`, registers the desktop entry and MIME types and sets the defaults without taking over another app's types; `--uninstall` removes it |
| `installer-windows.ps1` | `pnpm work installer` (Windows) | builds, signs, keeps and installs a Windows installer of a ref |
| `ask.mjs` | `pnpm work ask` | questions for the owner as a page in the default theme, and their answers ([docs/working.md](../docs/working.md#questions-for-the-owner)) |

## Repository checks (run by `pnpm check`)

What each guards is in [docs/testing.md](../docs/testing.md#repository-checks-pnpm-check).

| Script | Reads |
| --- | --- |
| `check-boundaries.mjs` | every import in the packages and the app |
| `check-registry.mjs` | names in source against `registry.json` |
| `check-deps.mjs` | every manifest against `allowlists/dependencies.json` |
| `check-text-owner.mjs` | desktop and core sources for a reference to `TextDecoder` (any spelling) outside the files and counts `allowlists/text-decoders.json` records (a file's text goes through `apps/desktop/src/document/encoding.ts`) |
| `check-one-parse.mjs` | manifests, the lockfile and sources, for a second Markdown parser or sanitiser, and for a whole-file `parseMarkdown(` in the app outside the store |
| `check-tokens.mjs` | `packages/theme/src/tokens.css` against `tokens.contract.json` |
| `check-csp.mjs` | the release CSP and every runtime stylesheet |
| `check-commonplace.mjs` | the bundled reading pieces under `apps/desktop/src/commonplace/` |
| `check-whole-store.mjs` | every call to `.undo()`, `.redo()` or `.apply({` in the app (matched by the method, whatever the receiver is called, on one line or split over two; comments and tests excluded) says where Source typed in every pane is folded first (`foldWholeStore`); fails on one that does not; counts, per file, the reads of a snapshot that skip `asTyped` (typed Source folded, then the snapshot) and fails a file over `allowlists/whole-store-readers.json`; a read with `// unfolded: <why>` at its place is not counted, and a note with no reason or no read fails |
| `check-path-holders.mjs` | what the app keeps under a file's path (state files named in the code, a module's own maps and sets filled under a path) against `allowlists/path-holders.json`: each is carried by a holder registered with `apps/desktop/src/files/moved.ts`, or the list says why it stays |
| `check-listeners.mjs` | window and document listeners in the app added with no signal and no remove, per folder, `keydown` listeners that read `.key` and never call `mayAct(`, per file, and key handlers that read `Enter` or `Escape` and never call `composing(` (or test `isComposing` alone), per file, against `allowlists/listeners.json`; fails only when a count grows |
| `check-coupling.mjs` | how tied together the app is, per folder and file, against `allowlists/coupling.json`: calls to the global `appHandle()`, imports from inside core instead of from the package, pairs of folders that import each other, files over 1,500 lines; fails only when a count grows; `--write` records lower counts (a raise needs `--allow-raise`) |
| `check-shell-can.mjs` | the app, for places that look whether the shell has a call instead of reading `shell.can`, against `allowlists/shell-can.json`; fails only when a count grows; `--list` prints them, `--write` records lower counts |
| `check-scale.mjs` | code shapes that grow faster than the file or fail on a big one (array spreads into calls, DOM queries and layout reads in loops, queue operations in loops, whole-text line splits, run-time patterns), per file, against `allowlists/scale.json`; fails only when a count grows; `--write` records lower counts (a raise needs `--allow-raise`); `--hook` is the Claude Code hook that runs it after an edit |
| `check-identity.mjs` | every tracked file, this branch's name and its commits, for a person's or an AI tool's name in the shapes one arrives in (git identities, home folders, author credits, attribution lines), against `allowlists/home-folders.json` |
| `gate-font-attrs.mjs` | git attributes under `fonts/` |
| `gate-contrast.mjs` | every bundled theme's colours against their contrast floors |

## Gates run by name

| Script | Command | Does |
| --- | --- | --- |
| `gate-licences.mjs` | `pnpm gate:licences` | the licence of every package, crate, grammar and hyphenation pattern |
| `gate-fidelity.mjs` | `pnpm gate:fidelity` | saves are byte-exact over the corpus |
| `gate-no-network.mjs` | `pnpm gate:no-network` | rendering the corpus and the hostile vectors reaches nothing off the machine |
| `gate-bundle.mjs` | `pnpm gate:bundle` | what the shipped bundle may and may not hold, and its size |
| `gate-aesthetics.mjs` | `pnpm gate:aesthetics` | the rendered page over the corpus: grid, measure, contrast, rag; `--mechanical` runs in the `full` tier, and in `changed` when the corpus's recorded kinds changed; known failures are listed by class with a count |
| `gate-highlight-bundle.mjs` | run by core's highlight tests | no grammar off `allowlists/shiki-languages.json` is imported or bundled; in the build, each grammar is defined by one chunk and no page's import graph reaches one (the highlight worker alone loads them) |
| `gate-code-block-layout.mjs` | run by core's highlight tests | code blocks wrap with a hanging indent and never scroll sideways |

The golden and CommonMark gates are core's own ([packages/core/README.md](../packages/core/README.md)).

## Generators

| Script | Writes |
| --- | --- |
| `generate-highlight-languages.mjs` | `packages/core/src/highlight/languages.generated.ts` (the language table) and a second generated file of the lazy grammar imports, from `allowlists/shiki-languages.json` |

## Measurements

None fails on a number; each prints what it measured. Options are in each script's opening comment and
in [docs/testing.md](../docs/testing.md#measurement-tools).

| Script | Measures |
| --- | --- |
| `perf-harness.mjs` (`pnpm perf`) | open, render, typeset, reload and palette timings over the corpus or generated large files |
| `measure-interactions.mjs` (`pnpm perf:interactions`) | a cursor key, the first click, undo, reload from disk, a tab switch and Source to Read on a 195 KB and a 25 KB page in headless Edge: the main thread's task, script, layout and style time and counts, and the top-level nodes taken out and put in; records and compares runs (about ten minutes) |
| `measure-scale.mjs` | every shape of big file (`lib/big-files.mjs`) at each size, opened and used in Chromium (open, a key, scrolls, Source and back, an edit and undo, a reload, find): main-thread task time, layouts and nodes per step, with the growth per doubling of the file |
| `measure-startup.mjs` | cold and warm start of the built binary, from its startup marks |
| `measure-reload.mjs` | live reload of a large transcript, stage by stage |
| `measure-typeset-idle.mjs` | what a 1 MB page writes and how long it holds the main thread, at rest and on a scroll |
| `measure-colour.mjs` | time to the first coloured token and the longest hold when a large code file opens |
| `measure-source-scroll.mjs` | the longest frame and the slow frames while a 9 MB file is scrolled in Source |
| `probe-layout.mjs` | column, gutter and block geometry of every corpus document over widths, sizes and variants |
| `bundle-report.mjs` | what each chunk of the desktop build holds |

## Shared

| File | Is |
| --- | --- |
| `playwright-webkit.mjs` | the WebKit launch every gate and browser test uses (`MARXY_BROWSER_HEADED=1` shows the window) |
| `registry.json` | registered names: startup marks, `marxy:` events, `data-marxy-*` attributes, private properties, files allowed to set markup from strings |
| `verify-map.json` | which browser test files cover which source folders |
| `browser-smoke.json` | the browser test files a pull request runs on a hosted Windows runner (`ci.yml`, job `browser-smoke`); `browser-smoke.test.mjs` keeps them sleep-free |
| `browser-windows.json` | the browser test files proved on a hosted Windows runner (workflow `browser-windows`, run by hand); `browser-smoke.test.mjs` keeps them sleep-free |
| `browser-timing.json` | the browser test files that time work over a big file; the `browser-nightly` workflow runs them apart, one at a time (`browser-nightly.mjs`) |
| `lib/hang.mjs` | a cap on a wait that can hang, one retry of work that hung, a close given a time limit (the aesthetics gate's renders) |
| `lib/repo.mjs` | the repository root, a file walk, staged and changed files, the checks' failure format |
| `lib/imports.mjs` | import specifiers and `invoke(` calls read from the TypeScript syntax tree |
| `lib/stale.mjs` | what `pnpm work clean --stale` may remove: the rules for old worktrees, leftover folders and branches |
| `lib/stale-run.mjs` | the git and file work of `clean --stale`: archive what is worth keeping, then remove |
| `lib/machine-lock.mjs` | lock files in the OS temp folder for what one machine can run once (`check:tauri`'s port) or a few at a time (`verify`'s turn) |
| `lib/perf-record.mjs` | the read-merge-write of `results/perf.json` shared by two test suites |
| `lib/interactions-record.mjs` | the record of `measure-interactions.mjs`: its shape, medians, the comparison of two records and their tables |
| `lib/big-files.mjs` | big files of every shape a reader opens (Markdown of several shapes, text, code, JSON, CSV, JSON Lines, logs, diffs, HTML, YAML) at any size, deterministic, for growth probes and `measure-scale.mjs` |
| `lib/build-ref.mjs` | the source half of `pnpm work installer`: a ref checked out in the installer's worktree with `main` merged in, and its dependencies |
| `lib/workspace.mjs` | the workspace around the checkout, worktrees and branch states |
| `lib/todo.mjs` | the tracker's reader |
| `lib/ask.mjs` | a question set's format, its check, the page it is drawn as, and the cleaning of answers sent back |
| `lib/ask-answers.mjs` | answers as Markdown; the page inlines it, so the page's Copy and `pnpm work ask read` write the same text |
| `lib/ask-page.css`, `lib/ask-page.js` | the question page's own rules over the default theme, and its behaviour |
| `allowlists/dependencies.json` | the npm packages and crates that may be depended on, and those that may never be |
| `allowlists/dependency-licences.json`, `allowlists/crate-licences.json` | licence records for packages and crates whose own metadata does not settle it |
| `allowlists/shiki-languages.json` | the highlighting grammars that may ship, each with its licence |
| `allowlists/hyphenation-patterns.json` | the hyphenation pattern sets that may ship, each with its licence |
| `allowlists/home-folders.json` | the made-up home folder names that tests, fixtures and docs may use |
| `allowlists/listeners.json` | the per-folder count of unowned window and document listeners that `check-listeners.mjs` holds the app to |
| `allowlists/coupling.json` | the counts `check-coupling.mjs` holds the app to |
| `allowlists/shell-can.json` | the counts `check-shell-can.mjs` holds the app to |
| `allowlists/scale.json` | the per-file count of unbounded big-file shapes that `check-scale.mjs` holds the app and the packages to |
| `allowlists/whole-store-readers.json` | the per-file count of snapshot reads that skip `asTyped` and do not say why, which `check-whole-store.mjs` holds the app to |
