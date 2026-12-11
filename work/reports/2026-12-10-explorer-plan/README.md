# The explorer: a plan to build it

Written 2026-12-10 on Osiris, from `main` at `fb494a63`, after the owner ruled on the explorer
(`../2026-12-10-explorer-concepts/README.md`, its rulings, and `../2026-12-08-explorer/README.md`, section 8). It
turns the rulings into pieces a night run can build, each one branch a reviewer can read as one change, checked
against the code as it stands. Nothing here is built. Atlas is not in it: the owner said it needs more work, so it
has a design row of its own (section 6).

## Bottom line

- **Twelve pieces, in three stretches**: the shell (3 pieces), the column page (6), the glance (3), none bigger than
  a night's M. The tracker rows are F34 to F37 and F39 to F46 (section 5); F38 keeps the later verbs. The column
  page's own questions were ruled after the plan merged (the next section).
- **The first two pieces wait on the owner's merge**: new commands change `src-tauri/capabilities/`, a CODEOWNERS
  path. Everything after them is ordinary.
- **What the code changes in the design.** Five things the designs did not know (section 2): pages get no shell
  in their context, so the kit context grows one member; the listing today drops every link, so the explorer gets
  a listing of its own; reading on rest needs a capped read that refuses a file kept online, which Marxy cannot
  yet tell; the glance tab exists but lives on the Page and can be edited; Metadata reads live panes, so it needs
  a subject the page can give it.
- **Six defaults I chose** where the rulings are silent (section 3). Each is a line in the piece's brief; the
  owner can turn any of them before the piece is built.

## The column page, ruled

Asked the same evening, after the plan was merged; the owner took every recommended answer but one, the head.

| Question | Ruling | Piece |
| --- | --- | --- |
| What a row shows | the icon and the name, a chevron on a folder; nothing more | F35 |
| How wide a column is | fitted to its longest name between about 180 and 320 px; a drag overrides, a double click refits | F35 |
| The leftmost column | This computer: Home, then the volumes with how full each is; places stay in the Drawer | F35, F37 |
| The column after a file | its first lines at the top, large, and the facts under them in small type, as Finder's preview column | F35, F39 |
| The head | **an editable path**: the crumbs become a field on a click (type a path, Tab completes), with three tools at the right (hidden names, columns or table, add as a place) | F35, F41 |
| Pictures in rows | a small picture at the start of a row in a folder of pictures, anywhere on the disk, read for rows on screen only | F46 |
| Opening at a deep folder | every column from This computer down, scrolled so the folder's column and the next are in view | F35 |
| Selecting | one row at a time | F35 |

## 1. What is there

| Part | Today | File |
| --- | --- | --- |
| Pages | `marxy:<name>[:<subject>]` opens a page of the app's own in a tab with Back and a place beside. A page is a row in `PAGES`, given the column and the kit context, returns its teardown. Its viewer takes no keys. Pages are not restored at start | `viewers/app-pages.ts`, `document/page-address.ts`, `commands/app-page-open.ts` |
| The folder page | an overlay with no tab (`frame/app-page.ts`), a `<table>` of every entry, no windowing, Enter and click only. Opened from a place's head row and from search crumbs | `frame/folder-page.ts`, `left/panels/places.ts:450`, `frame/crumbs.ts:96` |
| The scope | `OpenedSet` of opened files and folders; `judge()` decides Read, List, Folder, Write, Create. A drive or share root may not be a place | `src-tauri/src/scope.rs`, `scope/set.rs` |
| The listing | `read_dir` skips every link and junction and every entry whose metadata fails; `FileStat` has no hidden, link or kind field | `src-tauri/src/commands/fs.rs:349`, `packages/shell-api/src/index.ts` |
| Reading part of a file | `read_head` up to 256 KB, refuses links; `readRange` 4 MB a call | `main.rs`, `left/peek-read.ts` |
| Cloud files | nothing: no code knows a file kept online | |
| Volumes | nothing: no drive or mount listing | `data_dir.rs` has a list of mount folders |
| Long work | search: a token, a cancel command and an `AtomicBool`; the watch emits events. No `Channel` | `commands/search.rs:791` |
| The glance tab | a tab flag behind the Glance tabs proposal (off by default): one reused italic tab on the Page's row; an edit keeps it | `frame/window-tabs.ts:20`, `frame/glance.ts` |
| The Side | the second pane. `open(path, {target: 'other'})` splits; a split is refused when the window is too narrow | `pane/pane-set.ts`, `pane/fit.ts` |
| A file Marxy does not read | the file card: name, where, kind, first bytes, dates, size, and *Open in default app*, *Show in folder*, *Copy path* | `viewers/card.ts`, `viewers/file.ts` |
| Read-only | no flag on a tab; `readOnlyStore` wraps a store (archive entries use it) | `document/entries.ts:249` |
| Metadata | its subject is the focused pane's document, read from the live store and viewer | `left/panels/metadata.ts`, `left/doc-shared.ts` |
| Keys | single-letter page keys pass to commands only outside `role=listbox|tree|grid`; a page that holds focus in a listbox keeps its own keys | `selection/bind.ts:97` |

