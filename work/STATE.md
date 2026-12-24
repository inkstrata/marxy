# Marxy: where `main` stands

As of Thursday 24 December 2026 (`main` at `ee4c271c`). The weekly plan rewrites this page; what each week landed is in
`weeks/` and `ledger.md`. Paths are relative to `work/` unless they start with a top-level folder.

## Bottom line

v0.2.0 went out on 23 December as a pre-release for macOS on Apple silicon, Windows and Linux, and the browser suite
passes whole for the first time. **No person has used the installed 0.2.0 on any system** (R38). 0.3 is three bets
(`docs/direction.md`), and none of them has moved far yet.

## New since 18 December

- Text typed while a file opens, or through an input method, is kept. A held key acts once.
- One menu for a file wherever it is shown. A file that another program renames while you read it keeps its place, its pin
  and its line in Recent.
- Cards lead with a verdict and its source, archives show what fills them, and one table names every kind of file.
- The look is changed beside the page: looks in the Drawer, dials in the Side, and no Studio.
- One tag builds and publishes all three systems. Marxy is offered for data files, notebooks and mail, never made their
  default.

## The bets of 0.3

| Bet | Today | Its test |
| --- | --- | --- |
| Reports read as reports | 2 of 530 agent-written pages do; a path written in one is dead text; a session opens on its own unknown lines | four in five; paths open what they name; tool calls shown |
| Pages that run | nothing runs. The sealed frame was proved on Windows and macOS by a spike | one press, offline, sealed; Lockdown turns it off |
| Big pages open at once | 1 MB shows its first line in 1.5 s in Edge and 4.8 s in WebKit; a key then takes 0.05 and 0.12 s | first screen within 1 s |

The figures are in `reports/2026-12-24-after-0-2/`. The groundwork beside them, one suite for every shell and a shell that
says what it can do, is not started (Q12, Q13).

## Platforms

| Platform | Last checked by a machine | Last used by a person |
| --- | --- | --- |
| Windows | 24 December, `b49c2aa3`: 19 of 19 steps, the real window and the installer among them | an earlier build |
| macOS | `ci` on every push, without a real window; an installer built on 20 December whose launch drew no frames and was skipped | 27 November |
| Linux | `ci` on every push; an installed build driven without a person on 19 December | never |

`browser-nightly` passed on 23 and 24 December. On a Mac 14 browser test files still fail (M4).

## Known to be broken

- What you have just typed in Source is missed by Compare, `:N` and some copies (B177), and unsaved text is held in
  memory only, so a crash takes it (R33).
- A file renamed by another program loses its margin notes and its encoding, and a tab behind the one in front loses its
  file (B218). A folder's list does not change when the disk does (B204).
- Holding Enter can type into the file it opened (B209), and *Open all* opens one file (B219). Both have a pull request.
- 102 bug rows are open, so the hunts are paused.

## The automation

Runs, budget, merge gate and owner's override: `scripts/auto/README.md`. It landed 3 of this week's 38 pull requests by
itself; sessions the owner started did the rest. The gate and the builds run on one PC, and nothing merges while it is
off. A macOS job that GitHub gives no machine turns `main` red with no fault in the code: rerun it.

## Only on one disk

- `menu-frame` (F90, seven commits) and `keys-config` (F67, 17 uncommitted files) are on the owner's Windows PC.
- The branches lost with the first Windows checkout: row M1 in `todo.md`.
