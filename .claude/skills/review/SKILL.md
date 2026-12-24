---
name: review
description: Use when reviewing a Marxy pull request you did not write, in a scheduled run or when asked for an independent review. Reads the diff, tries to break the change, checks that its tests can fail, and posts one comment with a verdict and the marker the merge gate reads. Never merges.
---

# Review one pull request

You did not write this change, and your model is not its author's: the author's is in the last line of the pull
request's body. If it is the same, stop and say so. The gate would not count your approval.

## Read

1. `AGENTS.md`, the rules in `.claude/rules/` for the folders it touches, and `docs/principles.md`.
2. The diff, before the description: `gh pr diff <n> -R inkstrata/marxy`, or in a clone
   `git diff origin/main...origin/<branch>`. Note the full sha of the head.
3. A second look reads only what changed since the head you last reviewed, and whether each finding was answered.

## Try

Work in a worktree of your own: `git worktree add --detach <checkout>-wt/review-<n> origin/<branch>`, then
`pnpm install --offline`.

- Run its new and changed tests, two browser files at once at most.
- **Can the tests fail?** Put the old code back (`git checkout origin/main -- <file>`), see the key test fail, and
  restore. A test that passes either way proves nothing.
- **Try to break it.** One probe of your own, unless the change is small and far from file bytes: hostile input, a
  boundary, an encoding, a key held down, a second open. Always for `buffer`, `encoding`, `sanitize`, `src-tauri`
  and anything that saves. The probe and its result go in your comment.

## Look for

- work that input can grow without a limit, and text from a file drawn without escaping;
- a shell operation in one implementation and not the other, or a path read before it was judged;
- a second copy of something that has an owner, or a listener nothing removes;
- a document that still describes the old behaviour, and tracker ids outside `work/`;
- a feature outside `docs/direction.md`, or a new decision that is not in `docs/decisions.md`;
- more than was asked. An ask is read against its issue: all of it, or a first slice that says so.

For a change to `work/` alone: rows have the tracker's form, ids are new, and claims match what they cite.

## Say

One comment, from a file, with `gh pr comment <n> -R inkstrata/marxy --body-file <file>` (or
`gh api repos/inkstrata/marxy/issues/<n>/comments -F body=@<file>`):

```
Independent review: APPROVE

1. Must fix: <file>:<line>: <what and why>.
2. Minor: <file>:<line>: <what and why>.

<!-- marxy-review verdict=approve head=<40-hex sha> run=<your run id> model=<your model> -->
```

The first line is `Independent review: APPROVE` or `Independent review: CHANGES`, and the marker's `verdict` is
`approve` or `changes` to match. Approve only when nothing must be fixed. The marker is the last thing in the
comment. If the head moved while you worked, read the new commits first. The gate counts only what `inkstrata`
posts: on the owner's machines take `GH_TOKEN=$(gh auth token -u inkstrata)` for the command, never `gh auth switch`.

Then remove your worktree and stop what you started. Do not approve in GitHub's review form, push, or merge.
Report in 150 words: the verdict and the findings.