## 2. What the code changes in the design

1. **Pages have no shell.** The kit context (`kits/context.ts`) gives `open`, `say`, `run`, `doc`, `places`,
   `copy`, `textOf` and `writeNew`, and a test holds that list. The column page needs to list and read, so the
   context gains one member, `files`, with exactly the explorer's calls: `computer()`, `list(dir, signal)`,
   `mark(dir)`, `stat(path)`, `rest(path, max, signal)`. Nothing else may use it to reach past the scope.
2. **A listing of its own.** `read_dir` serves places, search and the index, and skips links on purpose. The
   explorer gets `browse_dir` beside it, which keeps links (flagged, with where they lead), hidden names (by
   attribute and by dot), names search leaves out (with why) and files kept online, and says "no access" for an
   entry it may not read instead of dropping it. At most 100,000 entries, with the count.
3. **Reading on rest needs a read of its own.** `read_rest(path, max)`: a file directly in a browsed folder, at
   most 2 MB, never a link's target unchecked, and refused with `online-only` for a file kept online, so resting
   on a OneDrive or iCloud file never downloads it. Windows says so by attribute (recall on data access, recall on
   open, offline); macOS by the dataless flag. Opening the file (Enter, `o`, Fetch) goes the ordinary way and may
   download it: that is the asking.
