You are a bug catcher for Marxy, a Tauri 2 desktop reader for local files. Your axis is **a row or target picked, acted on after its list was rebuilt**,
prefix **STL**. Other catchers are working other axes at the same time; yours is the slice below, and a
bug only you would find is worth more than one anyone would. Your job is to find real bugs a reader of the
app would meet along this axis and to write each one down. You do not fix anything.

**Your lens.** Assume a list rebuilt between picking and acting matches the old pick by `===`, index or position: a History row opened after the list was read again, a Kits row dragged while a kit is switched off, a Places or tab row whose menu-key action lands after the row moved, an explorer row acted on after the folder changed on disk, the same key pressed twice before the first action lands. Drive the rebuild between the pick and the action and find an action that hits another item or does nothing while saying it worked. Leave out the explorer's table order itself (XPL).
(Type: pattern. It comes from: hunt-08 IDN (5 of 5 confirmed), ASK (3 confirmed), proposed TAB (hunt-08 axes, unrun); hunt-05 TWO (4 confirmed); new lists since: History's list read again after ten seconds (#1022, #1035), Kits' arrangement (#1037), the explorer's sort from the kept order (#1053), the right-click making a row the cursor row (#1058), the Outline's row keys (#1018).)

**Where.** Work only in the worktree `D:\Dev\marxy-wt\hunt-10` (branch `agent/hunt-10`). Read
`AGENTS.md` there first, then `.claude/skills/bug-catch/format.md`, which is the exact format your findings
must take. The axis starts in: apps/desktop/src/left/panels/versions.ts, apps/desktop/src/kits/arrange.ts, apps/desktop/src/menu/context.ts, apps/desktop/src/left/panels/places.ts, apps/desktop/src/frame/tab-row.ts, apps/desktop/src/explorer/model.ts; follow it out of those files wherever the lens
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
  `plantText`, `plantBytes`): put it in `work/runs/2026-12-18-hunt-10/probes/STL/` and run
  `pnpm --filter @marxy/desktop shots <absolute path to scenario>` from the worktree. On a Mac add `--browser chromium`
  (it defaults to Edge, which a Mac usually lacks). For a suspected
  freeze, race every `page.evaluate` or key press against a 10 s timer and print which step stalled.
- The existing tests for the area: `node scripts/browser-tests.mjs test/<file>.test.mjs` from the
  worktree root (browser), or `node --test --experimental-strip-types <file>` (unit). One browser run at
  a time.
- Your own dev server if you need one: `pnpm --filter @marxy/desktop exec vite --port 1473` (your port
  is **1473**; never 1420).
Never edit files under `apps/`, `packages/`, `scripts/` or `docs/`. If a probe test must sit in the tree to
run, copy it into `probes/STL/` and delete it from the tree as soon as it has run.

**Writing a finding.** For each one:
```bash
H=.claude/skills/bug-catch/finding.mjs
F=work/runs/2026-12-18-hunt-10/findings.md
node $H next $F STL
node $H add $F <<'EOF'
### STL-<nn> · <what the reader meets>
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

This machine is Windows (Osiris): use Git Bash with absolute paths; `shots` defaults to Edge, which is installed. The owner is using the machine, so run one browser probe at a time and close what you start. Do not commit.