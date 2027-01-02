# Marxy: where `main` stands

As of the evening of Friday 1 January 2027, before the reset (`main` at `a7e17c47`). The weekly plan rewrites this
page; what each week landed is in `weeks/` and `ledger.md`. Paths are relative to `work/` unless they start with a
top-level folder.

## Bottom line

v0.2.0 went out on 23 December as a pre-release for macOS on Apple silicon, Windows and Linux. **No person has used
the installed 0.2.0 on any system** (R38). 0.3 is three bets (`docs/direction.md`). The owner's sessions of 24 and 25
December landed about 110 pull requests, and then the week stood still: what was left of its queue waited on pull
requests held for the owner, which merged on 1 January. **Nothing that landed since 24 December has been tried in the
installed app by a person, or on a Mac.**

## New since 24 December

- A path, a `path:line` or a file's name written in a page leads to its file, in a page, a session's turn and a big file's
  lines.
- A big page draws its first screen from its first 64 KB, and an edit, its undo and a reload work over the blocks they
  touch.
- The columns and the table follow the disk. One file keeps one tab, one pin and its notes however its path is spelled.
- *What changed* marks what another program changed, all of it and nothing else, with words typed around it.
- What is kept of unsaved text is seen, counted and thrown away in Settings.
- A report's finding ids hang in the margin. Print… prints the page in front, every row and every column of it.
- Export's bundle says what it gives away and which of its links will not work.
- Mail, sheets, archives and cards say only what they know, and a file opens as what its bytes say.
- Lockdown, in Settings, keeps Marxy to the file it shows.
- Sound and film play on Linux. A settings file edited by hand is followed on Windows.
- The gate checks the tree a merge would make before it makes it.

## The bets of 0.3

| Bet | Today | Its test |
| --- | --- | --- |
| Reports read as reports | 462 of 531 working pages on 24 December (87%), not counted since; paths and `path:line` open what they name; a session shows its tool calls; commit ids are dead text (the owner's question); findings are not yet a list and the outline is an essay's (F121); a session shows its tool's words as the reader's (F120) | four in five; paths open what they name; tool calls shown |
| Pages that run | nothing runs on `main`. Lockdown is in (#1148, with #1147 inside it, and #1231); Run (F71) is draft #1233, in an owner's session | one press, offline, sealed; Lockdown turns it off |
| Big pages open at once | measured on `main` at `b7c53404`, 1 and 2 January: 1 MB shows its first line in 0.3 to 0.5 s in Edge and 0.6 to 0.8 s in WebKit (six runs of `first-screen.test.mjs`, hosted Windows); at the end of a nightly's suite the last four gave up to 0.6 s and 1.6 s. With #1235 a click, the right button and a link to a heading there answer within 0.1 s, where they waited 1.0 to 1.7 s in Edge and 2.0 to 2.8 s in WebKit. The whole page still takes seconds, and a link further down waits for it (L24) | first screen within 1 s, and keys answered from then |

Of the groundwork beside the bets, one suite for every shell is in, and a shell says what it can do (#1139, #1148); the
app still looks for a call itself in 88 places (Q12).

## Platforms

| Platform | Last checked by a machine | Last used by a person |
| --- | --- | --- |
| Windows | the nightly every morning; 1 January at `474a18ea`: 18 of 19 steps, `unit-desktop` red (B351); the installer installed and started | an earlier build |
| macOS | a check on 30 December at `8e7b307c`: the installer built and not installed, launch skipped (no frames); `ci`'s Mac job runs only by hand since 24 December (#1113) | 27 November |
| Linux | `ci` on every push; the window check runs there since #1181 | never |

`browser-nightly` on GitHub was red on every night from 25 December to 1 January; the last four runs had seven to ten red
files each. #1150 mends two of them (`lifetimes`, `gate-entry`) and landed after the run of 1 January; `index-service`,
`markdown-lines`, `pane-set` and `single-instance` were red in all four and have no row that names them.

## Known to be broken

- On Windows `unit-desktop` fails on an unchanged `main` (B351), so a Windows verify is red whatever a change does.
- Export's PDF probably does nothing on macOS (B280, not seen: needs a Mac).
- A file not in UTF-8 is still read as UTF-8 by some paths (B112); Select all on an HTML mail leaves its body out (B117).
- 130 bug rows are open, so the hunts stay paused.

## The automation

Runs, budget, merge gate and owner's override: `scripts/auto/README.md`. In the week of 25 December the scheduled runs
landed three pull requests; nine of eleven found nothing they could start. The owner's sessions of 1 January landed
six more. The gate and the builds run on one PC, and nothing merges while it is off. Open and held for the owner: the
file-verbs design #1067.

## Only on one disk

- `keys-config` (F67, 17 uncommitted files) is on the owner's Windows PC.
- The branches lost with the first Windows checkout: row M1 in `todo.md`.
