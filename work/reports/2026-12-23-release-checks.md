# v0.2.0: what was checked before the tag

The release commit is `f1e376be`. "Passed" means a run has a result, on the commit the line names. "Deferred" means nobody
has checked it for this release: on 23 December the owner chose to tag without waiting for those. A deferred check is not a
pass, and each stays open after the tag.

## Passed

| Check | On | Result |
| --- | --- | --- |
| `ci` on `main`: the full tier on macOS, Windows and Linux, without the browser and real-window suites and the steps each hosted runner leaves out (`docs/testing.md`), the Windows release build among them | `f1e376be` | passed, run 51298045061. The macOS job found no runner at first and passed on the rerun |
| Release dry run: DMG, NSIS installer, AppImage and `.deb` | `f1e376be` | all three built, run 51298089717. The Mac and Linux bundles passed their size, notices and (Mac) seal checks; on Windows only the installer's presence is checked |
| The browser tests of B195 and B216, the two losses of typed text that held the tag (`open-typed-during-read`, `ime-keys`) | `9581ff9c`, 22 December | neither was red in `browser-nightly`, run 51125346308, though the run failed on other files. The fixes, #1066 and #1096, are in the release commit; `ci` does not run these tests |
| Windows nightly: 19 of 19 steps, the real window (`check:tauri`) and the installer's smoke launch among them | `4f4b5912`, 20 December | passed; older than the release commit |
| macOS installer check on the owner's Mac | `f086a0c1`, 20 December | the installer built; the smoke launch was skipped, with no frames drawn; older than the release commit |
| The installed Linux build driven in a headless GNOME on Wayland, without a person | `ca0d0a64`, 19 December | passed; older than the release commit. The tray, the portal dialogs, X11, HiDPI and fractional scaling were not tried |

## Deferred

| Check | Why it matters |
| --- | --- |
| The hand check on Windows, macOS and Linux (R38; the lists are in `2026-12-22-direction/`) | nobody has used this installed build. The last hand run on a Mac was on 27 November, and no person has run it on Linux |
| The whole browser suite on `main` (`browser-nightly`) | it has never been green. #1070 mends its known reds, and no nightly has run since that merged |
| The real window on the release commit itself (`check:tauri`) | the owner was using the machine. The older pass is above. Since then, #1066, #1070, #1094, #1101 and #1102 have touched app or package source |