4. **The glance moves to the Side and stops being editable.** The explorer's glance reuses the glance tab (`how:
   'glance'`) but opens it in the other pane with focus kept on the columns, wraps its store read-only, reads
   through `read_rest` and marks a cut file "first 2 MB". It works whether or not the Glance tabs proposal is on;
   the proposal keeps governing single clicks in lists.
5. **Metadata needs a subject the page gives.** A viewer may answer `subject()` with a path and the listing's
   facts. While the column page is in front Metadata asks it first: the file under the cursor, from the listing,
   and the full account when the glance holds that file.

## 3. Defaults I chose

| Question | Default | Why |
| --- | --- | --- |
| Is browsing a folder flat, or everything under it? | flat: its own names, and reads of files directly in it | browsing `C:\` must not open every file on the disk to a link in a document |
| Is the explorer's tab restored at start? | yes, and restoring marks its folder browsed | app pages are not restored today, but a folder is a place you were, as a file is |
| Which key switches to the table? | `v`, and a switch in the head | free on the page, and the page holds its keys |
| What does Esc give back? | the Side's tab from before the glance, or one pane if there was none | the glance borrows the Side; it should return it as it found it |
| Where does Enter put the file? | a real tab in the explorer's pane; the explorer stays one Back away | the ruling: "a real tab on the Page" |
| The overlay (`frame/app-page.ts`) | retired with the folder page if nothing else uses it, as its own small change after the column page | structure changes stand alone |

## 4. The pieces

Each piece names its rows, what it changes for the reader, the files it touches, its tests and what must be
true before it starts. Sizes are guesses: S under a night's piece, M a night's piece.

**For every builder.** Read sections 2 and 3 first, then the designs: `../2026-12-08-explorer/README.md`, sections
2 to 5, is the column page in detail (rows, keys, facts, the scope's reasons, each system, big folders), and
everything there stands except what the rulings changed (`../2026-12-10-explorer-concepts/README.md`, the rulings
block and section 8). **The look** is the 8 December `prototype.html` (open it in a browser: the columns, the rows,
the facts, the glance beside) and the concepts sheet's *First cut* page with the glance closed
(`first-cut-closed.png`), without the spines: folded folders there become columns scrolled off to the left. Rows
are the drawer's rows; colours and type come from the theme's tokens, never fixed values, so every look draws it.

### Shell

**`explorer-shell`** (F34, M; owner merges: capabilities). Browsed folders, the explorer's listing and the
read on rest.
- Rust: a `browsed` set on `OpenedSet`, flat (section 3), judged in `judge()` for List and Folder on the folder
  and Read on a file directly in it, never Write; rebuilt from restored tabs, never kept on disk.
  `mark_browsed(dir)` refuses a relative path and a share's name, accepts a drive's root. `browse_dir(dir)` and
  `read_rest(path, max)` as section 2 says. A flat `watch_root` on a browsed folder works through Folder; never on
  a network volume.
- TypeScript: `Shell` gains `browseDir`, `markBrowsed`, `readRest`; `shell/tauri.ts`; the memory shell learns
  hidden names, links and an entry with no access; the kit
  context's `files` member (section 2), with `KIT_CONTEXT_KEYS` and its test.
- `build.rs`, `generate_handler!`, `capabilities/main.json`; `docs/desktop-shell.md` (the scope table and why it
  is safe, from the 8 December design, section 3, with reading on rest added).
- Tests: `scope_tests.rs` (a browsed folder lists; a file in it reads; a file one folder down does not; a
  document's link cannot list; a root is browsable but not a place; `read_rest` stops at its cap),
  the memory twin's scope test, `shell-boundary.test.mjs`.

**`explorer-computer`** (F37, S; owner merges: capabilities). This computer.
- `computer()`: Home, then the volumes with label, kind (local, removable, network, disc) and how full.
  Windows by drive letter; macOS `/` and `/Volumes`; Linux `/` and the mounts under `/media/<user>`,
  `/run/media/<user>` and `/mnt`. A volume's root is browsed when chosen.
- The memory twin gets three made-up computers (the concepts sheet's Windows desk, macOS laptop and Linux
  handheld) in `test/support/`, for every later browser test.
- After `explorer-shell` (same files).

**`explorer-cloud`** (F44, S). A file kept online is known and never read on rest.
- `browse_dir` flags it and `read_rest` refuses it with `online-only`: on Windows by `file_attributes()` (recall on
  data access, recall on open, offline; the `windows` crate is already a dependency), on macOS by the dataless
  flag in `st_flags`; Linux has none. The ordinary open is unchanged, so opening such a file still fetches it.
- The memory twin learns a file kept online; `readRest` refuses it there too. `docs/desktop-shell.md`.
- Tests: `scope_tests.rs` or a unit test over the attribute test with each flag; the memory twin's refusal.
- After `explorer-computer` (same files). It may be built beside `explorer-columns`, which touches no Rust.

### The column page

**`explorer-columns`** (F35, M). The column page, at its address.
- `files` in `PAGES`, at `marxy:files` (This computer) and `marxy:files:<folder>`; its label; restored at start
  (section 3).
- Column 0 This computer; a column per folder on the path; the folder under the cursor opens in the next column at
  once. Rows are the drawer's (icon, name, chevron), windowed with `left/row-window.ts`; dim for hidden and
  left-out names; an arrow for a link; "Empty", "No access" with the reason, "Reading…", "the first 100,000 of N".
- A column fits its longest name between about 180 and 320 px; a divider drag overrides, a double click refits;
  the facts column about 260 px. Rows show the icon and the name and nothing more; one row is chosen at a time.
  **The page scrolls sideways** to keep the cursor's column and the next in view and stops with its leftmost column
  whole. Opened at a deep folder, every column from This computer down is drawn and the page is scrolled to it.
  No spines.
- The head: the crumbs, holding the whole path (a click on the path to edit it comes with `explorer-places`), and
  three tools at the right: hidden names, columns or table (enabled with `explorer-table`), add as a place
  (enabled with `explorer-places`).
- The facts column: what the listing knows (name, kind in `readAsWords`, size, dates, the place, where a link
  leads, `leftOutWhy`), in small type, leaving the top of the column for the first lines `explorer-head` adds.
- Keys, on a `role=listbox` per column: arrows, Home, End, PageUp, PageDown, →, ←, Enter and `o`, `O`, `.`.
- Reached only by its address in this piece (a test, or `handle.open('marxy:files')`); the folder page stays.
- Tests: a browser file over the made-up computers, one test per key, the 100,000 folder keeping its rows in the
  page under a fixed count, Back over a crumb; registered in `verify-map.json`, with one smoke case in
  `browser-smoke.json`.
- After `explorer-computer`.

**`explorer-switch`** (F45, S). The column page replaces the folder page.
- A place's head row, a folder row's `o` and the search crumbs open the column page instead of the overlay;
  `frame/folder-page.ts` and `test/folder-page.test.mjs` go, and its picture column becomes the small picture at
  the start of a row inside a place. `docs/` that describe the folder page follow.
- If nothing else then uses the overlay (`frame/app-page.ts`), a tracker row to retire it (section 3), not this
  piece.
- Tests: each way in lands on the column page at that folder; a folder of pictures shows them in its rows.
- After `explorer-columns`.

**`explorer-pictures`** (F46, S). Pictures in rows, anywhere.
- In a folder of pictures, each row starts with a small picture, anywhere on the disk, not only inside a place:
  only rows on screen are drawn, a scroll drops what left the screen, and a file kept online keeps its icon. The
  picture comes the way the folder page draws one today (`frame/folder-pictures.ts`), widened from places to
  browsed folders; the served set (`src-tauri/src/scope/served.rs`) serves places only, so the builder widens it
  to pictures directly in a browsed folder or reads them through `read_rest`, and says which in the pull request.
- Tests: a folder of 2,000 pictures outside any place draws pictures for the rows on screen only; the online
  picture is never read.
- After `explorer-switch` and `explorer-cloud`.

**`explorer-head`** (F39, S). The first lines in the facts column.
- Resting on a file about 150 ms reads its head through `files.rest` (a screen of text, not 2 MB) and shows its
  first lines at the top of the column, large, over the facts in small type; moving on aborts the read. A file kept online says so and is not read. A kind Marxy
  does not read shows its kind and no lines.
- Tests: rest reads once; arrowing through 50 files reads none of the passed ones; the online file is never read
  (the memory shell counts calls).
- After `explorer-switch` and `explorer-cloud`.

**`explorer-table`** (F40, M). The table view.
- `v` and a switch in the head turn the cursor's folder into a table: Name, Kind, Size, Changed, sorted by a
  header click (`aria-sort`), folder order by default, windowed rows, the same keys and verbs; → or Enter on a
  folder goes into it, ← goes up. The view is the tab's, and Back keeps it.
- Tests: each sort, the large folder bounded, the switch both ways keeping the cursor.
- After `explorer-pictures` (same page module).

**`explorer-places`** (F41, M). Getting there and back.
- Places: This computer at its head. **The path in the head is editable**: a click on it, *Go to folder*
  (Mod+Shift+G, free today) or `/` in a column turns the crumbs into a field holding the path; a name jumps to it in
  the cursor's column, a path goes there, Tab completes, Esc gives the crumbs back. `+` adds this folder as a place (never a root), `c` copies the
  path, `f` finds in this folder, `~` compares with the file beside. A place, a crumb, Go to and a followed link
  are steps of Back and Forward; a step of the cursor is not.
- Tests: Go to with a name, a path and Tab; `+` refused on a root; Back and Forward over three jumps.
- After `explorer-table`.

### The glance

**`explorer-glance`** (F36, M). Reading beside.
- Space on a file opens the glance in the Side (`target: 'other'`, `how: 'glance'`, focus stays on the columns),
  read-only, read through `files.rest` up to 2 MB and marked "first 2 MB" when cut. Once open it follows the
  cursor: a rest of about 150 ms opens the file under it, and the open path's newest-wins drops the older. Space
  or Esc closes it and gives the Side back (section 3). Enter or `o` opens the file as a real tab in the
  explorer's pane, read whole.
- How it opens: a new open option in a module of its own, not grown inside `document/open.ts`: `glance: { max }`
  reads through `files.rest`, wraps the store with `readOnlyStore` (`document/entries.ts`) and marks a cut file;
  Enter reopens the file with no option, so it is read whole and editable. The tab is the glance tab
  (`frame/window-tabs.ts`), placed in the other pane; its "an edit keeps it" never fires, since nothing can be
  typed.
- A file kept online: the glance says so, with *Fetch*, which opens it the ordinary way. A kind Marxy does not
  read: the file card, with *Open in default app* (the click is the asking, so it marks the file opened first).
- The facts as one line in the glance's head. The facts column gives its room to the columns while the glance is
  open.
- Tests: Space opens beside with focus kept; ten arrow steps open at most the last file; nothing is typed into the
  glance; Esc returns the Side's earlier tab; Enter keeps the file in the explorer's pane; the online file shows
  Fetch and is never read on rest; a binary shows the card.
- After `explorer-head` (the rest timer is shared).

**`explorer-metadata`** (F42, S). Metadata follows the cursor.
- `subject()` on the column page's viewer; Metadata's subject asks the focused pane's viewer first. With the
  glance closed, the listing's facts; with it open on the cursor's file, the glance pane's full account.
- Tests: the cursor moves and Metadata follows without reading; with the glance open it shows the document's
  facts.
- After `explorer-glance`.

**`explorer-narrow`** (F43, S). One column and a sheet.
- When the split is refused (a window too narrow for the Side, about 600 px), the columns become one column of
  tall rows and the glance a sheet over the page, lowered by Esc.
- Tests: at 600 px one column, Space raises the sheet, Esc lowers it, Enter opens the file.
- After `explorer-places`.

## 5. Order and the tracker

| Order | Piece | Rows | Size | Branch | Owner merges |
| --- | --- | --- | --- | --- | --- |
| 1 | the shell | F34 | M | `explorer-shell` | yes |
| 2 | This computer | F37 | S | `explorer-computer` | yes |
| 3 | the column page | F35 | M | `explorer-columns` | |
| 4 | files kept online | F44 | S | `explorer-cloud` | |
| 5 | it replaces the folder page | F45 | S | `explorer-switch` | |
| 6 | first lines on rest | F39 | S | `explorer-head` | |
| 7 | the glance | F36 | M | `explorer-glance` | |
| 8 | pictures in rows | F46 | S | `explorer-pictures` | |
| 9 | the table | F40 | M | `explorer-table` | |
| 10 | Metadata follows | F42 | S | `explorer-metadata` | |
| 11 | the editable path, places, Back | F41 | M | `explorer-places` | |
| 12 | the narrow window | F43 | S | `explorer-narrow` | |
| later | Go in the Line, siblings in the Foot, Set beside | F38 | M | | |

Each piece starts from `origin/main`, so a piece waits until the one it is after has landed. 1 and 2 share the
shell's files and each needs the owner's merge, so 2 starts once 1 is merged. 4 touches only the shell and 3 only
the page, so they may be built side by side. From 5 on every piece touches the column page and they go one at a
time. The glance comes before the table and Go because it is what the owner asked for most.

**How the runs pick them up.** Only rows on `main` count. A night run's top-up takes ready rows from Next, and a
row whose text says "after F…" is never ready, so only F34 can be a top-up; the rest reach builders through a
week's queue, in this order, with these branch names. For next week's plan (Friday): 1 to 4 at last week's pace,
more under the boost, which runs to 15 December.

## 6. Atlas: what a design pass must answer first

The owner ruled its places (a rail button, the map on the Page, ranked rows in the Drawer) and when it weighs (on
asking, kept with a date). Before a build, a design pass like the explorer's should draw and decide:

- **What the map is.** Boxes inside boxes, rings, or ranked bars; what colour means (kind, age, or nothing), next
  to the fence on tinted marks.
- **What weighing may read.** A whole tree, where the explorer lists one folder at a time: a new scope rule, and
  what stops a document from starting it.
- **What is kept, where, for how long.** Every name and size under a home folder is a new kind of data on disk:
  the whole tree or only totals a few levels down, how big for a million files, how it is cleared,
  `docs/data-on-disk.md`.
- **What it costs.** Minutes on a big disk; the owner's rule that work never drains the machine; pause, priority,
  progress.
- **What counts.** Links, junctions, hard links, files kept online (size or zero), other volumes under a folder,
  network volumes.
- **What it is for**, since Marxy deletes nothing: finding where the bytes went, then what? Opening the explorer
  there, the glance, and *what grew since the last weighing*, which the kept weights would allow.
- **Whether it is an optional kit** behind a proposal, like Notes.

Tracker row R25.

## 7. What this plan did not do

- No code was run or changed. The file and line references are from reading `main` at `fb494a63`.
- No size was measured. The 150 ms rest and the 2 MB cap are the rulings' figures, to be measured in the build.
- The online-only test is from the systems' documentation, not tried on a OneDrive or iCloud file here.
- How a page restores at start, and how `subject()` meets Metadata's signals, are left to the builders within
  what section 2 says.
