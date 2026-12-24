# After 0.2: what 0.3 needs, measured

Written 2026-12-24 on the Windows machine, from `main` at `ee4c271c`, the day after v0.2.0. The owner asked what comes
next; this is the evidence behind the tracker rows added that day. Nothing in `apps/`, `packages/` or `docs/` is touched.

## Bottom line

**The three bets in `docs/direction.md` hold. The tracker did not hold them.** "Reports read as reports" had no row at
all, and 20 of the 48 rows under Next were kits, menus, keys and wording.

- **What changed** comes first. A page another program rewrites changes in front of the reader and says nothing.
- **References** come next, then the report's own page. Four written paths in five lead to exactly one file here, once one
  rule decides. And one rule by shape reads as reports nine in ten of the pages 0.3 means, and none of the literature.
- **Sessions** need five small rows, not a design.
- **Big pages** need their first screen sooner, and that is all 0.3 asks. Once a 1 MB page is whole its keys are quick, so
  windowed pages (L23) can wait for the release after.
- **Commits** in a report can seldom be followed here: of the 260 ids written in this repository's Markdown it holds 36.
  The test for 0.3 names them, so the owner is asked.

## 1. Reports, by shape

`node --experimental-strip-types work/reports/2026-12-24-after-0-2/shape.mts`, from the repository's root, prints this
section and the next. It reads the 607 Markdown files that are neither sources, fixtures nor the bundled pieces.

| | Files | Read as a report today | By the shape rule |
| --- | --- | --- | --- |
| Nothing more particular (article or report) | 530 | 2 | 474 (89%) |
| Bundled pieces of literature | 38 | 0 | 0 |

The rule asks for three or more of six signs in the first 16 KB: code spans, spans that look like a path, a table, list
items, headings, a fenced block. The bounds are in the script. It reads no word and no name. Its one known mistake is a
page that is only a list of links, which it takes for a report; F110 has to leave that an article.

## 2. What written names lead to

| | Paths (4,683) | `path:line` (1,339, in 93 files) |
| --- | --- | --- |
| from the repository's root | 43% | 22% |
| one path here ends so | 37% | 58% |
| beside the document | 5% | none |
| several paths end so | none | 11% |
| nothing here | 14% | 9% |

- **Three resolvers answer differently.** The Line tries the name as written, beside the document, then by its ending, and
  picks one when several fit (`apps/desktop/src/line/refs.ts:32`). The Links panel tries beside the document and the top of
  each place (`left/doc-model.ts:365`). An HTML page joins the link as it stands (`viewers/html-page.ts:87`).
- **A link to anything but Markdown or plain text is refused** on a plain click (`selection/link-target.ts:85`). That is 21
  of the 946 local links a reader could click here: 11 folders, 6 JSON, 3 CSV, 1 script. Another 60 lead to nothing.
- **Commit ids:** 260 are written, and this clone, with every branch fetched, holds 36. Work lands squashed and its branch
  is deleted, and the records from before 26 November name a checkout that is gone.

## 3. Sessions

Counted over the six sessions about Marxy on this machine, 752 lines. A small sample, and all from one maker's agent.

- 47% of the lines are of a type the reader does not know, and the page says so on its first line.
- All 53 thinking blocks are empty, and each draws a row.
- 2 of 79 tool calls have a name of over 34 characters; the row then pushes its own summary out.
- Each session names itself, 4 to 30 times over, and always in its last 64 KB. The tab, the Line, Places and the columns
  show the file's name.
- Each names its model, and no code reads it, nor the times or the tokens. Usage is repeated on every line of a message:
  summed by line it comes to 2.9 times the sum by message.
- A made session in the shape Codex writes (`payload` around each message) opens as data, with no turn found.

## 4. When another program rewrites the file

Tried in the browser build: the page is replaced in place, and neither the page nor the frame says a word. *Show what
changed on disk* appears in the Line, with no key. It holds one step: `adopt` replaces the earlier bytes on every reload
(`document/store.ts:870`), so of two rewrites in a row the first can no longer be seen.

## 5. Big pages

A made technical page (`scripts/lib/big-files.mjs`, `md-technical`) in the browser build, headless, on the Windows
machine. WebKit is Playwright's, not the Mac's. Times are in milliseconds and from one run each, so read them as sizes.

| | First line | Page whole | A key while it arrives | A key once whole, median of 10 |
| --- | --- | --- | --- | --- |
| Edge, 1.02 MB | 1,542 | 2,750 | 138 to 269 | 50 |
| WebKit, 1.02 MB | 4,794 | 6,869 | 157 to 420 | 117 |
| WebKit, 0.51 MB | 2,815 | 3,809 | 218 to 385 | 87 |

In WebKit at 1.02 MB the worker has the whole parse after 1.6 s. The three seconds after that go into making, sanitising
and mounting the whole page before its first line is drawn (`view/rendered-view.ts:2792` takes it as one string). So the
first slice of L24 is to do those three for the first part of the file alone.

## 6. The shell

- `Shell` declares 46 members and none is optional (`packages/shell-api/src/index.ts:431`). The app asks whether one is
  there in 57 places in 34 files, 33 of them for `configPaths`.
- 67 test files build the memory shell, eight drive the app's over a stand-in for Rust, and none asks both the same
  question. They differ where it matters: the app refuses a save over a file that changed since it was read, even when the
  save does not say what it expects, and the memory shell writes it (`shell/memory.ts:745`); a watch in the memory shell
  hears every folder (`:846`).
- "Is a dialog open" is asked in 12 places in 8 files, with nine selectors.

## 7. Found on the way

- **F90 is built and was never pushed:** the branch `menu-frame` on the Windows machine, seven commits with tests and docs.
  It conflicts with `main` in two files.
- **F67 is half built:** 17 uncommitted files in the worktree `keys-config`, stopped on the owner's word.
- **The week of 18 December never landed** (inkstrata/marxy#1033): its branch moved after it was approved, so the gate held
  it, and the runs read the week of 11 December instead. Its live rows are now in the tracker, and its report is in
  `reports/2026-12-18-where-next/` as it was written, but for the owner's name.

## 8. Not checked

- The installed app: everything here ran in the browser build or read the code.
- A Mac or a Linux desktop.
- The shape rule on Markdown from outside this repository, other than by eye.
- A real session from any agent but one.
