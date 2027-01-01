# Marxy: where `main` stands

As of the morning of Friday 1 January 2027 (`main` at `474a18ea`). The weekly plan rewrites this page; what each week
landed is in `weeks/` and `ledger.md`. Paths are relative to `work/` unless they start with a top-level folder.

## Bottom line

v0.2.0 went out on 23 December as a pre-release for macOS on Apple silicon, Windows and Linux. **No person has used the
installed 0.2.0 on any system** (R38). 0.3 is three bets (`docs/direction.md`). The owner's sessions of 24 and 25 December
landed about 110 pull requests, and then the week stood still: what was left of its queue waited on pull requests held
for the owner. **Nothing that landed since 24 December has been tried in the installed app by a person, or on a Mac.**

## New since 24 December

- A path, a `path:line` or a file's name written in a page leads to its file, in a page, a session's turn and a big file's
  lines.
- A big page draws its first screen from its first 64 KB, and an edit, its undo and a reload work over the blocks they touch.
- The columns and the table follow the disk. One file keeps one tab, one pin and its notes however its path is spelled.
- *What changed* marks what another program changed, all of it and nothing else, with words typed around it.
- What is kept of unsaved text is seen, counted and thrown away in Settings.
- A report's finding ids hang in the margin. Print… prints the page in front, every row and every column of it.
- Export's bundle says what it gives away and which of its links will not work.
- Mail, sheets, archives and cards say only what they know, and a file opens as what its bytes say.
- Sound and film play on Linux. A settings file edited by hand is followed on Windows.
- The gate checks the tree a merge would make before it makes it.

## The bets of 0.3

| Bet | Today | Its test |
| --- | --- | --- |
| Reports read as reports | 462 of 531 working pages on 24 December (87%), not counted since; paths and `path:line` open what they name; a session shows its tool calls; commit ids are dead text (the owner's question); findings are not yet a list and the outline is an essay's (F121); a session shows its tool's words as the reader's (F120) | four in five; paths open what they name; tool calls shown |
| Pages that run | nothing runs. Lockdown (#1148) has four review changes to make and an owner's merge; the shell's record it switches off is in (#1139) and its next part is held (#1147); Run (F71) starts by closing WebRTC | one press, offline, sealed; Lockdown turns it off |
| Big pages open at once | the first screen comes from the first 64 KB (#1128: three to seven times sooner on its branch; not measured on `main`); the whole page is set only after 2.5 s in Edge and 6.8 s in WebKit at 1 MB, and a click on a block waits for it (L24) | first screen within 1 s, and keys answered from then |

Of the groundwork beside the bets, one suite for every shell is in, and a shell says what it can do (#1139); the app still
looks for 121 calls itself (Q12).

## Platforms

| Platform | Last checked by a machine | Last used by a person |
| --- | --- | --- |
| Windows | the nightly every morning; 1 January at `474a18ea`: 18 of 19 steps, `unit-desktop` red (B351); the installer installed and started | an earlier build |
| macOS | a check on 30 December at `8e7b307c`: the installer built and not installed, launch skipped (no frames); `ci`'s Mac job runs only by hand since 24 December (#1113) | 27 November |
| Linux | `ci` on every push; the window check runs there since #1181 | never |

`browser-nightly` on GitHub was red on every night from 25 to 31 December (`lifetimes`, B284; its mend waits in #1150).

## Known to be broken

- On Windows `unit-desktop` fails on an unchanged `main` (B351), so a Windows verify is red whatever a change does.
- A closed document is still held in memory by the records of *what changed* (B284).
- Export's PDF probably does nothing on macOS (B280, not seen: needs a Mac).
- A file not in UTF-8 is still read as UTF-8 by some paths (B112); Select all on an HTML mail leaves its body out (B117).
- 129 bug rows are open, so the hunts stay paused.

## The automation

Runs, budget, merge gate and owner's override: `scripts/auto/README.md`. In the week of 25 December the scheduled runs
landed three pull requests; nine of eleven found nothing they could start. The gate and the builds run on one PC, and
nothing merges while it is off. Open and held for the owner: #1147, #1148, #1150, and the file-verbs design #1067.

## Only on one disk

- `keys-config` (F67, 17 uncommitted files) is on the owner's Windows PC.
- The branches lost with the first Windows checkout: row M1 in `todo.md`.
