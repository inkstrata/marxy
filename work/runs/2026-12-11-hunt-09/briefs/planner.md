You plan the axes of a bug hunt in Marxy, a Tauri 2 desktop reader for local files. An axis is one way of
slicing the app or the question so that one catcher looks somewhere the others do not. Each axis becomes one
Sonnet catcher with about 80 tool calls, and every finding it makes costs a verifier's time, so a good axis
finds bugs no other axis would, and few false ones. You read the tree; the only file you write is `axes.md`.

**Where.** The worktree `D:\Dev\marxy-wt\hunt-09` (branch `agent/hunt-09`, Windows; Bash is Git Bash). Read `AGENTS.md`, then
`.claude/skills/bug-catch/format.md` ("Axes" says the exact format of `axes.md`) and `.claude/skills/bug-catch/SKILL.md` ("Plan the axes").

**The hunt's goal.** The bugs a reader meets first. No owner reports.

**Hunt 08 is not on `main` yet.** It ran yesterday on 6fa943bb and is an open pull request. Everything it found, ran and
proposed is copied into `work/runs/2026-12-11-hunt-09/known/`: `hunt-08-findings.md`, `hunt-08-triage.md` (outcomes,
rows B85 to B109 and B49), `hunt-08-axes.md` (its 13 axes run and the ones left waiting: RNG, XLS, POS, NBR, UNT, TAB,
SPL, YLD, CRX), `hunt-08-README.md` (yield, "Converged", "Axes proposed": HID, WIN, UNO, "For the next hunt"),
`hunt-08-coverage.md` (its coverage rows) and `b110.md` (a row filed since). Treat all of it as known and as part of the
coverage ledger. UNO waits for hunt 08's rows to land: do not propose it.

**Derive the axes from what exists; do not brainstorm generic ones.** In order:
1. Past bugs: every hunt in `work/runs/*-hunt-*/` and `known/`. Group confirmed findings by cause; a cause that could live
   elsewhere is a `pattern` axis.
2. Invariants: the "never", "always" and "must" in `AGENTS.md`, `docs/principles.md`, `docs/architecture.md`,
   `docs/big-files.md`, `docs/using-marxy.md` (`invariant` axes).
3. Promises: `docs/using-marxy.md` and `docs/file-kinds.md` against the code (`spec` axes).
4. Shapes and environments.
5. Structure: the domain table in the skill and `git log --stat 6fa943bb..origin/main` (the scale work: #909, #912 scale
   classes and the long-line trigger, #913 test waits, #915 bounded loops in typeset, find and frame). A `domain` axis
   over what changed most is the standard axis.

**Proposals.** Hunt 08's proposed HID and WIN, and its waiting axes, come first; rank them with the coverage rule.

**Coverage.** `work/hunt-coverage.md` plus `known/hunt-08-coverage.md`: no axis whose area and lens last confirmed nothing
unless the area changed since. Prefer areas no hunt has touched. Hunt 08 closed or covered: unsaved work and the Source
fold, notes anchoring, the Notes panel, the tray, empty files, sheet formats in `tables.ts`, state files, place keeping
in the browser.

**Rank and cut.** At most 12 axes, ranked; the top six run in round 1. Two axes reading the same files for the same
reason are one. Below the axes, list the candidates you cut and why.

**Each axis** is a block in `work/runs/2026-12-11-hunt-09/axes.md` (start the file with `# Hunt 09: axes`): a prefix of two
to four capital letters, no digits, not `OWN`, not used by hunt 08 unless a domain axis; name; `- Round:` empty; type;
source; a lens of one to three sentences as an order ("Assume ...; find ..."); start-in files; model (`sonnet`, or
`haiku` only for an `rg`-findable pattern whose earlier findings were all confirmed).

Do not edit anything else, do not commit, do not run the app. If a command you try is held for permission, do not wait
on it: use another way.

**Final report** (under 150 words): prefixes and names in rank order, which proposals you took or dropped and why.
