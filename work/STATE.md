# Marxy: where `main` stands

As of the evening of Thursday 24 December 2026 (`main` at `63f51c34`). The weekly plan rewrites this page; what each week
landed is in `weeks/` and `ledger.md`. Paths are relative to `work/` unless they start with a top-level folder.

## Bottom line

v0.2.0 went out on 23 December as a pre-release for macOS on Apple silicon, Windows and Linux. **No person has used the
installed 0.2.0 on any system** (R38). 0.3 is three bets (`docs/direction.md`). On the evening of 24 December the owner had
the first week of them built at once and 27 pull requests landed: the first bet has moved a long way, the second has its
wall, the third is in review. **Nothing that landed that evening has been tried in the installed app or on a Mac.**

## New since 18 December

- Text typed while a file opens, or through an input method, is kept. A held key acts once.
- One menu for a file wherever it is shown. A file that another program renames while you read it keeps its place, its pin
  and its line in Recent.
- Cards lead with a verdict and its source, archives show what fills them, and one table names every kind of file.
- The look is changed beside the page: looks in the Drawer, dials in the Side, and no Studio.
- What you typed and did not save is offered back after a crash. A page that another program changed says so and marks where.
- A report opens as a report, with its tables set to be looked up. A session opens on its conversation, under its own title.
  A link opens whatever file or folder it names.
- Every part of the window has its right-click menu.
- One tag builds and publishes all three systems. Marxy is offered for data files, notebooks and mail, never made their
  default.

## The bets of 0.3

| Bet | Today | Its test |
| --- | --- | --- |
| Reports read as reports | 462 of this repository's 531 working pages do (87%), and their tables are set; findings, the list form and the outline are drawn and not built; links open what they name; a path written as text is still dead (#1144 is open); a session shows its tool calls | four in five; paths open what they name; tool calls shown |
| Pages that run | nothing runs. The sealed frame was proved on Windows and macOS by a spike, and commands are now answered only for the app's own page; WebRTC leaves that frame in Chromium and has to be closed first (F71) | one press, offline, sealed; Lockdown turns it off |
| Big pages open at once | measured on `main` at `b7c53404`, 1 and 2 January: 1 MB shows its first line in 0.3 to 0.5 s in Edge and 0.6 to 0.8 s in WebKit (six runs of `first-screen.test.mjs`, hosted Windows); at the end of a nightly's suite the last four gave up to 0.6 s and 1.6 s. With #1235 a click, the right button and a link to a heading there answer within 0.1 s, where they waited 1.0 to 1.7 s in Edge and 2.0 to 2.8 s in WebKit. The whole page still takes seconds, and a link further down waits for it (L24) | first screen within 1 s, and keys answered from then |

The figures of the start are in `reports/2026-12-24-after-0-2/`. Of the groundwork beside the bets, one suite for every shell
is in, and the first part of a shell that says what it can do is approved (Q12, #1139).

## Platforms

| Platform | Last checked by a machine | Last used by a person |
| --- | --- | --- |
| Windows | 24 December, `b49c2aa3`: 19 of 19 steps, the real window and the installer among them | an earlier build |
| macOS | not since 24 December, when the owner had `ci`'s Mac job run by hand only (#1113); until then on every push, without a real window; an installer built on 20 December whose launch drew no frames and was skipped | 27 November |
| Linux | `ci` on every push; an installed build driven without a person on 19 December | never |

`browser-nightly` passed on 23 and 24 December, before the evening's landings; a run over them was started that night (run
51727916021). On a Mac 14 browser test files still fail (M4).

## Known to be broken

- A folder's list in the columns does not change when the disk does (B204; #1132 is open).
- One file opened under two spellings of its path is two tabs, two pins and two lines in Recent (B225; #1133 is approved).
- With words typed both above and below another program's change, *What changed* says nothing changed (B258). *Open all* with
  unsaved text in front opens one file (B226).
- 104 bug rows are open, so the hunts are paused.

## The automation

Runs, budget, merge gate and owner's override: `scripts/auto/README.md`. It landed 3 of this week's 38 pull requests by
itself; sessions the owner started did the rest. The gate and the builds run on one PC, and nothing merges while it is
off. Two pull requests that are green alone can turn `main` red together, as on the evening of 24 December (A4).

## Only on one disk

- `keys-config` (F67, 17 uncommitted files) is on the owner's Windows PC.
- The branches lost with the first Windows checkout: row M1 in `todo.md`.
