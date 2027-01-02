# Working on Marxy

How a change gets from an idea to `main`, and the tool for each step. What Marxy is for is in
[direction.md](direction.md), setup and running in [development.md](development.md), and the checks in
[testing.md](testing.md).

## The workspace

The repository is `inkstrata/marxy` on GitHub. `main` moves only through pull requests. The tracker and the records of
work are committed with the code, so every machine and session reads the same ones.

| Path | What it is |
| --- | --- |
| `<checkout>/` | the main checkout: clean, on `main`, never worked in |
| `<checkout>-wt/<name>/` | one worktree for each branch, `agent/<name>` (`MARXY_WORKTREES` names another folder) |
| `<checkout>/builds/` | installers kept by `pnpm work installer`, ignored by git |
| `work/todo.md` | the tracker |
| `work/STATE.md`, `work/weeks/`, `work/ledger.md` | where `main` stands, each week's plan and outcome, one row per landing |
| `work/runs/`, `work/reports/`, `work/questions/` | records: hunts and runs, evaluations and designs, questions for the owner |

`pnpm work init` makes what is missing. The layout and rules of `work/` are in [work/README.md](../work/README.md).

## The tracker

`work/todo.md` is Markdown tables, one row for each piece of open work:

```markdown
| # | What | Why | Size | Branch |
| --- | --- | --- | --- | --- |
| A1 | A `.txt` log is set as paragraphs | `$...$` in a log line is taken as maths | S | `as-written` |
| A2 | `.zst` and `.tar.zst` open as archives | | M | |
```

- An id is one to three capitals and a number. It stays in `work/` and pull requests.
- `What` says what a reader of the app would meet. `Why` holds the severity, the place in the code and the proof.
- `Branch` names the branch that took the row, in backticks, without `agent/`. Empty is free.
- A row leaves in the pull request that finishes it. There are no rows for finished work.
- A row that nobody would spend an hour on this month does not go in. One that has sat for four weeks is built or
  deleted. A long list hides the few things that matter.

`pnpm work todo` prints the rows with the state of their branches; `--check` fails on an id used twice and on a row whose
branch has landed.

## The cycle

