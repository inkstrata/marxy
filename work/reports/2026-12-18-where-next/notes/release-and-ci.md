# Release state and the health of the checks

Notes from a read-only survey of main at 801e18c7 and the repository's workflow runs, 18 Dec 2026. The report above this folder cites them.

## A) Release gates

Source: `work/reports/2026-11-26-release-readiness/` (README plus reports 01 to 07), checked against `main` at `801e18c7` (2026-12-19 UTC), `work/todo.md` and the code.

The report proposes v0.2.0 as a macOS Apple-silicon pre-release. Its order: sync, round 16, Mac fixes, packaging, a hand session on the Mac, tag. The owner's decisions are R14 (still open) and the file-association set. Round 16 is no longer waited for (`work/todo.md`, "Release" intro). [read]

- **Gate A, `ci` green on `main` twice in a row**: met right now, but `main` was red as late as 12-18 08:30. The newest 2 runs are green. [read]
- **Version bump**: met. `apps/desktop/src-tauri/tauri.conf.json`, `apps/desktop/src-tauri/Cargo.toml` and `apps/desktop/package.json` all say 0.2.0; root `package.json` says 0.0.0, which is fine. [read]
- **Release notes and README install section**: met. `docs/releases/0.2.0.md` and "Install a release" in `README.md` both exist. [read]
- **`release.yml` checks (tag against version, `ci` green on the tagged commit, seal, notices, `gate:bundle`, draft then publish)**: met in code. [read]
- **Dry run by dispatch**: met once. It ran green on 2026-11-27 on `agent/release-packaging`, before the later changes. [read]
- **Gate B, the dry-run DMG installs and launches from a download**: unknown. No record of a download-and-install test. [inferred]
- **Mac hand session (M2)**: partly done. `work/todo.md` says the hand run was done 2026-11-27 and R10 and R11 were real and fixed. Nothing records a session on a current DMG. B184 (Ctrl+D on a Mac) and W10 are still open. [read]
- **Round 16 and wave 5**: round 16 is being rebuilt as `budgets-text`, `budgets-containers`, `teardown-rest` (M1, open). Wave 5 is after the tag. [read]
- **R2, disable the zombie `nightly` workflow**: met. `gh workflow list` finds no `nightly` workflow, and none is in `.github/workflows`. [read]
- **Tag decision (R14)**: unmet. It sits in "Waiting on the owner" in `work/todo.md`. [read]

The `v0.2.0` tag was pushed once on 2026-11-27 and the release run failed at "Require ci to have passed on the tagged commit". The tag is gone now; the remote has only `v0.1.0` plus `archive/*`. [read]

Release runs seen: 2026-11-27 08:40 push `v0.2.0` failure; 2026-11-27 08:03 dispatch `agent/release-packaging` success; 2026-10-07 `v0.1.0` pushes and a dispatch, all success. [read]

## B) Per platform

| | Windows | macOS | Linux |
| --- | --- | --- | --- |
| Built | every nightly; `build` passed 12-18 | `release.yml`, DMG, aarch64 only; CI `build` on main pushes | `installers` workflow nightly (AppImage); CI `linux` job |
| CI-verified | `ci` windows job, browser smoke, `aesthetics`; real-window `check:tauri` (about 120 cases) | `ci` macos job, no browser suite (M4: 14 files fail on WebKit) | unit suites, `cargo test`, smoke under Xvfb |
| Used by a person | up to round 6; nothing since round 9 tried (W5, W7) | hand session 11-27; none on a current build | never (M3) |
| Installer | NSIS, per-user, built only by `pnpm work installer`; not in `release.yml` | DMG in `release.yml`; local installer (`scripts/installer-macos.mjs`) makes a zip and optionally a DMG | `.deb` and AppImage (`scripts/installer-linux.mjs`); the AppImage registers no file types |
| Signed | self-signed (`MARXY_SIGN=self`, or Azure Artifact Signing, not set up; `docs/development.md` lines 118-119) | ad hoc (`"-"`, `tauri.conf.json:143`), not notarised; `release.yml` has hooks for Apple secrets, none set | no |
| Newest device result | 12-18 (`nightly/2026-12-18-windows.json`, sha `68892742`): red (`cargo`, `tauri` failed; 17 of 19 steps ok; install skipped, "Marxy is running") | 12-17 (`nightly/2026-12-17-macos.json`, sha `7bb940be`): slept, nothing ran. The last verify was 12-08 (1 step, ok) | CI only |

