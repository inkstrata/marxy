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

### CRD-01 · A recording's length reads "1 min 60 s", "59 min 60 s" or "1 h 60 min"
- Severity: S3 wrong output
- Domain: viewers (media)
- Where: packages/core/src/viewer/media.ts:70-79 (`durationWords`)
- Repro: open any audio or video whose length is 119.6 s, 3599.6 s or 7199 s (a 1 h 59 min 59 s film); read the line above the player and the Media card's length row
- Expected: "2 min 0 s", "1 h 0 min", "2 h 0 min"
- Actual: "1 min 60 s", "59 min 60 s", "1 h 60 min" (and 23 h 60 min at 86399.5 s); the seconds and minutes are rounded after the whole part is floored, so the rounded part can reach 60
- Evidence: probe probes/CRD/words.mjs, output probes/CRD/words.out
- Confidence: high
- Found by: catcher CRD, 2026-12-19

### CRD-02 · The line above an MP3's player gives an estimated length as plain fact, and the card's "data rate" is the same guess
- Severity: S3 wrong output
- Domain: viewers (media)
- Where: packages/core/src/viewer/media.ts:93-105 (`mediaLine`), media.ts:200 (data rate row)
- Repro: open an MP3 with no Xing/frame count so the shell reports `durationFrom: 'bitrate'` (probe builds the facts directly)
- Expected: the line above the player says the length is about so much, as the card's row does ("an estimate"); a data rate worked back from the estimate is not offered as measured
- Actual: the line says "3 min 20 s" with no hedge, while the card row says "from its bit rate and size: an estimate"; the "data rate" row then returns the bit rate that produced the estimate ("128 kbit/s over the whole file"), so a measurement is claimed that is the assumption
- Evidence: probe probes/CRD/words.mjs (last two outputs in words.out); `mediaLine` never reads `durationFrom`, and the data-rate row is built whenever `duration > 0`
- Confidence: high
- Found by: catcher CRD, 2026-12-19

### CRD-03 · A PDF's date field with an impossible day or time is printed as a date ("99 Feb 2025", "24:60 UTC", "UTC+25:00")
- Severity: S3 wrong output
- Domain: viewers (pdf)
- Where: packages/core/src/viewer/pdf.ts:176-187 (`pdfDateWords`)
- Repro: a PDF whose CreationDate is D:20250299, D:20251231246099Z or D:20250302180000+25'00'; open its Document card
- Expected: null (the card leaves out a field that is not a date, as the doc comment says), or at least not a day 99
- Actual: only the month is range checked; "99 Feb 2025", "31 Dec 2025, 24:60 UTC", "2 Mar 2025, 18:00 UTC+25:00" are shown as the file's own date
- Evidence: probe probes/CRD/words.mjs, words.out
- Confidence: high
- Found by: catcher CRD, 2026-12-19

### CRD-04 · A lone .gz's card says "N unpacked" from the last four bytes, wrong for files over 4 GiB, joined members, padding and cut downloads
- Severity: S2 wrong output
- Domain: archive (lone gz)
- Where: apps/desktop/src-tauri/src/archive/mod.rs:718-722 (`single_entry`), packages/core/src/viewer/archive-read.ts:1047 (`singleEntry`), apps/desktop/src/viewers/archive-lede.ts:35
- Repro: probes/CRD/gz.mjs builds a gz of a 100,000 B text and lists it four ways. In the app: open a .gz of a 5 GiB file, a `cat a.gz b.gz` file, a gz with zero padding after it, or a gz cut short in download
- Expected: the card says the unpacked size is not said (as it already does for bz2 and xz), or a size it can stand behind
- Actual: the card states "<size> in the file, <size> unpacked": 1.0 GiB for a 5 GiB+7 file (ISIZE mod 2^32), 1 B for two joined members, 0 B with padding, 3.47 GiB for a download cut 30 bytes short (the last four bytes of the stream read as a size). The Rust code's own comment in `read_single` says "A gzip ISIZE wraps at 4 GB ... no declared size is quoted", but the listing quotes it. A real over-4 GiB file also shows a smaller size than the 16 MiB entry cap is compared with elsewhere, so the cap message and the lede disagree.
- Evidence: probe output probes/CRD/gz.out (browser/core reader; the Rust path reads the same four bytes, mod.rs:716-722 by reading)
- Confidence: high
- Found by: catcher CRD, 2026-12-19

