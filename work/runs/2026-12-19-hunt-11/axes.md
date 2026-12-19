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