Packaging facts [read]:
- Bundle identifier `dev.marxy.app`; `minimumSystemVersion` 13.0 (`tauri.conf.json:142`).
- Bundle targets: `dmg`, `appimage`, `deb`, `nsis`. Windows NSIS is `currentUser` with `installer-hooks.nsh`.
- 10 file-association groups. Examples: Markdown (`md`, `markdown`, `mdown`, `mkd`) Default; "Logs, data and mail" Default; "Source and text" Alternate; PDF Alternate; Image Alternate.
- No updater: `docs/desktop-shell.md:547` says there is no updater and no telemetry. The only network code is remote images (`ureq`).
- `pnpm work installer` (`scripts/work.mjs` line 340): macOS runs `installer-macos.mjs` (build, seal check, keep zip, swap into `/Applications` or `~/Applications`, register, `marxy` shim); Linux runs `installer-linux.mjs` (build `.deb`, install under `~/.local`); Windows runs `installer-windows.ps1` (build, sign `self|azure|none`, check signatures, keep, install, launch).

`check:tauri` covers about 120 cases (119 pass and 1 fail on the 12-10 run), Windows only: `apps/desktop/scripts/tauri-check.mjs:31` returns early when the platform is not `win32`. There is no real-window check for macOS or Linux, only the smoke launch (`apps/desktop/scripts/smoke-cli-open.mjs`). [read]

## C) CI health

Workflows in `.github/workflows/`:
- `ci.yml` (`ci`): triggers pull_request, push to main, dispatch. Jobs: `macos`, `windows`, `linux`, `browser-smoke` (Windows), and `ci` (the check branch). A pull request runs the `changed` tier; a push to main runs `full`; macOS also runs the release build on main only.
- `browser-nightly.yml`: cron 10:30 UTC, dispatch. One job `browser` on `windows-latest`, 240 minute limit.
- `browser-windows.yml`: dispatch only. One job `browser` on `windows-latest`.
- `installers.yml`: cron 09:30 UTC, dispatch, and pull requests touching the file. One job `linux`.
- `release.yml`: push of `v*` tags, dispatch. One job `build` (macOS aarch64, DMG).