### REN-01 · On Windows one file opened under two spellings of its path gets two lines in Recent, and Pin pins it twice
- Severity: S3 wrong result
- Domain: Recent and pins / Windows paths
- Where: apps/desktop/src/palette/session.ts:91 (`recordOpen` filters `item !== path`), :115 (`markRead` `includes`), :154-156 (`togglePin` `includes`), :104-108 and files/moved.ts:97-111 (`remapList` dedupes with an exact `Set`); the rule for "same file" is `sameFilePath` (core index-model/paths.ts:69), used by the registry and `remap`
- Repro: Windows; open C:\r\Notes.md from the palette, then open the same file as c:/r/notes.md (command line, drop, a link, Open dialog); open Recent; pin both lines. Also: another program renames C:/r/y.md to c:/r/X.md while C:/r/x.md is in Recent
- Expected: one line for one file (the document registry already treats the two spellings as one store); a second Pin unpins
- Actual: unit probe: after the two opens `mru` is ["c:/r/notes.md","C:/r/Notes.md"]; `togglePin` with the two spellings gives pinned ["C:/r/Notes.md","c:/r/notes.md"] (the second toggle pins again instead of unpinning); `remapList` of a rename onto another spelling of a listed path keeps both ["C:/r/x.md","c:/r/X.md"]. Readings, kind, trust and notes then also split by spelling
- Evidence: probes/REN/unit.mts, output probes/REN/unit.out (pure functions, node strip-types). How often two spellings meet in the real app (CLI vs index case) is not driven; the pure behaviour is
- Confidence: medium
- Found by: catcher REN, 2026-12-19

