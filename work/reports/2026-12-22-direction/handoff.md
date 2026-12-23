# Handoff

The next steps after the analysis of 22 December, for a Claude Code session in the Marxy checkout. Read
[README.md](README.md) first: section 2 is the line for 0.2 and section 9 the plan for 0.3. Then read
`docs/direction.md` on this branch.

The prompt that starts the session carries the owner's word on what may be merged. This page does not: a step that ends in a
merge the owner has not named ends in telling them it is ready.

**On 23 December:** 1 is done. 2 is rebased, mended after its review and open as a pull request. For 3, `main` is merged into
#1070. 4 is #1102. For 5, the checklists are written and the dry run waits for 3. What each still needs is on its pull
request, and the merges are the owner's.

Work in this order, and finish one before you start the next.

1. **#1101,** the release notes and notices. If it is still open, its `ci` is green and the owner named it, merge it: post
   their override for its current head, run `node scripts/auto/auto.mjs merge --pr 1101`, and tell them what the gate
   answered. A cloud session runs the gate from a worktree of `agent/direction`, because `main`'s copy cannot read a comment
   with a cloud session's footer. If another session is still working on it, leave it and go on to 3. This is not a word to
   tag.

2. **`agent/direction`.** It sits on #1101 at `31c6c872`. Once that is in `main`:

   ```bash
   git rebase --onto origin/main 31c6c872 agent/direction
   pnpm verify --tier changed --base origin/main
   ```

   Open the pull request against `main` and have it reviewed by an agent on another model, with a close look at
   `scripts/auto/lib/merge-policy.mjs` and `github.mjs`. It touches the owner's paths, so the merge is theirs. After it, the
   desktop app's scheduled tasks need the new prompts in `scripts/auto/README.md`, "Set up and stop".

3. **#1070.** Merge `main` into it, get its new head reviewed, and say when it waits only for the owner. `browser-nightly` has
   never been green without it.

4. **The short line.** On a branch of its own from `main`: `badness()` in `packages/typeset/src/ragged.ts` stops growing at
   10,000, so a paragraph with a long code span can get a line with two words on it. Let it grow, change the test in
   `ragged.test.ts` that names the cap, and add one that fails today: a paragraph whose long unbreakable piece leaves a
   nearly empty line that first fit would not. `short-lines.mts` beside this page measures it: 384 paragraphs before, 0
   after. Then look at real pages with `shots`, prose and working text both.

5. **The release.** Once 1 and 3 are in, run `gh workflow run release.yml --ref main` as a dry run, and rerun a job that found
   no runner. The ten-minute checklists of row R38 are [macOS](hand-check-macos.md), [Windows](hand-check-windows.md) and
   [Linux](hand-check-linux.md): take the owner through the one for this machine, and record the result in the tracker. Then say
   0.2.0 is ready to tag, and stop.

Then put the three decisions of section 1 to the owner, one line each, and wait.

Do not tag, start a bug hunt, begin 0.3, merge anything the owner has not named, or touch a branch another session is using.
