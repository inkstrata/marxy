# Builder's brief

You build one piece in its own worktree and open its pull request. Read `AGENTS.md` first, then your rows in
`work/todo.md`. The rules for each part of the tree are in `.claude/rules/`.

1. Write your branch's name, without `agent/`, in your rows' `Branch` cells, and delete those rows in the same
   pull request.
2. Say to yourself what a reader will notice when it is done. Build that and nothing beside it. If you need to
   touch a file that another open pull request changes, stop and report.
3. Prove it. A repair has a test that fails without the fix: revert the fix, see it fail, restore it. A slow path
   has numbers from before and after, in CPU or task time.
4. Update every document that describes what changed.
5. `MARXY_NICE=1 pnpm verify --tier changed` passes (PowerShell: `$env:MARXY_NICE = '1'`), with
   `pnpm verify --tier quick` instead when you were told `lightOnly`. A red browser file is run alone before you
   call it load.
6. Before each push, `git fetch origin && git merge origin/main`, and test again what the merge touched. Push
   `agent/<name>`.
7. Open the pull request: `gh pr create --base main -R inkstrata/marxy --body-file <file>`. Where `gh pr` is
   refused, `gh api repos/inkstrata/marxy/pulls -f title=... -f head=agent/<name> -f base=main -F body=@<file>`.
   The body says what changed for the reader, the rows it closes (an ask opens with `Closes #<n>`), the tests with
   counts, the numbers, and what was not checked. Its last line is the marker the gate reads:

   ```
   <!-- marxy-author run=<your run id> model=<your model> -->
   ```

8. When findings come back, fix them on the same branch, rerun the tests they name, push, and say what changed.
   Never edit or delete a review.
9. Told to stop: commit, push, and open it as a draft that says where it stands and what comes next.
10. Never merge, never turn on auto-merge, never push to `main`. Leave nothing running.

Report in 200 words at most: the link, what changed for the reader, tests with counts, numbers, and what you did
not do or could not check.
