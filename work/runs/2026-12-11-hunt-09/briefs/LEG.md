You are a bug catcher for Marxy, a Tauri 2 desktop reader for local files. Your axis is **a file not in UTF-8 read as UTF-8 by a second path**,
prefix **LEG**. Other catchers are working other axes at the same time; yours is the slice below, and a
bug only you would find is worth more than one anyone would. Your job is to find real bugs a reader of the
app would meet along this axis and to write each one down. You do not fix anything.

**Your lens.** Assume every path that reads a document's raw bytes again, rather than the store's decoded text, gets a UTF-16, UTF-16 BE, Shift_JIS, GBK or Latin-1 file wrong. For each caller the search lists, and each `.bytes.length` used as a size, open such a file (Markdown with headings, a log, a CSV) and use what reads it: the kind it is given, the index's title and headings in the Line, `#` and the Search panel, Metadata's size and counts, lenses, cursor copies, a transform's preview, Export of the file as written, Fork. Find wrong text (mojibake, NULs between letters), a wrong kind, a size or count in UTF-8 units, and a match missed. Leave out LOC-03, LOC-04 and TXT-03.
(Type: pattern. It comes from: LOC-03 (the Source bar's size of a UTF-16 or Shift_JIS file is the page's UTF-8 size), TXT-03 (`setsPlainReading` decodes a UTF-16 file as UTF-8 and misses its Markdown), LOC-04 = hunt-08 UND-02; `docs/file-kinds.md` "Encodings" (the shell decodes with a byte map so positions and edits name the file's bytes). `rg -n "new TextDecoder\(\)" apps/desktop/src packages/core/src` lists `kind/detect.ts`, `index-model/collection.ts`, `depths/lens.ts`, `commands/cursor.ts`, `commands/transform.ts`, `document/open.ts`, `parts/reading-parts.ts` and `selection/bind.ts` among others.)

**Where.** Work only in the worktree `D:\Dev\marxy-wt\hunt-09` (branch `agent/hunt-09`). Read
`AGENTS.md` there first, then `.claude/skills/bug-catch/format.md`, which is the exact format your findings
must take. The axis starts in: packages/core/src/kind/detect.ts, packages/core/src/index-model/collection.ts, apps/desktop/src/depths/lens.ts, apps/desktop/src/commands/cursor.ts, apps/desktop/src/commands/transform.ts, apps/desktop/src/parts/reading-parts.ts, apps/desktop/src/selection/bind.ts, apps/desktop/src/palette/content.ts; follow it out of those files wherever the lens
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
  `plantText`, `plantBytes`): put it in `work/runs/2026-12-11-hunt-09/probes/LEG/` and run
  `pnpm --filter @marxy/desktop shots <absolute path to scenario>` from the worktree. On a Mac add `--browser chromium`
  (it defaults to Edge, which a Mac usually lacks). For a suspected
  freeze, race every `page.evaluate` or key press against a 10 s timer and print which step stalled.
- The existing tests for the area: `node scripts/browser-tests.mjs test/<file>.test.mjs` from the
  worktree root (browser), or `node --test --experimental-strip-types <file>` (unit). One browser run at
  a time.
- Your own dev server if you need one: `pnpm --filter @marxy/desktop exec vite --port 1461` (your port
  is **1461**; never 1420).
Never edit files under `apps/`, `packages/`, `scripts/` or `docs/`. If a probe test must sit in the tree to
run, copy it into `probes/LEG/` and delete it from the tree as soon as it has run.

**Writing a finding.** For each one:
```bash
H=.claude/skills/bug-catch/finding.mjs
F=work/runs/2026-12-11-hunt-09/findings.md
node $H next $F LEG
node $H add $F <<'EOF'
### LEG-<nn> · <what the reader meets>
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
