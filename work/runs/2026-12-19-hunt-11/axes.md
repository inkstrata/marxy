# Axes, hunt 11

Planned by the orchestrator without the Opus planner (a small, targeted hunt): hunt 10's proposed axes, the coverage
ledger, and `git log f3104402..origin/main`. PRS and FLD, also proposed, wait: their causes are still open rows
(B175, B177), so a catcher would find only known bugs.

### HKY · every keydown handler outside the keymap, after the held-key fix
- Round: 1
- Type: pattern
- Source: hunt-10 CHD (7 of 8 confirmed), KEY-02, KEY-04; B174 landed as #1071
- Lens: Assume every `keydown` listener that is not the keymap still acts on a repeat, a stray Ctrl, Alt or Meta, or misses an AltGr character, or that #1071's helper missed a site; list them all (`rg "addEventListener\('keydown'|onkeydown"`), drive each with a held key and with Ctrl+Alt, and find every one the helper and its check did not reach (the tab strip's Enter and Space, Versions and Places `d`, menus, the palette, the Line).
- Start in: apps/desktop/src/
- Model: sonnet

### FMN · the one file menu and what follows a file renamed or moved, against its writing rule
- Round: 1
- Type: domain
- Source: #1068 (file menu and file verbs), #1075 (follow a renamed or moved file), #1081 (Go to folder), #1065 and #1059 (menu shape); `docs/` on file words
- Lens: Assume a file shown anywhere (tab, explorer row, recent, Tray, Places, glance) has a menu that differs from the others, or a verb that acts on the old path, the wrong tab or an unsaved document after the file is renamed, moved or deleted by another program; find the case beside each fix.
- Start in: apps/desktop/src/menu/, apps/desktop/src/commands/, apps/desktop/src/document/, apps/desktop/src/left/
- Model: sonnet

### VCD · the new viewer cards, the one kinds table and sizes, against what the guide says
- Round: 1
- Type: spec
- Source: #1086 (file, Reading and Facts cards lead with a verdict and its source), #1077 (one kinds table, one size format), #1085 (archive sizes), #1056 (glance), #1084 and #1088 (readers cut at CR, headings of non-UTF-8)
- Lens: Assume a card states a verdict its source does not support, a size is formatted or summed two ways, or a kind in the table does not match what detection and the viewer do; try empty, huge, corrupt, CRLF, UTF-16, Shift_JIS and mixed-kind archives against `docs/file-kinds.md`.
- Start in: apps/desktop/src/viewers/, packages/core/src/viewer/, packages/core/src/kind/, packages/core/src/reading/
- Model: sonnet

### GEO · the page's geometry table after a splice, a fold, a moved section and a late landing
- Round: 1
- Type: invariant
- Source: #1055 (a change of a few blocks splices the geometry table), #1078 and #1064 (folds follow a moved section), hunt-10 LND closed "unless #1055 changes the landing"
- Lens: Assume the spliced geometry table drifts from a table built from scratch; edit, undo, fold, move a section and resize in sequences, then compare every block's top and height with a fresh build, and check a landing (find, Line, link, back) still ends where the newest request asked.
- Start in: apps/desktop/src/view/, apps/desktop/src/depths/, apps/desktop/src/position/, packages/typeset/
- Model: sonnet

## Round 2

Round 1 confirmed 12 of 14 findings (FMN 4, HKY 4, VCD 3, GEO 1); GEO's main lens converged clean. Round 2 extends what found bugs alone into ground the catchers named as not reached.

### IME · text fields and keys that act on composition, a repeat or AltGr outside the keymap
- Round: 2
- Type: pattern
- Source: HKY-04 (every listed site lacks the `isComposing` guard), HKY not reached (studio tabs, compare, sandbox, pdf page input, sheet, held Escape, `palette/view.ts` Mod+. with AltGr)
- Lens: Assume every text field and key handler that reads `Enter`, `Escape`, arrow or a letter acts on an IME composition key or on AltGr; list the sites HKY-04 named and every one it did not reach (`rg "isComposing"` against `rg "key === 'Enter'|'Escape'"`), and drive each with synthetic composing events and with ctrlKey+altKey.
- Start in: apps/desktop/src/
- Model: sonnet

### REN · what a rename, a folder move or a case change leaves under the old name
- Round: 2
- Type: pattern
- Source: FMN-01, FMN-04, FMN-05 (three holders left on the old path); FMN not reached (a renamed parent folder, a dirty held store, Pin and Recent paths compared case-sensitively on Windows)
- Lens: Assume every store keyed by a path (notes, kinds, encodings, readings, pins, recents, tab order, held edits, versions, bookmarks, compare targets) is missed by the rename-follow of #1075; list every path-keyed map and persisted file, then rename the file, rename its parent folder, and change its case, and find each holder that keeps the old key.
- Start in: apps/desktop/src/files/, apps/desktop/src/notes/, apps/desktop/src/document/, apps/desktop/src/left/
- Model: sonnet

### CRD · the cards and listings VCD did not reach: PDF, media, fonts, tar, 7z, gz
- Round: 2
- Type: spec
- Source: VCD-01 to VCD-03 (cards say more than their source supports); VCD not reached (PDF, media and font cards, tar and 7z listings, a `.gz` over 4 GiB)
- Lens: Assume a card's lede, size, kind line or verdict states more than its source supports for the kinds VCD did not reach; try empty, truncated, corrupt, encrypted, huge-claimed-size and wrong-extension samples against `docs/file-kinds.md` and the writing rule for what the app says about a file.
- Start in: apps/desktop/src/viewers/, packages/core/src/viewer/, packages/core/src/kind/, src-tauri/src/archive/, src-tauri/src/font/
- Model: sonnet