### REN-02 · A rename that only changes the case of a file's name (Windows) is not followed: the tab, Recent and the rest keep the old spelling
- Severity: S3 wrong result
- Domain: follow a renamed file / Windows
- Where: packages/core/src/position/watch-events.ts:24-37 (`classifyOne`: `follow` needs `!samePath(event.to, openPath)`, which is false for a case change, so the event falls to `reload`), against files/moved.ts:48-54 which says a case-only rename is a move like any other
- Repro: Windows; open C:/r/readme.md; rename it to README.md in Explorer (watch event renamed readme.md to README.md)
- Expected: the page follows to README.md; tab, title, Recent, pin, kind, trust, place and earlier copies filed under README.md (docs/using-marxy.md:32; moved.ts's case-only handling)
- Actual: effect is `reload`: the tab and title keep "readme.md" for the session and Recent/pins/readings are never re-spelled; `moved.ts`'s case-only branch (`remap`, `lands`, `sameSpelling`) has no caller for it. On a macOS path the same event does follow (probe: `{"action":"follow","path":"/r/A.md"}` against `{"action":"reload"}` for `C:/r/A.md`)
- Evidence: probes/REN/unit.out (effectForOpenDocument on both). A browser probe (probes/REN/case.out) showed the tab staying "a.md" but its "not on disk" is an artefact: the memory shell is case-sensitive. Real watcher event for a case change not driven
- Confidence: medium
- Found by: catcher REN, 2026-12-19

### REN-03 · Margin notes are looked up by exact spelling: the same file reached by another case on Windows shows none
- Severity: S2 data loss (quiet)
- Domain: notes / Windows paths
- Where: apps/desktop/src/notes/store.ts:115 (`notesFor` `notes.get(path)`), :121-123 (`setNotes`), :147-160 (`follow`); compare document/encoding.ts:46 which keys by `key(path)` (case-folded) for the same reason
- Repro: Windows; add a note in C:/r/Notes.md (notes.json keeps "C:/r/Notes.md"); restart, open the file as c:/r/notes.md (command line, drop, Open dialog)
- Expected: the note shows (same file; the encoding choice for the same two spellings does)
- Actual: `notesFor('c:/r/notes.md')` is empty (probe, case.out: notesLower 0 while notesA 1); a note added now is kept as a second, separate entry in notes.json
- Evidence: probes/REN/case.out (notesFor with another spelling), code reading for the cause. Whether the app ever opens the file under another spelling after a restart not driven
- Confidence: medium
- Found by: catcher REN, 2026-12-19

### REN-04 · A folder renamed by another program carries nothing: every file under it keeps its pin, Recent line, kind, trust and copies under the old folder name
- Severity: S2 broken feature
- Domain: follow a renamed folder
- Where: apps/desktop/src/pane/index.ts:128,182 (the only caller of `moved.move`, and it never passes `folder: true`), packages/core/src/position/watch-events.ts:24-37 (an event naming the folder does not match the open path under it: `ignore`), src-tauri/src/watch/mod.rs (the watch is the open file's own folder, non-recursive)
- Repro: open /r/dir/a.md, pin it, add it to Recent; rename /r/dir to /r/dir2 in the file manager
- Expected: docs/data-on-disk.md "a folder taking every path under it" and files/moved.ts ("A folder moves every path under it"): a.md's pin, line, kind, trust, place and copies move to /r/dir2/a.md
- Actual: nothing in the app says a folder moved. For the open file the folder rename reads as `ignore` (probe: effect for renamed /r/dir to /r/dir2 on /r/dir/a.md is `{"action":"ignore"}`), or at best the file's watch sees it vanish ("removed" notice); pin, Recent and everything else stay under /r/dir/. The `folder` branch of `moved.ts` is dead code outside tests until the file verbs call it
- Evidence: probes/REN/unit.out; grep of `moved.move(` shows no folder caller. Real-window watch behaviour on a deleted watched folder not driven (code reading for that half)
- Confidence: medium
- Found by: catcher REN, 2026-12-19

### IME-01 · Cancelling an IME composition with Escape in a margin note throws away the whole note being written
- Severity: S2 data loss
- Domain: notes, text input
- Where: apps/desktop/src/notes/margin.ts:87-96 (the textarea's keydown: `Escape` runs `finish(false)`, no `isComposing` or keyCode 229 test); same lack for Ctrl/Cmd+Enter at :92
- Repro: open a Markdown file, put the cursor on a part, press `n`, type a note through an IME (Japanese, Chinese, Korean), press Escape to cancel the candidate being composed
- Expected: the Escape belongs to the IME and only cancels the composition; the note stays open with what was typed
- Actual: the note box closes and the draft is dropped (`finish(false)` never keeps it), so a long note is lost by a key the reader pressed at the IME
- Evidence: probe probes/IME/ime-margin-transform.test.mjs (output ime-margin-transform.out): after typing "half typed note", a synthetic `{key:'Escape', isComposing:true}` on `.marxy-mnote-field` leaves no field and no note box. A real IME was not driven. Same cause as HKY-04, a different place (HKY-04 did not list it)
- Confidence: medium
- Found by: catcher IME, 2026-12-19

### IME-02 · In the transform sheet, the Enter that confirms an IME candidate adds a transform step, and Escape closes the picker or the sheet
- Severity: S2 wrong result
- Domain: transform sheet, text input
- Where: apps/desktop/src/transform/sheet.ts:575-600 (`onKeyDown`: Escape at :575, picker Enter at :595, no `isComposing` or keyCode 229 test); the filter input is built at :428-455
- Repro: open any transform from the Line (Mod+/ then a transform); "Add another step"; type in the filter through an IME; press Enter to confirm the candidate
- Expected: the key belongs to the IME; the filter text is only a search
- Actual: Enter adds the highlighted transform to the chain at once (the result changes and the picker closes), before the reader has finished typing the name; Escape that cancels the composition closes the picker, and with the picker closed closes the whole sheet
- Evidence: probe probes/IME/ime-margin-transform.test.mjs (output ime-margin-transform.out): with "upp" in the filter, a synthetic `{key:'Enter', isComposing:true}` takes steps from [Sort lines] to [Sort lines, UPPERCASE]; `{key:'Escape', isComposing:true}` in the picker closes it. The sheet-closing Escape is code reading (:575-580). A real IME was not driven
- Confidence: medium
- Found by: catcher IME, 2026-12-19

### IME-03 · In the Studio, an IME's Escape closes the Studio or ends Fit, and its Enter keeps the Fit look
- Severity: S3 wrong result
- Domain: studio, text input
- Where: apps/desktop/src/studio/studio.ts:564-573 (root keydown: any Escape that reaches the root runs `escape()`, closing the Studio or Compare); apps/desktop/src/studio/fit.ts:364-373 (key owner: Escape runs `end()`, Enter runs `keep()` even when the target is the "A name for the look" input at fit.ts:242); apps/desktop/src/studio/tab-colours.ts:115 (Enter in the hex field runs the change)
- Repro: open the Studio; in a field that does not stop Escape itself (a colour's hex field, the Fit summary's name field) compose through an IME; press Escape to cancel or Enter to confirm a candidate
- Expected: the key belongs to the IME
- Actual: Escape leaves Fit without keeping it, or closes the Studio; Enter in the Fit name field keeps the look under the half-typed name ("By eye" plus what was confirmed)
- Evidence: code reading only: the handlers read `e.key` with no `isComposing` or keyCode 229 test; the Fit summary was not driven here. Adds to HKY-04 (which named studio.ts:365 and tab-adapts.ts but not these)
- Confidence: low
- Found by: catcher IME, 2026-12-19

### IME-04 · The Enter that confirms an IME candidate in the hex, PDF page and database "go to" boxes acts as the go-to
- Severity: S3 wrong result
- Domain: viewers, text input
- Where: apps/desktop/src/viewers/hex.ts:297-298, apps/desktop/src/viewers/pdf.ts:419-425, apps/desktop/src/viewers/sqlite.ts:374-376 (each `keydown` returns only for non-Enter keys; no `isComposing` or keyCode 229 test)
- Repro: open a PDF (or a database table, or a file in Hex); in "Page number" / "Go to a row" / the offset box type digits through an IME with full-width forms (Japanese, Chinese), press Enter to confirm the candidate
- Expected: the Enter belongs to the IME; the jump waits for a second Enter
- Actual: the box is read at once: a refused-row or "No byte at ..." notice appears for a half-made entry (hex, database); in the PDF box `page?.stage.focus()` runs on any Enter, so focus leaves the field in the middle of typing and the next keys go to the page, where bare keys are commands
- Evidence: code reading only (the three handlers quoted above); no probe, so confidence is medium at most. Same cause as HKY-04 at sites it did not name
- Confidence: medium
- Found by: catcher IME, 2026-12-19

### IME-05 · Fields guarded only by `isComposing` still act on the confirming Enter in a macOS (WebKit) window
- Severity: S3 wrong result
- Domain: keys, text input
- Where: apps/desktop/src/left/frame.ts:609 (`e.isComposing` only; the left drawer's fields run `enterOf`: a Places rename, a note edit in the Notes panel, a filter); apps/desktop/src/explorer/goto.ts:149; apps/desktop/src/explorer/page.ts:802; apps/desktop/src/kits/context-side.ts:225; apps/desktop/src/viewers/keys.ts:11
- Repro: macOS: in the drawer's Places rename field (or the Notes panel's note field) compose through an IME and press Enter to confirm the candidate
- Expected: that Enter is the IME's, as the palette says it is
- Actual: WebKit sends the confirming Enter after `compositionend`, as key Enter with keyCode 229 and `isComposing` false (the comment at palette/view.ts:1828 says so), so the guard passes and the rename or note is committed with the first candidate
- Evidence: code reading plus that comment; only palette/view.ts:1829 tests `keyCode === 229`. A real WebKit IME was not driven. Adds to HKY-04 ("`isComposing` alone would not catch either"): these are the sites that already have the guard and so were not listed
- Confidence: medium
- Found by: catcher IME, 2026-12-19

### CRD-05 · A valid empty .tar (two zero blocks, what `tar cf x.tar -T /dev/null` writes) is called "not an archive the app can list"
- Severity: S3 wrong output
- Domain: archive (tar detection)
- Where: apps/desktop/src-tauri/src/archive/mod.rs:451-456 (`looks_like_tar`), packages/core/src/viewer/archive-read.ts (`looksLikeTar`)
- Repro: probes/CRD/cards.mjs plants /demo/empty.tar = 1,024 zero bytes (GNU tar writes 10,240); open it
- Expected: "A tar archive with nothing in it" (the lede's own words for an empty archive, archive-lede.ts:30)
- Actual: card "An archive the app cannot list: Its bytes are not an archive the app can list", kind "from its name". Detection needs `ustar` at 257 or a matching v7 checksum, and a zero block has neither, so the one tar that has no header at all is refused as damaged-or-not-a-tar
- Evidence: probe probes/CRD/cards.out (browser build); Rust path by reading the same test
- Confidence: medium
- Found by: catcher CRD, 2026-12-19

### CRD-06 · A tar holding only a folder says "0 files, all inside d/" and a "To scale by what each thing unpacks to" caption over an empty list
- Severity: S3 wrong output
- Domain: archive (card)
- Where: apps/desktop/src/viewers/archive-lede.ts:44-50, packages/core/src/viewer/archive.ts (`lede.wrap`)
- Repro: probes/CRD/tar.mjs plants /demo/zerosize.tar (one directory entry `d/`); open it
- Expected: the folder is named as a folder ("1 folder, no files"), no "all inside" for nothing, no scale caption
- Actual: "A tar archive: 0 files, all inside d/. 1.5 KB in the file, 0 bytes unpacked." and the scale caption sits over an empty NAME / READS AS / SIZE table
- Evidence: probe probes/CRD/tar.out
- Confidence: high
- Found by: catcher CRD, 2026-12-19

### CRD-07 · A tar cut short still gives a total "N unpacked", and the damage is explained in the crate's words
- Severity: S3 wrong output
- Domain: archive (card)
- Where: apps/desktop/src/viewers/archive-lede.ts:48-51, packages/core/src/viewer/archive-read.ts:867-871 (`truncated`) and the Rust tar listing's damage text
- Repro: probes/CRD/tar.mjs: /demo/cut2.tar = one 5-byte entry then 100 bytes of junk (a download cut mid-header)
- Expected: when the listing says it stopped, the lede does not total what it did not reach ("at least 5 bytes unpacked"), and the reason is in the app's words
- Actual: "A tar archive: 1 file. 1.1 KB in the file, 5 bytes unpacked." beside "The listing stopped at a damaged part: failed to read entire block." (the `tar` crate's message, shown as is). Same kind as VCD-01 but for a listing that stopped, not an unsaid size
- Evidence: probe probes/CRD/tar.out
- Confidence: high
- Found by: catcher CRD, 2026-12-19

### CRD-08 · A media file whose facts could not be read says "Its container is not one the app reads"
- Severity: S3 wrong output
- Domain: viewers (media)
- Where: apps/desktop/src/viewers/media.ts:105-106 (`mediaFactsFor` turns every rejection into null), media.ts:420 and :510 (the sentences)
- Repro: real window: open an audio or video file the shell cannot read in full (a permission or sharing error, a file that vanished, a short read inside a header such as an AIFF whose COMM chunk is cut); `media_facts` rejects (`read_at`'s io error maps to ShellError)
- Expected: the card says the facts could not be read, and why
- Actual: `.catch(() => null)` makes it the same as a container with no reader, so the card states "Its container is not one the app reads, and this system has no decoder for it" and the Media card "Its container is not one the app reads". Also seen in the browser build for an MP3 with an ID3 header and no frames and for 64 zero bytes named .mp4 (probes/CRD/cards2.out): the container claim is made with no container found
- Evidence: code reading plus probes/CRD/cards.out, cards2.out for the null path; the rejection path not driven (needs the real shell)
- Confidence: medium
- Found by: catcher CRD, 2026-12-19

### CRD-09 · A font the webview refuses reads "Invalid font data in ArrayBuffer.." and a header-only TrueType is listed as "TrueType", "ITS TABLES0"
- Severity: S3 wrong output
- Domain: viewers (font)
- Where: apps/desktop/src/viewers/font.ts:520, packages/core/src/viewer/font.ts:122-125 (`unitsWords` prints "not said to the em")
- Repro: probes/CRD/cards.mjs: /demo/stub.ttf (sfnt header, zero tables) and /demo/fake.woff2 (wOF2 then zeros)
- Expected: one full stop; a font with no tables is not called a TrueType font; the tables section is not shown for nothing
- Actual: "The webview would not draw this face: Invalid font data in ArrayBuffer.. Metadata lists its tables, and Source has the bytes." (reason already ends in a stop); the head says "TrueType" / "WOFF2" from magic alone for files with no readable table, and the section reads "ITS TABLES0, from the file's own table directory" over an empty table. Related: a face whose head has unitsPerEm 0 prints "not said to the em"
- Evidence: probe probes/CRD/cards.out; unitsWords by reading
- Confidence: high
- Found by: catcher CRD, 2026-12-19

### CRD-10 · A .gz that is only a gzip header followed by junk states a 112 MB unpacked size, then says the archive is damaged
- Severity: S3 wrong output
- Domain: archive (lone gz)
- Where: apps/desktop/src/viewers/archive-lede.ts:35; mod.rs:716-722 (same cause as CRD-04)
- Repro: probes/CRD/cards.mjs: /demo/fake.gz = 1f 8b 08 00 then 40 bytes of 0x07
- Expected: no size; the card says the stream cannot be read
- Actual: "A gzip stream of one file: fake. 44 bytes in the file, 112.4 MB unpacked." with "fake could not be read: the archive is damaged." below. Adds to CRD-04
- Evidence: probe probes/CRD/cards.out
- Confidence: high
- Found by: catcher CRD, 2026-12-19