| Step | What happens | Tool |
| --- | --- | --- |
| Find | new ideas, each a working demo on a private page that the owner approves or denies; an approved one becomes an [ask](../scripts/auto/README.md#what-a-run-does-next) | the `ideas` skill, daily |
| Pick | rows from the tracker, grouped into pieces small enough to read as one change | `pnpm work`, `pnpm work todo` |
| Start | a branch and a worktree from a fresh `main` | `git fetch`, `pnpm work start <name> --from origin/main` |
| Build | the change, its test and its documents, on the branch | [development.md](development.md) |
| Verify | the checks that cover what changed, then a look at it | `pnpm verify --tier changed`, `shots` |
| Open | a pull request against `main` | `git push -u origin agent/<name>`, `gh pr create` |
| Review | someone who did not write it reads the diff, and `ci` runs on Windows and Linux (macOS by hand for now) | the `review` skill |
| Land | the gate merges it, or the owner does | [the merge gate](../scripts/auto/README.md#the-merge-gate) |
| Clear | worktrees and branches that have landed go | `pnpm work clean --apply` |

A piece is finished when a test that opens the file or presses the key shows what the reader now sees, and fails without
the change; when every document that described the old behaviour describes the new; and when `pnpm verify --tier changed`
passes.

### Verify, and look

For anything visible, take a picture and look at it. The markup can be right and the page wrong.

```bash
pnpm --filter @marxy/desktop shots scripts/shots/window.mjs            # this tree's source, in headless Edge
pnpm --filter @marxy/desktop shots scripts/shots/window.mjs --exe      # the built app's own window (Windows)
```

A scenario is a module whose default export is handed these; copy `apps/desktop/scripts/shots/window.mjs`.

| Tool | Does |
| --- | --- |
| `boot(file, { w, h, scheme, scale })` | a fresh window on a file under `fixtures/demo` |
| `shot(page, name, { clip, wait })` | writes `<name>.png`, and prints any page errors |
| `plantText(page, path, text)`, `plantBytes(page, path, bytes)` | puts a file no fixture has into the in-memory shell |
| `open(page, path)` | opens a path in the active pane |
| `real` | true under `--exe`, where files cannot be planted |

Pictures go to `work/shots/`, which git ignores, unless `--out` names a folder. `--browser chrome` or `chromium` where
there is no Edge.

### Review

The reviewer reads the diff, not the builder's account of it. Between agents, the reviewer runs on a different model from
the builder, tries to break the change, and checks that its tests can fail. A review is one comment: a verdict, numbered
findings, and the marker the gate reads. A person's review goes on the pull request like anyone's.

### Side by side

- One writer to a worktree. Pieces that edit the same files run one after the other.
- `git stash` is shared by every worktree, so commit instead. Push what another machine may need.
- Pieces that only make sense together are merged on one branch first (`pnpm work start wave-06 --from origin/main`,
  then each `agent/<name>`), checked whole with `pnpm verify --tier full`, and land as one pull request. What breaks
  there is what two pieces both count or list: goldens, `scripts/verify-map.json`, `scripts/registry.json`.
- `check:tauri`, `shots --exe`, tier `full` and, on Linux, tier `changed` for a change that check covers drive a real
  window, and one machine can run one at a time. They wait for a lock ([testing.md](testing.md#one-checktauri-at-a-time)).

### Land

In scheduled runs a script merges, on the record of an independent review and a green `ci`. In a session the owner drives,
the owner merges, or tells the agent to; the agent then posts
[the owner's override](../scripts/auto/README.md#the-owners-override) and says what the gate answered. What touches the
trust boundary, the automation or the direction page always waits for the owner.

### Clear

`pnpm work clean` lists the worktrees and `agent/` branches that have landed, and `--apply` removes them. It keeps one with
uncommitted or untracked files, and one nothing has been committed on yet; `--keep a,b` holds more.

`--stale` adds worktrees with no commit for 30 days, folders git does not know that nobody has touched for 14, and
branches whose tip is safe on `origin/main` or under an `archive/*` tag. A tip that is safe nowhere is tagged
`archive/branch/<name>` and pushed first, and uncommitted work is saved under `~/.local/state/fleet/marxy/archive/`, read
back, and only then removed.

## Who decides

Inside [direction.md](direction.md) whoever is building decides, and writes it in [decisions.md](decisions.md) if it binds
anyone else. The owner is asked only what that page gives to them, never more than three things at once, each with a
default and what happens if nobody answers.

## Questions for the owner

Questions that need pictures or a comparison are put on a page:

```bash
pnpm work ask new 2026-04-12-waiting     # work/questions/2026-04-12-waiting/questions.json, a template
pnpm work ask serve 2026-04-12-waiting   # the page on http://127.0.0.1:4517/; ends when the owner presses Send
pnpm work ask read 2026-04-12-waiting    # the answers as Markdown
```

`questions.json` holds a `title`, an `intro` and `questions`. Each has an `id`, a `title`, `context`, `from`, a `default`
(what happens unanswered), `choices` (`id`, `label`, `detail`, `recommended`, `image`, and `specify`, a prompt for a text
field), `multi`, and `note`. Text draws `code` and **bold** and nothing else. `visual` is one or a list of `image`, `images`
(to compare), `bars` (`unit`, and `rows` of `label`, `value`, `note`, `mark`), `table` (`head`, `rows`), `code` or `svg`.

Every change is saved as `answers.json` and `answers.md` beside the set. `build` writes one HTML file to open instead of a
server, and `read <set> --from <file>` takes its answers back.

## `pnpm work`

| Command | Does |
| --- | --- |
| `pnpm work` | where things stand: `main`, branches with commits it lacks, worktrees to clear, the tracker's counts, the newest build |
| `pnpm work init` | makes the folders and the tracker if they are missing |
| `pnpm work start <name> [--from <ref>] [--no-install]` | a branch and its worktree |
| `pnpm work list [--dirty]` | every worktree: branch, commit, state, and its uncommitted changes |
| `pnpm work clean [--apply] [--keep a,b] [--stale]` | clears what has landed, or gone stale |
| `pnpm work todo [--check] [--file <path>]` | the tracker against the branches |
| `pnpm work installer [<arguments>]` | builds, keeps and installs an installer of a ref ([development.md](development.md#an-installer-of-a-ref-kept-and-installed)) |
| `pnpm work ask [list\|new\|build\|serve\|read] <set>` | questions and answers, as above |

`--base <ref>` compares with a branch other than `main`; `--root <dir>` asks about another tree. With `installer` they go
before the word.