Numbers:
- **`main` `ci` runs since 12-11** (250 fetched, 155 in range): 90 success, 11 failure, 54 cancelled. That is 58% green of all runs, or 89% of the 101 that finished. [read]
- **By day (success / failure / cancelled)**: 12-11 17/2/7; 12-12 13/1/7; 12-13 21/2/22; 12-14 8/3/1; 12-15 7/1/0; 12-16 and 12-17 no runs; 12-18 23/2/17; 12-19 1/0/0. [read]
- **Red `main` runs since 12-11**: 12-18 08:30 (#1048, run 50257386308), 12-18 01:13 (run 50199269482), 12-15 22:00 (#1023, run 49658062098), 12-14 22:18 (#1016, run 49407138414), 12-14 15:31 (run 49322676716), 12-14 08:04 (run 49240750288), 12-13 05:30 (run 49071948355), 12-13 04:59 (run 49069322085), 12-12 04:21 (run 48930269405), 12-11 18:30 (run 48848031049), 12-11 08:00 (run 48740995319). [read]
- **Causes recorded**: a macOS job sat queued for two days and held the merge gate (`auto-state` `nights/2026-12-17-now.md`); a cancelled macOS job turned `ci` red (`nights/2026-12-18-friday.md`); `main` was red from #1001 until fix-main #1031 merged (`nights/2026-12-18-now.md`). [read]
- **Last green Windows nightly**: none on the `auto-state` branch. `nightly/2026-12-09-windows.json` failed `unit-core`, `unit-scripts`; `2026-12-10-windows.json` failed `unit-core`, `unit-scripts`, `tauri`; `2026-12-18-windows.json` failed `cargo`, `tauri`. The 12-17 plan says "no Windows nightly since 10 Dec (B173)". [read]
- **macOS device nightlies**: 2026-12-07 and 12-08 have a one-step verify ok; every other file in December has no verify (install pull ok, "smoke skipped (no frames)"); 12-17 slept. [read]
- **`browser-nightly`, last 10**: all failure. 12-18 16:26 (50337979671), 12-17 16:48 (50105639651), 12-16 19:59 (49891285429), 12-16 04:49 (49721344292), 12-15 07:52 (49491997114), 12-14 02:06 (49196158964), 12-13 02:11 (49055027658), 12-12 03:38 (48926214792), 12-11 03:44 (48708039886), 12-10 04:03 (48469076819, dispatch). [read]
- **Newest failed `browser-nightly` (50337979671)**: from the `browser-nightly-logs` artifact (`summary.json`, `red-files.txt`). Suite group: 309 files, 6482 s, 2739 pass, 12 fail, 4 skip. Timing group: 9 files, 844 s, 94 pass, 0 fail. 7 "real" reds: `test/demo-tour.test.mjs`, `test/frame-settings.test.mjs`, `test/left-out.test.mjs`, `test/live-reload.test.mjs`, `test/module-state.test.mjs`, `test/notices-pill.test.mjs`, `test/shell-boundary.test.mjs`. 4 "load" reds: `test/explorer-glance.test.mjs`, `test/explorer-pictures.test.mjs`, `test/palette-preview.test.mjs`, `test/paste-source.test.mjs`. [read]
- **`installers`, last 10**: all success. 12-18 15:54 (50331778778), 12-17 15:57 (50095053573), 12-16 19:34 (49886077632), 12-16 04:28 (49718568740), 12-15 06:56 (49483502204), 12-14 01:15 (49190489460), 12-13 01:26, 12-12 02:44, 12-11 02:49, 12-10 00:17. [read]

Night and day runs, 12-16 to 12-18 (`auto-state` `nights/`): no agent runs 15 to 17 Dec per the 12-17 plan. 12-17 now-run: queue 8 listed, none buildable, stopped "queue stale". 12-18 night: stopped, no startable pieces (F43 after F41, F51 after F50, E22 is L, B165 needs an owner decision). 12-18 day: stopped, CI macOS runner scarcity, main red, merges held. 12-18 Friday: 3 ready rows built (#1061, #1062 merged, #1064), stopped at the soft 5-hour line. 12-18 now: stopped, queue done to its blocked tail. [read]

Learned lines worth keeping: the week's queue table lists pieces already on main (F34 via #911); a macOS job queued for two days held the gate; the week plan lags the tracker. [read]

## D) Top 10 blockers to tagging a first pre-release

1. The release decision R14 is unmade (`work/todo.md`, "Waiting on the owner"). [read]
2. The tag-time `ci` gate needs a green run on the exact tagged commit, and `main` often has an unfinished or cancelled run from macOS runner scarcity. The first tag attempt (2026-11-27) failed this way. [read]
3. No download-and-install test of a current DMG (Gate B). [inferred]
4. No Mac hand session since 11-27, and B184 (Ctrl+D removes a part on a Mac) is unchecked (`work/todo.md`, "To try in a real window"). [read]
5. Windows has no download: `release.yml` has no Windows row, and the installer is built and self-signed on one machine only. [read]
6. The Windows nightly is red, so there is no real-window evidence for current `main`: `cargo` and `tauri` failed on 12-18. [read]
7. `browser-nightly` has been red every night since 12-10, with 7 real-red files on 12-18. [read]
8. Open S1 data-loss rows from hunt 10: B195 (late typing lost after "Open without saving") and B174 (held key repeats an action that should run once). [read]
9. Linux has never been used on a desktop (M3), and the AppImage registers no file types. [read]
10. Signing: macOS is ad hoc and needs a manual Open Anyway step; Windows is self-signed, so SmartScreen will warn. [inferred]

## E) What in the release-readiness report is stale against `main`

- "Version says 0.1.0": done, now 0.2.0. [read]
- Release notes, the README install section, the `release.yml` tag checks, the `codesign` and `gate:bundle` steps, LICENSE and notices in the bundle (R5 to R9): all built. [read]
- "Zombie `nightly` workflow still fails daily": gone. [read]
- "Nobody has used the Mac build": a hand run happened 11-27, and R10 and R11 proved real and were fixed. [read]
- "Linux never built": it is built nightly as an `.deb` and AppImage (#880). [read]
- `docs/releases/0.2.0.md` still says "Linux has never been built" and "no Windows download". The first is stale. [read]
- `work/STATE.md` on `main` is itself stale (the plan's pull request rewrites it as of 12-17): dated 12-10, it says 117 `check:tauri` cases against 119 or 120 now, and it still lists the explorer as next. [read]
- The report says "Round 16 before the tag". `work/todo.md` now says it is not waited for. [read]

## F) Distribution questions nobody has answered in the repository

- Updates under the no-network rule: `docs/desktop-shell.md:547` says there is no updater and no telemetry. Nobody has chosen between manual download, an opt-in check, or a package manager. [read]
- Cost of Apple Developer ID and notarisation, and of Windows signing. The Azure option is documented in `docs/development.md` but not set up. [read]
- Store or package manager (Homebrew cask, winget, Mac App Store): nothing in the docs. [read]
- Website or download page: only GitHub Releases. [read]
- Intel Macs: unsupported, with no reasoning recorded. [inferred]
- Who supports pre-release users, and where bug reports go: no issue template or contact found. [inferred]

**Checked afterwards (the report, section 3).** The 12-18 `cargo` failure is one test, "the watch was not registered again" (`watch/spawn_notify.rs:939-945`), cause not known; the `tauri` failure is a stale case of the check. Of the seven real red browser files, #1061 mended three; the other four were run on `main` and are still red.

## Not checked

- The cause of the 12-18 `cargo` failure on the Windows nightly.
- The cause of each of the 11 red `ci` runs on `main`, commit by commit.
