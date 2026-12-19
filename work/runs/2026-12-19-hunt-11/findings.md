# Findings

Append-only. Write through .claude/skills/bug-catch/finding.mjs.

### FMN-01 · After another program renames a file, the encoding, "read as bytes" and "put in Source" choices are left under the old name
- Severity: S3 wrong result
- Domain: files / follow a renamed file
- Where: apps/desktop/src/pane/index.ts:226-229 (the only holders: reading place, kind chosen, trust, earlier copies; Recent and pins in palette/view.ts:2020), apps/desktop/src/document/encoding.ts:54 (`choices` keyed by path), apps/desktop/src/render/readings-file.ts:126 (encodings, bytes, source, colour, alone, parts all written under the old path)
- Repro: readings.json holds an encoding, a bytes choice and a source choice for /r/a.md (Shift_JIS file); open it; another program renames it to /r/b.md; wait for the follow
- Expected: files/moved.ts promises that what Marxy keeps under a path (it names "the encoding chosen") follows; b.md still reads as Shift_JIS, as bytes, in Source
- Actual: the tab follows to b.md but reads it as rendered text "Shift_JIS · guessed"; `encodingChoicesNow()` and readings.json still list only /r/a.md (nothing re-keyed), so the reader's choice is lost for the file and a dead entry stays for the old name
- Evidence: probe probes/FMN/enc-rename.out (a copy of test/path-moved.test.mjs's harness, deleted from the tree after the run); no holder registered for readings choices in pane/index.ts. Part choices, colour and alone lists in the same file are keyed the same way and are not carried either (code reading)
- Confidence: high
- Found by: catcher FMN, 2026-12-19

### VCD-01 · An archive with an entry whose size is not said still states a total "unpacked" and ranks it as the whole
- Severity: S3 wrong words
- Domain: viewers / archive
- Where: apps/desktop/src/viewers/archive-lede.ts:46 (`unknownSize && unpacked === 0` is the only case that says "not said"), apps/desktop/src/viewers/archive-cards.ts:73-77, packages/core/src/viewer/archive-sizes.ts:75-90
- Repro: probe probes/VCD/zip1.mjs: a zip of a.txt (5,000 bytes), b.txt (7,000 bytes, central-directory size field 0xFFFFFFFF with no zip64 extra) and a folder; open it
- Expected: the lede and Archive card say the unpacked total is partial (or "at least 4.9 KB"); a ratio, "By kind" and the largest-file share do not present it as the whole
- Actual: lede reads "2 files in 1 folder. 12 KB in the file, 4.9 KB unpacked." while the b.txt row says "not said"; the card's unpacked row and ratio use the same partial sum; the sheet says "The largest is a.txt, 100% of it"
- Evidence: `archiveSums` adds only known sizes and sets `unknownSize`; the three draw sites test `unknownSize && unpacked === 0`, so one known file hides the unknown one. Probe output (page text) shows the sentence above.
- Confidence: high
- Found by: catcher VCD, 2026-12-19

### FMN-02 · A file deleted and written again by another program (one watch batch) is shown as "not on disk" and never reloaded
- Severity: S2 wrong result
- Domain: live reload / file removed by another program
- Where: packages/core/src/position/watch-events.ts:21 (`rank`: gone 2 beats reload 1), apps/desktop/src/document/live-reload.ts:341-345 (`gone` says the notice and returns; the file is not looked at)
- Repro: open a file; another program removes it and writes a file of the same name at once (editors and tools that save by delete-then-create, `git checkout`, a build step); the watch reports removed + created in one batch
- Expected: the file exists, so the page reloads its new bytes (the code's own comment in watchFolderOf says a remove-then-create must not be read as a removal alone)
- Actual: the head shows "not on disk" and the notice "The file was removed from disk · your open copy is unchanged · Save as to keep it"; the page keeps the OLD text while disk has NEW; nothing reloads until a later event
- Evidence: probe probes/FMN/batches.test.mjs, output probes/FMN/batches.out (memory shell emits one batch; the real watcher debounces so a same-batch pair is likely but not driven in the real window)
- Confidence: medium
- Found by: catcher FMN, 2026-12-19

### FMN-03 · A file renamed to a backup name with a new file written at the old name: the tab follows the backup, not the file now there
- Severity: S2 wrong result
- Domain: follow a renamed file
- Where: packages/core/src/position/watch-events.ts:21 and :44-52 (`follow` rank 3 beats `reload`; only the renamed event is read, a created event at the old path is not), apps/desktop/src/document/live-reload.ts:351-376
- Repro: open /r/a.md; another program renames it to /r/a.md.bak and writes a new /r/a.md (save-with-backup, or `mv a a.bak; cp new a`); one watch batch: renamed a to a.bak, created a
- Expected: a exists again, so the document stays at a and reloads its new text (or at least does not move Recent, pins, kind, trust, reading place and versions to the backup)
- Actual: the tab, Recent, pins and the rest follow to a.md.bak and show the old text; the real a.md (new bytes) is not open, and its own kind, trust, place and earlier copies were just re-keyed away to the backup name
- Evidence: probe probes/FMN/batches.test.mjs output probes/FMN/batches.out (scenario 2); same caveat as FMN-02 about batching in the real watcher
- Confidence: medium
- Found by: catcher FMN, 2026-12-19

### FMN-04 · A file renamed by another program while its tab is behind: the tab, its pin and its line in Recent stay on the old name and open to "could not be opened"
- Severity: S2 broken feature
- Domain: follow a renamed file / tabs
- Where: apps/desktop/src/document/live-reload.ts:330-336 (a store with no view returns after `deps.unseen?.()`; `follow` and `pathMoved` run only for a store a view shows), apps/desktop/src/pane/index.ts:145-150 (`markUnseen` only), files/moved.ts (never told)
- Repro: open a.md and b.md as two tabs in one pane, pin b.md, a.md in front; another program renames b.md to c.md; click the b.md tab (or its pin, or its line in Recent)
- Expected: docs/using-marxy.md:32 ("if it was renamed, the page follows it, and what Marxy kept for the file goes with it"): the tab, pin and Recent now say c.md and open it
- Actual: tab row, pin and Recent still say b.md; clicking the tab shows "THIS FILE COULD NOT BE OPENED ... Nothing is at this path now"; kind, trust, reading place and earlier copies stay filed under b.md as well
- Evidence: probe probes/FMN/bgtab.test.mjs, output probes/FMN/bgtab.out (memory shell; `shell.remove` then a renamed event). In the real app the watch of a store a view does not show may not exist at all, which makes the same result likelier; not driven in the real window
- Confidence: medium
- Found by: catcher FMN, 2026-12-19

### FMN-05 · Margin notes stay under the old name when another program renames the file; the page shows none
- Severity: S2 data loss (quiet: notes.json keeps them under a name no file has)
- Domain: follow a renamed file / notes
- Where: apps/desktop/src/notes/store.ts:146-158 (`follow(path, movedFrom)` is the only carrier and is reached only by changes/state.ts:82 for a store's own `rename` or Save As), apps/desktop/src/pane/index.ts:226-229 (no holder for notes), apps/desktop/src/document/live-reload.ts:351-376 (a clean document follows by opening the new path on a new store, so no `rename` change is told)
- Repro: open a.md, add a margin note; another program renames a.md to c.md; the tab follows to c.md
- Expected: docs/using-marxy.md:32 promises what Marxy kept for the file goes with it; c.md shows the note
- Actual: `notesFor('/r/c.md')` is empty and notes.json holds the note only under /r/a.md, so c.md has no notes; renaming back would bring them back, otherwise they are orphaned (only the unsaved-changes follow, which calls `store.rename`, carries them)
- Evidence: probe probes/FMN/notes.test.mjs, output probes/FMN/notes.out. Notes are not in the doc's list of what follows (using-marxy.md:32-34), but the same holder gap as FMN-01
- Confidence: high
- Found by: catcher FMN, 2026-12-19

### FMN-06 · "Open all" on ticked rows in Places opens only one of the files
- Severity: S2 broken feature
- Domain: file menu / ticked rows
- Where: apps/desktop/src/files/menu.ts:187-190 (`for (const p of paths.slice(1)) env.open(p, { stay: true })` then `env.open(paths[0])`, none awaited), apps/desktop/src/files/env.ts:60 (`void handle.open(...)`), open queue "newest wins" (docs/architecture.md:258)
- Repro: tick five files in Places (Space), open the ticked menu, choose Open all (`o`)
- Expected: docs/using-marxy.md:582 "Open all": five tabs, the first in front
- Actual: only the first file ends up as a tab (tabs: the file that was in front and a.md); the four opened with `stay` are asked past by the next open and stop
- Evidence: probe probes/FMN/openall.test.mjs, output probes/FMN/openall.out, making the same calls the menu makes through `handle.open` in the browser build; not driven through the real Places panel
- Confidence: medium
- Found by: catcher FMN, 2026-12-19

### FMN-07 · Cause of FMN-06: the same five opens, each awaited, give all five tabs
- Severity: S2 broken feature
- Domain: file menu / ticked rows
- Where: apps/desktop/src/files/menu.ts:187-190, apps/desktop/src/files/env.ts:60
- Repro: as FMN-06
- Expected: Open all opens every ticked file
- Actual: unawaited opens are dropped by the open queue; awaited in order they all land
- Evidence: Supersedes FMN-06 (adds the control run). probes/FMN/openall.out second line: tabs z, b, c, d, e, a with each `handle.open` awaited. The fix is for `FileEnv.open` to return the promise and the Open all row to await it in order
- Confidence: high
- Found by: catcher FMN, 2026-12-19

### HKY-01 · Holding a letter on a row of the left drawer repeats the row's verb (held U undoes several edits)
- Severity: S2 wrong result
- Domain: left drawer, keys
- Where: apps/desktop/src/left/frame.ts:608-704 (`onKey`, no `mayAct`, no `e.repeat` test), registered at :704 as `drawer.addEventListener('keydown', onKey)`; verbs such as apps/desktop/src/left/panels/transforms.ts:317 and :460-491
- Repro: open any file, make five edits; Alt+7 (Transforms); move to a transform row with j; hold `u` (or send key-down four times without a key-up)
- Expected: one undo, as the one-shot rule of #1071 says for held keys
- Actual: every auto-repeat runs the verb again: four key-downs undid four edits, text went from five edits back to one. Same path for every one-shot verb of every panel row (Enter stage/restore/open, `s` save, `x` discard, `m` keep, `c` copy, Space tick, `O`); `d` on Versions/Places happens to be safe only because the cursor row is gone after the redraw (probed: one version deleted per hold)
- Evidence: probe probes/HKY/held-u-transforms.test.mjs (output held-u-transforms.out). The listener is added by name (`onKey`), so the `check-listeners` rule that counts inline `keydown` bodies reading `.key` without `mayAct(` never sees it: the helper and its check both missed this site
- Confidence: high
- Found by: catcher HKY, 2026-12-19

### HKY-02 · Holding Space, - or s on a row of Kits flips the kit on and off again and loses its place on the rail
- Severity: S3 wrong result
- Domain: kits, keys
- Where: apps/desktop/src/frame/branches/kits.ts:286-352 (`onKey`: `' '` toggleOnRail, `'-'` toggleRule, `'s'` switchKit, `'0'` ownOrder, Enter/`l` open toggle; no `mayAct`), registered by name at :355
- Repro: right-click a rail button, "Arrange the rail…"; j to Links; hold Space
- Expected: one press of Space takes Links off the rail once (the one-shot rule of #1071)
- Actual: each auto-repeat toggles again. After a four-event hold Links is back on the rail but at the end of its group (was between Outline and Search); the rail order the reader set is changed. `s` on a proposal kit flips it on and off the same way, and each flip writes config.toml
- Evidence: probe probes/HKY/held-space-kits.test.mjs (output held-space-kits.out). Same cause as HKY-01 (a named `onKey` passed to addEventListener is invisible to scripts/check-listeners.mjs's inline-body count); a different place
- Confidence: high
- Found by: catcher HKY, 2026-12-19

### VCD-02 · The file card of a certificate or RTF that cannot be read leads with "Unknown kind · from its name"
- Severity: S3 wrong words
- Domain: viewers / file card, kinds table
- Where: apps/desktop/src/viewers/file.ts:105-110 (`verdictWords`: `file.row.kind !== 'binary'` returns "Unknown kind" before `rowVerdict` is asked), packages/core/src/kind/words.ts:60-70 (the table has `certificate` and `rtf` entries)
- Repro: probes/VCD/cards3.mjs (shots): plant /demo/b.rtf = "just plain words, not rtf" and /demo/b.crt = a PEM header with a bad body, open each
- Expected: the card leads with the kind its name gave (docs/file-kinds.md: a certificate, "RTF document" in the one kinds table) and its source, as the PDF card does ("PDF · from its first bytes")
- Actual: kicker "A RICH TEXT DOCUMENT THE APP CANNOT READ" / "A CERTIFICATE THE APP CANNOT READ" but the verdict line reads "Unknown kind · from its name" (name decided, kind unknown: a contradiction); a damaged `.der` of no known shape reads "Unknown kind · from its name" over "Marxy has no reading for it"
- Evidence: the registry rows `rtf` and `certificate` are kind `text`, so `verdictWords` takes the `row.id === 'binary' || row.kind !== 'binary'` branch and never reaches `rowVerdict`; `readsAsWords` already has a `TEXT_ROWS` list for exactly these ids (file.ts:119) that `verdictWords` does not use. Probe output shows the lines above.
- Confidence: high
- Found by: catcher VCD, 2026-12-19

### HKY-03 · Holding d on a piece in the Notes panel removes piece after piece from the tray
- Severity: S2 data loss
- Domain: notes panel, tray, keys
- Where: apps/desktop/src/left/frame.ts:608-704 (no repeat guard), apps/desktop/src/left/panels/notes.ts:221 (`['d', 'remove', () => dropPiece(i)]`) and :185 (note rows, `setNotes(... filter)`)
- Repro: Notes kit on (Kits, `s`, or the notes proposal); collect six pieces; Alt+rail Notes; j to the first piece row; hold `d`
- Expected: one piece removed, as the Tray page's own `d` does since #1071
- Actual: the row keys are by index (`t|i`), so after each removal the cursor still has a row and the next repeat removes the next piece: four key-downs left 2 of 6 pieces. The Tray page's `d` (tray/page.ts:137) is guarded; this copy of the same verb is not. Note rows (`d` remove) are removed one after another the same way when their keys survive
- Evidence: probe probes/HKY/held-d-notes-panel.test.mjs (output held-d-notes-panel.out). Same missing guard as HKY-01; the destructive consequence is why it is its own finding. Collected pieces are not on disk, so there is no undo
- Confidence: high
- Found by: catcher HKY, 2026-12-19

### HKY-04 · Confirming or cancelling an IME composition in Find jumps to the next match or closes Find
- Severity: S2 wrong result
- Domain: find, keys, text input
- Where: apps/desktop/src/find/view.ts:705-724 (`onKey`, no `isComposing` and no keyCode 229 test); same lack in apps/desktop/src/tray/page.ts:63 (piece note Enter), apps/desktop/src/studio/studio.ts:365 (theme name: Enter runs `keep()`), apps/desktop/src/studio/tab-adapts.ts:114, apps/desktop/src/settings/settings.ts:778, apps/desktop/src/viewers/archive-filter.ts, apps/desktop/src/source/replace-sheet.ts:261
- Repro: Mod+F in a pane, type through an IME (Japanese, Chinese, Korean); the Enter that confirms the candidate, or the Esc that cancels it
- Expected: the key belongs to the IME, as the palette (palette/view.ts:1828) and Go to folder (explorer/goto.ts:149) already treat it
- Actual: Enter steps to the next match and Esc closes Find while a composition is open; in the Studio's "Save as a new theme" field Enter saves the theme under the half-typed name, and in a tray piece's note Enter commits the note. WebKit (macOS webview) sends the confirming Enter as key Enter, keyCode 229, isComposing false, which `isComposing` alone would not catch either
- Evidence: probe probes/HKY/ime-find.test.mjs (output ime-find.out) with synthetic events `{key:'Enter', isComposing:true}` (count 1 of 3 to 2 of 3), `{key:'Enter', keyCode:229}` (to 3 of 3) and `{key:'Escape', isComposing:true}` (Find closed). The other sites are code reading only. A real IME was not driven
- Confidence: medium
- Found by: catcher HKY, 2026-12-19

### VCD-03 · The Archive card's "By kind" bars: the "other kinds" row is scaled against the largest single kind and clipped
- Severity: S3 wrong picture (cosmetic)
- Domain: viewers / archive card
- Where: apps/desktop/src/viewers/archive-cards.ts:79-80 (`share: k.bytes / top`, `top = z.kinds[0].bytes`), packages/core/src/viewer/archive-sizes.ts:99-102 (folded row appended after the sort); width not capped at archive-cards.ts:41 (`Math.max(2, Math.round(share * 100))`), clipped by `.marxy-rank-bar { overflow: hidden }` (frame.css:986)
- Repro: probes/VCD/kinds.mjs (core call, prints shares); in the app, an archive holding files of 10 or more reading groups (more than `KINDS_SHOWN` = 8)
- Expected: bars on one scale, with "other kinds" at its true share of the largest bar (or not drawn as a bar)
- Actual: with 12 groups of 100/90/90... bytes, "other kinds" (360 bytes) has share 3.60, drawn as a full bar identical to the 100-byte top kind, so the folded row reads as no bigger than the biggest kind
- Evidence: probe output `other kinds 360 share=3.60`; the exact bytes are only in a tooltip. Could not drive the real card to read the drawn width (the metadata panel did not show it in the shots harness), so the clipped width is from the CSS and code, not a screenshot.
- Confidence: medium
- Found by: catcher VCD, 2026-12-19

### GEO-01 · Back to a file that changed on disk while it was away lands several blocks above the place left
- Severity: S3 wrong place
- Domain: navigation, position
- Where: apps/desktop/src/view/rendered-view.ts (landOn, byteOfLanding; the stored place is a byte offset, `mapThroughTransition` is applied only to a held anchor of a shown store)
- Repro: a 600-block Markdown file; scroll to the middle (P331 on the reading line); open another file in the pane; while it is away an outside editor inserts a long paragraph near the top of the first file; Alt+Left
- Expected: the block that was on the reading line (P331) is on it again, or the page says the place moved
- Actual: the page returns to the old byte offset in the new bytes: the reading line holds P328, three blocks above (s=108342 against P331 now at about 109307), and nothing says so
- Evidence: probes/GEO/geo-probe2.test.mjs (scenario "disk-above-while-away"), output probes/GEO/back-after-disk-change.out: start P331 at top 60898, back P328 at top 60748 after 375 px were inserted above; the same Back with no change returns P331 exactly. Not reproduced for a store edit made while the file was shown (the anchor is mapped there). May be by design (no store while away); the doc promises "keeps its place" only for a shown file.
- Confidence: medium
- Found by: catcher GEO, 2026-12-19
