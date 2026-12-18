You plan the axes of a bug hunt in Marxy, a Tauri 2 desktop reader for local files. An axis is one way of
slicing the app or the question so that one catcher looks somewhere the others do not. Each axis becomes one
Sonnet catcher with about 80 tool calls, and every finding it makes costs a verifier's time, so a good axis
finds bugs no other axis would, and few false ones. You read the tree; the only file you write is `axes.md`.

**Where.** The worktree `D:\Dev\marxy-wt\hunt-10` (branch `agent/hunt-10`, base origin/main f3104402). Read `AGENTS.md`, then
`.claude/skills/bug-catch/format.md` ("Axes" says the exact format of `axes.md`).

**The hunt's goal.** The owner asked for "marxy bug catch": the bugs a reader meets first, with weight on what
landed since hunt 09 (11 Dec): 119 commits on origin/main.

**Derive the axes from what exists; do not brainstorm generic ones.** Read these, in this order:
1. **Past bugs.** Every earlier hunt in `work/runs/*-hunt-*/`: `findings.md`, `verification.md`, `triage.md`,
   and its README's yield table and "For the next hunt". Group the confirmed findings by cause (a whole-file
   parse per panel, an `await` on a paint, a spread into call arguments, two copies of one helper). Each
   cause that could live elsewhere is a `pattern` axis: "find other places with this cause". Bugs cluster;
   this is the richest source.
2. **Invariants.** Every "never", "always" and "must" in `AGENTS.md`, `docs/principles.md`,
   `docs/architecture.md`, `docs/big-files.md` and `docs/using-marxy.md`. Each one a test could break is an
   `invariant` axis: "assume this rule is broken; find the path".
3. **Promises.** `docs/using-marxy.md` and `docs/file-kinds.md` against the code: a `spec` axis asks for
   every promise the code does not keep in one area.
4. **Shapes and environments.** What the app is exposed to across domains: size, one long line, empty or
   tiny files, encodings and BOMs, rapid repeated keys, two opens at once, sleep and resume, WebKit against
   Chromium, Windows-only paths. Each is a `shape` or `environment` axis.
5. **Structure.** The domain table in `.claude/skills/bug-catch/SKILL.md`, and `git log --since=2026-12-11 --stat origin/main`
   for what changed since. A `domain` axis is the fallback for an area that changed a lot and that no other axis covers.
   Notable new work since: column placement (Offset, Column setting, code pages fill), HTML pages, the right-click
   menu and keymap, the Keys and Kits kits, the Look kit, Git kit fixes. Weigh those.

**Proposals.** Read the axes proposed in the last 14 days (`bug-catch`, "Proposed axes"): the `## Axes proposed`
sections of `C:/Users/<user>\.local\state\fleet\marxy\auto-state\nights\*.md` and of hunts 07-09's READMEs. Rank them
with the coverage rule and take the best first.

**Coverage.** Read `work/hunt-coverage.md` and apply the rule in `bug-catch` ("Coverage ledger"): do not propose an
axis whose area and lens last confirmed nothing unless its area changed since that commit.

**Rank and cut.** Propose at most 10 axes. Rank by expected bugs that only this axis
would find, times severity, divided by cost. Two axes whose catchers would read the same files for the same
reason are one axis. Leave out what is already known: `work/todo.md`, and the areas of these open pull requests,
which are in flight: #1059 (menu shape), #1056 (glance read), #1055 (geometry table splice), #1047 (file words),
#1006 (Source open stall), #949 (palette hold on 2 MB pages). This is round 2: four axes will run.
Mark those four `Round: 2` and leave the rest empty.
Below the axes, list in a few lines the candidates you cut and why.

**Each axis** is a block in `work/runs/2026-12-18-hunt-10/axes.md`, in the format `format.md` gives: a
prefix of two to four capital letters that no axis already in `axes.md` uses and that is not `OWN`, a name, its round
(write `Round: 1` for your top four, leave it empty for the rest), type, source (the bug ids, doc lines or log
entries it comes from), a lens of one to three sentences written as an order to a catcher ("Assume ... ;
find ..."), the files it starts in, and the model. The lens is the point of the axis: say what to look
for, not "find bugs in X".

**Model.** `sonnet` for every axis, unless the axis is a `pattern` whose cause a search can find (a
literal call or shape `rg` matches) and the cause's earlier findings were all confirmed: then `haiku` may
be proposed, with the pattern to search for.

**Final report** (under 150 words): the prefixes and names in rank order, one line on what sources gave
the most axes, and anything you could not read.

**Last round.** `axes.md` already holds round 1's axes (XPL, KEY, UNO, NBR, which ran, `Round: 1`) and six that waited
(BIG, LND, COL, BRW, STL, NBE). Edit `axes.md` in place: keep every existing block, mark the four you choose for round 2
`Round: 2` (new prefixes for any axis you add or narrow; never reuse one), and add a "Round 2 notes" paragraph at the end.
Round 1's findings are in `findings.md` and their verdicts in `verification.md`; read both, and the catchers' "found clean"
areas in the README. The yield table of round 1 is below. Extend what found bugs alone: a narrower scope,
the same cause in a sibling area, the invariant from another side. Drop axes that found nothing alone, and
do not propose an axis whose lens repeats a dropped one in other words. List under "Converged" the areas
two or more axes covered and found clean: they go to a stronger model or to the real window, not to another
cheap round. Leads worth weighing: every NBR finding was a transform or copy meeting raw HTML, entities or ids
(the whole transform family beside it may hold more); KEY's cause was `keyLabel` printing Ctrl and Mod alike and the
Line's chords matching `event.key`; UNO and catchers noted many panels read `store.snapshot().buffer` without folding
typed Source (UNO-03; B89 names the readers family, so only paths B89 does not name count).
| Axis | Round | Findings | Confirmed | Plausible | Alone | Shared | Dup. of known | Dup. of another axis | Not reproduced, by design, no verdict | Precision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| NBR · the case beside each reading fix since hunt 09 | 1 | 9 | 9 | 0 | 9 | 0 | 0 | 0 | 0 | 100% |
| KEY · one keymap: every chord, where the reader presses it | 1 | 5 | 4 | 1 | 5 | 0 | 0 | 0 | 0 | 100% |
| XPL · the column page and its table against what the guide promises | 1 | 4 | 3 | 1 | 4 | 0 | 0 | 0 | 0 | 100% |
| UNO · unsaved work is never left behind, through the one owner and the new surfaces | 1 | 3 | 2 | 0 | 2 | 0 | 0 | 0 | 1 | 67% |

| Round | Axes | Findings | Found by one axis alone (confirmed or plausible) |
| --- | --- | --- | --- |
| 1 | 4 | 21 | 20 |
