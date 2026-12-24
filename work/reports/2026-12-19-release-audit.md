# v0.2.0 readiness audit, 2026-12-19

`main` at `ca0d0a64`, run on all three platforms at once: Osiris (Windows 11), Eris (MacBook Air M5, macOS 26.6.2)
and Iris (Chuwi MiniBook X, CachyOS, GNOME on Wayland). The owner ruled R14 on the back of it (`todo.md`, Release).

## Bottom line

macOS and Windows are ready apart from the rows in `todo.md`'s Release section and the two S1 losses of typed text
(B195, B216), and B184 on the Mac. Linux ships too: no S1, and its one red, the AppImage's size against a budget
meant for an installed size, is a budget to set. No platform showed an S1 or S2 fault the tests had missed apart from B184.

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

- **Bundle**, cold, 9 min 33 s: `Marxy_0.2.0_amd64.deb` 15.6 MB (installed 26.8 MiB; depends on
  `libwebkit2gtk-4.1-0`, `libgtk-3-0`) and `Marxy_0.2.0_amd64.AppImage` 121.4 MB; the binary is 27.5 MB. The `.deb`
  does not install on Arch; `pnpm work installer` (for one user, under `~/.local`) is the Arch path and worked.
- **`gate:bundle` failed on the AppImage**: 121.4 MB against the 25 MB Linux limit, which was set for an installed
  size. An AppImage carries WebKitGTK and GTK. Built on the release workflow's Ubuntu 22.04 runner it is 91.4 MB; it
  now has a 100 MB limit of its own (#1093).
- **Verify**, CI's Linux form at `--depth full`: 16 of 16 steps, none flaky, 23 min (core 4505, theme 246, typeset
  35, scripts 510, desktop 1623, cargo 719, check 13); smoke first text at a median of 1,064 ms over 5 launches.
- **The real window**, the installed build driven in a headless GNOME Shell 50 on Wayland with a virtual keyboard
  and pointer (a real compositor, not a person at the desk; GTK's own file chooser, not the portal's). Passed:
  launch (window 0.21 s, first text 1.1 s cold, 0.37 s warm), opening from the command line and into the running
  instance, the desktop entry and `gio open` on a `.md` (201 types offered), the Open dialog, Save As, an edit
  saved with every CRLF and the trailing blank kept, Read and Source keeping the place both ways, JSON, CSV, PNG,
  PDF and code, tabs and split, a move by another program noticed, closing with unsaved edits asking and "Close
  without saving" leaving the bytes alone, and a relaunch restoring tabs, split, panel and settings.
- **Not run**: the tray (GNOME has none), the portal dialogs, HiDPI and fractional scaling, X11.

This meets most of M3; a person at the desk has still to run it (R38).

## Found and not yet rows

- **Settings, Variant, Light** writes `variant = "light"` to `config.toml` but the window stays dark until a
  relaunch (Linux, fresh profile; S3; perhaps a case of B52's family; not yet tried on the other two).
- After scrolling with PageDown, switching to Source goes back to the old selection off screen, not to what is
  shown (Linux; S3).
- Hover tips stay after a click until the pointer moves (Linux, a virtual pointer; cosmetic).
- Code colours arrive about 2 s after the page (Linux).
- **B184 reproduced** on Eris in WebKit with Mac keys: Control+D removes the part under the cursor, Control+J moves
  it, and Control+A, E, N and R open the Look, Source, a margin note and the verb menu. Undo restores the part, so
  it is S2, but Control+A and E are a Mac reader's line keys. Fixed before the tag.

## What it changed

- R14 ruled; the file-association change (`r14-associations`).
- Rows R36 (the release workflow for Windows and Linux) and R38 (a hand run on each platform before the tag); the
  notes for three platforms (`docs/releases/0.2.0.md`) in the same pull request.
- B195 (#1066, approved, to rebase) and B216 (an IME composition's keys act as plain keys; S1 on the owner's ruling
  for B195) before the tag.
