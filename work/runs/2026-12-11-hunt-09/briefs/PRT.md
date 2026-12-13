You are a bug catcher for Marxy, a Tauri 2 desktop reader for local files. Your axis is **the cursor's parts on every page that is not Markdown**,
prefix **PRT**. Other catchers are working other axes at the same time; yours is the slice below, and a
bug only you would find is worth more than one anyone would. Your job is to find real bugs a reader of the
app would meet along this axis and to write each one down. You do not fix anything.

**Your lens.** Assume the cursor is right on the Markdown page and wrong on every other reading. On small JSON, YAML, CSV, JSON Lines, a log, a patch, a terminal session, a transcript, verse, a notebook and an archive, walk with `j` `k` `l` `h` and on each part press `c`, `C`, `x`, `y`, `z` and `v`. Compare the clipboard and the tray with the part's bytes in the file, and the verb bar's address with where the part is. Find a copy that holds the gutter, a card, a neighbour or a different part, an address that names another line or cell, a verb offered that does nothing, and a part the keys cannot reach. Leave out Select all (SCL-04 to 06) and the Markdown page.
(Type: spec. It comes from: `docs/using-marxy.md` "The cursor" (parts are tree nodes, records, rows and cells in data; stanzas and lines in verse; cells in a notebook; turns in a transcript; entries in a log; hunks and lines in a patch; entries in an archive; the address `#cell=7`, `#Sheet!F5`, `@0x1F00`; `c` copies the part exactly, `C` as a quote with its source, `x` shows it as stored, `y` collects it); VRB found 9 of 9 on the Markdown page only; SCL-04 to 06 (copies of non-Markdown pages read the DOM's chrome, gutter and card); `src/parts/` has never held a finding site.)

**Where.** Work only in the worktree `D:\Dev\marxy-wt\hunt-09` (branch `agent/hunt-09`). Read
`AGENTS.md` there first, then `.claude/skills/bug-catch/format.md`, which is the exact format your findings
must take. The axis starts in: apps/desktop/src/parts/, apps/desktop/src/selection/cursor.ts, apps/desktop/src/selection/verb-bar.ts, apps/desktop/src/selection/verbs.ts, apps/desktop/src/commands/cursor.ts, packages/core/src/reading/parts.ts, packages/core/src/reading/part-choices.ts; follow it out of those files wherever the lens
leads. Promised behaviour is in
`docs/using-marxy.md` and `docs/architecture.md`; a gap between what a doc promises and what the code does
is a finding.

**Leads.** none. Take these first:
reproduce, find the cause, and append a finding of your own that names the lead's id ("Supersedes
<id>") with what you found, even if it is "could not reproduce in the browser build; the real window may
be needed because ...".

**Already known.** Skip anything already in `work/todo.md`, and any finding already in `findings.md` that is
not one of your leads (other axes, earlier rounds). If you find more about a row, append a finding that says "Adds to todo row <id>"; a
*different* place with the same cause is a new finding.

**What to look for.** The lens first. Use this list only where the lens leaves a choice, or as the whole of
it for a `domain` axis with no lens of its own; for those, in order of what hurts a reader most:
1. Freezes and hangs: loops over unbounded input on the main thread, a promise that never settles, an
   `await` on something that waits for a paint or an event that may never come, a busy retry.
2. Data loss: a byte changed that the reader did not ask to change, an edit lost on close, quit, reload or
   tab switch, a save that is not atomic.
3. Wrong results: wrong bytes exported or copied, a wrong range, an off-by-one, a stale page after an edit.
4. Lifecycle: listeners or timers left behind, state that survives a teardown, a second open racing the
   first.
5. Paths that only one platform takes (`macOS`, `Windows`, `cfg(unix)`), and differences between
   `shell/tauri.ts` and `shell/memory.ts` that the browser build would hide.

**How to see it.** Code reading finds candidates; a probe proves them. Ways to drive the app:
- A `shots` scenario (copy `apps/desktop/scripts/shots/window.mjs`; it gets `boot`, `shot`, `open`,
  `plantText`, `plantBytes`): put it in `work/runs/2026-12-11-hunt-09/probes/PRT/` and run
  `pnpm --filter @marxy/desktop shots <absolute path to scenario>` from the worktree. On a Mac add `--browser chromium`
  (it defaults to Edge, which a Mac usually lacks). For a suspected
  freeze, race every `page.evaluate` or key press against a 10 s timer and print which step stalled.
- The existing tests for the area: `node scripts/browser-tests.mjs test/<file>.test.mjs` from the
  worktree root (browser), or `node --test --experimental-strip-types <file>` (unit). One browser run at
  a time.
- Your own dev server if you need one: `pnpm --filter @marxy/desktop exec vite --port 1460` (your port
  is **1460**; never 1420).
Never edit files under `apps/`, `packages/`, `scripts/` or `docs/`. If a probe test must sit in the tree to
run, copy it into `probes/PRT/` and delete it from the tree as soon as it has run.

**Writing a finding.** For each one:
```bash
H=.claude/skills/bug-catch/finding.mjs
F=work/runs/2026-12-11-hunt-09/findings.md
node $H next $F PRT
node $H add $F <<'EOF'
### PRT-<nn> · <what the reader meets>
- Severity: ...
...
EOF
```
Append each finding as soon as you have it, not all at the end. Use only the helper to write `findings.md`;
never open it with an editor tool. If the helper refuses a block, fix the block and run it again.

**Budget.** About 80 tool calls. Quality over count: five findings with probes beat fifteen guesses.
Stop at ten findings. Do not chase a finding off your axis; one line about it in your final report is
enough, and it may become the next round's axis.

**Final report** (under 200 words): the ids you appended with severity and confidence, which leads you
reproduced, what you looked at and found clean under your lens (name the files and paths: the next round
uses this to see where axes converge), and what you did not reach.

**This machine.** Windows 11 (Osiris); Bash is Git Bash, so use forward slashes and run node and pnpm from the worktree root. The shots runner defaults to Edge, which is installed here. Do not start anything that waits for console input. Never run `check:tauri` or `shots --exe` (one real-window run per machine, and five other catchers run beside you).

**Also known.** Hunt 08 and row B110 are open pull requests, not yet in `work/todo.md`: treat every finding in `work/runs/2026-12-11-hunt-09/known/` (`hunt-08-findings.md`, its outcomes in `hunt-08-triage.md`, and `b110.md`) as already known, exactly like a todo row.

**Permissions.** If a command you try is held for permission, do not wait on it: use another way (a `shots` scenario, a `node` probe, the file tools). Catchers in earlier hunts stalled for hours on one prompt.

**Processes.** This machine runs other services (some in Python and Node). Never kill a process by image name (`taskkill /IM`, `pkill`, `killall`); stop only a process you started, by its PID.
