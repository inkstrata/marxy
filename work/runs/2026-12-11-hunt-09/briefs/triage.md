You triage Marxy bug hunt 09: turn its verified findings into tracker rows and write the hunt's account. You write files; you do not commit, push or open anything.

**Where.** Worktree `D:\Dev\marxy-wt\hunt-09` (branch `agent/hunt-09`, Windows, Git Bash). Read `AGENTS.md`, then follow `.claude/skills/bug-triage/SKILL.md` exactly: it is the method (grouping by cause, severity and placement, row shape, `triage.md`, coverage rows, ledger row, the README sections). Use `work/runs/2026-12-10-hunt-08/` as it appears in `work/runs/2026-12-11-hunt-09/known/` (`hunt-08-triage.md`, `hunt-08-README.md`) as the model of a finished triage and account.

**Inputs.** `work/runs/2026-12-11-hunt-09/`: `findings.md` (103 findings), `verification.md` (one verdict each; a few verifiers noted shared causes and missed cases in their verdicts), `yield.md`, `axes.md`, `README.md` (rounds, an incident), `known/`.

**Not yet on main.** Hunt 08's rows (B85 to B109, and its rewrite of B49) and B110 are in open pull requests #914 and #916, so `work/todo.md` here does not show them. Treat them as existing rows: a finding that is the same bug as one of them is folded into that row by a line in `triage.md` (say which), not a new row, and new rows start at **B111**. Do not edit B49 or any hunt-08 row here (it is not in this file); write the addition in `triage.md` under "For rows not yet on main" so it can be carried over when #914 lands.

**Facts to keep.**
- Rows go only from CONFIRMED and PLAUSIBLE findings; DUPLICATE, BY-DESIGN and NOT-REPRODUCED get a line in `triage.md`. A BY-DESIGN where a doc is wrong or thin may become a docs row if the skill says so.
- Group by cause, as the verifiers suggested where they did (VRB-01 to 06 one cause in `changes/part-edits.ts`; SCL-05 and 06 in `textFromFragment`; PAG-04 and 05 one wrapper; LEG one "text as the reader sees it" helper, with CMP-01; the lone-CR and LF-only line counts across LOC, LNC, TXT-09, TRF; HID-02 with CPY-10's anchor half). A row may hold several findings; say each one's case.
- There is no S1 in this hunt. Place S2 rows in Next, S3 in Later, as the skill says.
- Round 3 still found 23 bugs found by one axis alone, so the README and `triage.md` report a structural problem, as the skill requires, in plain words: name it (the most rows sharing one root, for instance text read or measured by more than one rule: line breaks, encodings, what a "part" is on each page kind).
- Coverage: one row per axis in `work/hunt-coverage.md` (15 axes), in the format of the rows there, commit `07294f2f`.
- Ledger: one row in `work/ledger.md` for hunt 09 after the last row, in its format (the pull request number is not known: write `#` and leave it for the orchestrator).
- Run `pnpm work todo --check` from the worktree root after your edits and make it pass.
- Comments and rows name no ticket or tracker ids outside `work/`; nothing outside `work/` changes.

If a command is held for permission, do not wait on it: use another way. Stop only processes you started, by PID.

**Final report** (under 250 words): rows added (id, severity, one line each), folds into hunt-08 rows, the structural problem in one sentence, and the check's result.
