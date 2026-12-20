# v0.2.0 readiness audit, 2026-12-19

`main` at `ca0d0a64`, run on all three platforms at once: Osiris (Windows 11), Eris (MacBook Air M5, macOS 26.6.2)
and Iris (Chuwi MiniBook X, CachyOS, GNOME on Wayland). The owner ruled R14 on the back of it (`todo.md`, Release).

## Bottom line

macOS and Windows are ready apart from the rows in `todo.md`'s Release section and the two S1 losses of typed text
(B195, B216). The Linux result is below. No platform showed an app fault the tests had missed.

## Windows (Osiris)

- **Nightly** (`a834d80d`, 05:00): 17 of 19 steps pass (core 4479, theme 313, typeset 112, scripts 528, desktop 1587,
  cargo 715, each with no failures; desktop-browser had one flaky file that passed alone). `build` failed because a smoke launch
  printed its quit mark and was still running 15 s later. `check:tauri` had 119 pass and 2 fail.
- **The smoke stall is load.** The smoke check run five times against the installed `ca0d0a64` build: 25 of 25
  launches clean, first text at a median of 770 ms (720 to 955).
- **The two `check:tauri` reds are test drift.** They looked for an exact byte count on the Facts and file cards
  after #1077 moved them to the one size format (`2 GB`, `8 KB`). Both fail alone on `ca0d0a64`, and the check fixed
  to build its expectation with the cards' own helper passes 121 of 121 (#1092).
- **Installer:** built, self-signed and installed for this user at 11:33 (`builds/20261219-1133-ca0d0a64`). A
  release would be unsigned, so SmartScreen warns once.

## macOS (Eris)

- **Bundle:** `Marxy_0.2.0_aarch64.dmg`, 17.1 MB, in 186 s; the installed app is 24 MB; `gate:bundle` passes
  (30 MB). The gate measures the DMG while `perf-budgets.json` names the installed weight; the app passes either way.
- **Verify**, CI's macOS form: 16 of 16 steps, no reds (core 4509, theme 313, typeset 112, scripts 528, desktop
  1623, cargo 734, check 13).
- **The smoke launch skipped**: the display was asleep, so no frames came; the app rendered and reported no paint,
  which the check treats as correct. There was no startup time from this run.
- **Not run by hand**: no screen access with the owner away. The last hand run was on 2026-11-27.
- **Signing:** ad hoc, `spctl` rejects it; the notes' Gatekeeper steps stand.
- **CI release dry run** on `main`: `release.yml` dispatched (run 50558547268).

## Linux (Iris)

Pending at the time of writing; added when it reports.

## What it changed

- R14 ruled; the file-association change (`r14-associations`).
- Rows R36 (the release workflow for Windows and Linux), R37 (the notes for three platforms), R38 (a hand run on each
  platform before the tag).
- B195 (#1066, approved, to rebase) and B216 (an IME composition's keys act as plain keys; S1 on the owner's ruling
  for B195) before the tag.
