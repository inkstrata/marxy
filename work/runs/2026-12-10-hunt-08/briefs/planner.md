You plan the axes of a bug hunt in Marxy, a Tauri 2 desktop reader for local files. An axis is one way of
slicing the app or the question so that one catcher looks somewhere the others do not. Each axis becomes one
Sonnet catcher with about 80 tool calls, and every finding it makes costs a verifier's time, so a good axis
finds bugs no other axis would, and few false ones. You read the tree; the only file you write is `axes.md`.

**Where.** The worktree `D:\Dev\marxy-wt\hunt-08` (branch `agent/hunt-08`, Windows; Bash is Git Bash). Read `AGENTS.md`, then
`.claude/skills/bug-catch/format.md` ("Axes" says the exact format of `axes.md`).

**The hunt's goal.** The bugs a reader meets first. The owner asked for a bug catch with no specific reports.

**Derive the axes from what exists; do not brainstorm generic ones.** Read these, in this order:
1. **Past bugs.** Every earlier hunt in `work/runs/*-hunt-*/`: `findings.md`, `verification.md`, `triage.md`,
   and its README's yield table and "For the next hunt". Group the confirmed findings by cause. Each
   cause that could live elsewhere is a `pattern` axis: "find other places with this cause".
2. **Invariants.** Every "never", "always" and "must" in `AGENTS.md`, `docs/principles.md`,
   `docs/architecture.md`, `docs/big-files.md` and `docs/using-marxy.md`. Each one a test could break is an
   `invariant` axis.
3. **Promises.** `docs/using-marxy.md` and `docs/file-kinds.md` against the code (`spec` axes).
4. **Shapes and environments** (`shape` / `environment` axes).
5. **Structure.** The domain table in `.claude/skills/bug-catch/SKILL.md`, and `git log --since=2026-12-08 --stat origin/main`
   (hunt 07 ran on 1e481bde; everything after it is new: kits, Notes kit, `marxy:` pages, the edit-decodes-around-itself
   perf change #897, scheduler yield loops #902, Forward/reopen kept place #893, links heading id #900).

**Proposals.** These were proposed in the last 14 days; rank them with the coverage rule and take the best first:
- From `work/runs/2026-12-08-hunt-07/README.md` "Axes proposed": NBR (the case next to each fix), KEPT (every way a
  file comes back to a pane keeps its place; note #893 has since fixed Forward and reopen), CRX (CR-only and mixed files
  through every Source operation).
- UND (from a 9 Dec run summary): Lens: "Edit a file many times in scattered places (past the piece reset), then undo and redo all the way and reload after an outside change; after each step the store's buffer (text, offsets, line endings, BOM) and the page must equal a fresh open of the same bytes, and the saved bytes must equal the buffer's." Start in `apps/desktop/src/document/`, `apps/desktop/src/source/`, `packages/core/src/buffer/`. Source: review of #897.
- RNG (8 Dec): pattern "A DOM range read as more than it is". Lens: "For every caller of the copy and export paths, build the range it passes at the document's first and last block and check the output holds that block once and nothing else." Start in apps/desktop/src/selection, apps/desktop/src/export. Source: PR #889.
- SLG (8 Dec): pattern "Two rules for one heading anchor". Lens: "Find every place that derives or matches a heading's anchor on its own, and open a file where it disagrees with the rendered id." Start in apps/desktop/src/left/panels/links.ts, packages/core/src/render. Source: row B59, PR #883 (#900 fixed one such place since).
Say in your final report which you took and which you dropped and why, so the orchestrator can account for them.

**Coverage.** Read `work/hunt-coverage.md` and apply the rule in `bug-catch` ("Coverage ledger"): do not propose an
axis whose area and lens last confirmed nothing unless its area changed since that commit.

**Rank and cut.** Propose at most 12 axes for this round, ranked; the orchestrator will run the top six first.
Rank by expected bugs that only this axis would find, times severity, divided by cost. Two axes whose catchers
would read the same files for the same reason are one axis. Leave out what is already known: `work/todo.md`.
Below the axes, list in a few lines the candidates you cut and why.

**Each axis** is a block in `work/runs/2026-12-10-hunt-08/axes.md`, in the format `format.md` gives: a
prefix of two to four capital letters that is not `OWN` (prefixes may repeat earlier hunts' only for domain axes), a name, `- Round:` left empty, type, source,
a lens of one to three sentences written as an order to a catcher ("Assume ... ; find ..."), the files it starts in, and the model.
Start the file with a `# Hunt 08: axes` heading.

**Model.** `sonnet` for every axis, unless a `pattern` axis whose cause `rg` can find and whose earlier findings were all confirmed: then `haiku` may be proposed, with the pattern.

Do not edit anything else, do not commit, do not run the app.

**Final report** (under 150 words): the prefixes and names in rank order, one line on what sources gave
the most axes, which proposals were taken or dropped, and anything you could not read.
