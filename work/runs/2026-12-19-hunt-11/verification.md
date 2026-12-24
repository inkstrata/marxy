# Verification

Append-only. Write through .claude/skills/bug-catch/finding.mjs.

### FMN-01 verdict
- Verdict: CONFIRMED
- Proof: probes/FMN/fmn-0145.verify.mjs (output fmn-0145.verify.out): readings.json seeded with a Shift_JIS choice for /r/a.md; after the rename to /r/b.md the choice and readings.json still sit under /r/a.md and b.md reads as "guessed". pane/index.ts:226-229 registers only place, kind, trust and earlier copies; files/moved.ts:1-3 names "the encoding chosen" and "the notes" as path-keyed state that follows
- Severity: S3 (agrees)
- Fix hint: register a holder for the encoding, bytes, source, colour, alone and part choices in render/readings-file.ts; test: rename an open file with a stored encoding choice and check the page and readings.json
- Checked by: verifier fmn, 2026-12-19

### FMN-02 verdict
- Verdict: NOT-REPRODUCED
- Proof: the batch cannot occur in the app. The only source of batches is watch/mod.rs `diff` of two snapshots: Removed needs the path absent from next, Created needs it absent from prev, so one path never gets both; a delete-then-create that lands in one scan is Renamed (path, no `to`) or Modified, which classifies as reload (watch-events.ts:31). Port run: probes/FMN/fmn-0203.verify.mjs, output fmn-0203.verify.out. A scan that falls between the two steps gives two batches, and the second (created) reloads. The catcher's batch exists only in the memory shell
- Severity: S3 at most (agrees it is not S2); live-reload `gone` not reading disk is still a thin spot
- Fix hint: optional hardening: on `gone`, stat the path before saying removed; no repair needed for the stated repro
- Checked by: verifier fmn, 2026-12-19

### FMN-03 verdict
- Verdict: NOT-REPRODUCED
- Proof: same as FMN-02. `mv a a.bak; cp new a` seen in one scan gives {created a.bak, renamed a (no to)} (probes/FMN/fmn-0203.verify.out), because `diff` pairs a rename only for a path missing from the next snapshot; `a` is present, so the tab reloads at a. The rename-then-create pair needs the memory shell's hand-made batch. If a scan falls between the steps, following the backup is right at that moment
- Severity: S3 at most (was S2)
- Fix hint: none for the stated repro
- Checked by: verifier fmn, 2026-12-19

### FMN-04 verdict
- Verdict: CONFIRMED
- Proof: probes/FMN/fmn-0145.verify.mjs, 2 of 2 runs, three tabs, b.md pinned: after b.md renamed to c.md while behind, tabs, pin and Recent still say b.md, and opening b.md shows no file; live-reload.ts:333-336 returns for a store with no view before `follow`/`pathMoved`. Docs say the page follows a rename (using-marxy.md:32). Real-window watch of a background store not driven
- Severity: S2 (agrees)
- Fix hint: in handleDocumentWatch, run `pathMoved` and retarget the store for `follow` even with no view; test: rename a background tab's file and check tab, pin, Recent
- Checked by: verifier fmn, 2026-12-19

### FMN-05 verdict
- Verdict: CONFIRMED
- Proof: probes/FMN/fmn-0145.verify.mjs: a note on /r/a.md, then another program renames it to /r/c.md; notesFor(a)=1, notesFor(c)=0, page shows no note. files/moved.ts:1-3 lists "the notes" as state that follows, and no holder is registered (pane/index.ts:226-229). Data is kept under the old name, not lost, so S2 not S1
- Severity: S2 (was S2 data loss; kept notes are recoverable by renaming back)
- Fix hint: register a notes holder calling notes/store.ts follow(path, movedFrom) in moved; test as the probe
- Checked by: verifier fmn, 2026-12-19

### FMN-06 verdict
- Verdict: CONFIRMED
- Proof: probes/FMN/fmn-06.verify.mjs drives the real Places drawer (tick five rows, menu "5 files", Open all), 2 of 2 runs: tabs are only /r/z.md and /r/a.md (output fmn-06.verify.out). menu.ts:227-228 fires six unawaited opens; open.ts:319-356 gives up all but the newest. docs/architecture.md:258 describes "newest wins" but nothing says Open all keeps only one
- Severity: S2 (agrees)
- Fix hint: make FileEnv.open return the promise and have Open all await each in order; test: tick five files, Open all, expect five tabs
- Checked by: verifier fmn, 2026-12-19

### FMN-07 verdict
- Verdict: DUPLICATE of FMN-06
- Proof: same bug, same lines; its "awaited gives five tabs" control only restates the cause of FMN-06
- Severity: S2 (agrees)
- Checked by: verifier fmn, 2026-12-19

### HKY-01 verdict
- Verdict: CONFIRMED
- Proof: probes/HKY/hky.verify.mjs (output hky.verify.out): five edits; one Transforms-row `u` press (repeat false) undid one, three more keydowns with repeat true undid three more, leaving one edit. Cause is on this commit: left/frame.ts `onKey` (:608-704) has no `mayAct` or `e.repeat` test, and `u` is not in docs/keys.md's repeating list for rows (docs/keys.md:26 says a held key runs its command once). No duplicate in work/todo.md (B174's mayAct covers the pages, not the drawer) or other axes
- Severity: S2 (agrees)
- Fix hint: `if (!mayAct(e, { repeats: <cursor moves> })) ` in left/frame.ts onKey before verbs run (j/k/h/l/arrows repeat; verbs and Enter/Space do not); test: browser test with repeat:true keydowns on a Transforms row. Also add named-handler detection to check-listeners
- Checked by: verifier hky, 2026-12-19

### HKY-02 verdict
- Verdict: CONFIRMED
- Proof: probes/HKY/hky-kits.verify.mjs (output hky-kits.verify.out): Links on the rail; one Space press takes it off; one repeat Space event puts it back, but at the end of its group (after Export and Versions, was after Search). Code: frame/branches/kits.ts onKey (:286-352) has no mayAct. Not in todo or other findings
- Severity: S3 (agrees)
- Fix hint: mayAct(e) at the top of kits.ts onKey for everything but j/k/arrows; browser test with repeat:true on Space and `s`
- Checked by: verifier hky, 2026-12-19

### HKY-03 verdict
- Verdict: CONFIRMED
- Proof: probes/HKY/hky.verify.mjs (output hky.verify.out): six pieces in the tray, Notes panel on a piece row; one `d` press leaves 5, three repeat:true events leave 2. Reach: Notes is the proposal `notes`, off by default (docs/using-marxy.md:410, :547), so a reader reaches it only by switching it on in Kits with `s` (or config), then Alt+9; once on, the held key is plain. It is the same missing guard as HKY-01 (left/frame.ts onKey) acting on notes.ts:221 `dropPiece`, a second copy of the verb that #1071 guarded in tray/page.ts:137; the Tray page is safe, the panel is not. Pieces are not on disk, so no undo. Not a separate cause: one fix in frame.ts repairs it
- Severity: S2 (agrees; reach is narrow, so lower in practice)
- Fix hint: same fix as HKY-01; add a Notes-panel case (six pieces, repeat d, one removed)
- Checked by: verifier hky, 2026-12-19

### HKY-04 verdict
- Verdict: CONFIRMED
- Proof: probes/HKY/hky.verify.mjs (output hky.verify.out): with 3 matches, a synthetic Enter with isComposing moved 1 of 3 to 2 of 3, Enter keyCode 229 to 3 of 3, Escape with isComposing closed Find. Code: find/view.ts onKey (:705-724) tests neither. Synthetic events only; a real IME was not driven (the other sites remain code reading). Not in todo or other findings
- Severity: S3 (was S2; Find's step and close are reversible, the Studio theme-name save is the worse site, unchecked)
- Fix hint: one shared `composing(e)` (isComposing or keyCode 229) in keys/event.ts, asked by each field handler; test with synthetic composing events per site
- Checked by: verifier hky, 2026-12-19

### VCD-01 verdict
- Verdict: CONFIRMED
- Proof: probes/VCD/zip.verify.mjs (zip of a.txt 5,000 B, c.png 3,000 B, b.txt with size 0xFFFFFFFF): lede reads "14.9 KB in the file, 7.8 KB unpacked" while the b.txt row says "not said" (output in probes/VCD/zip.verify.out). Code: archive-lede.ts:46 and archive-cards.ts:73-77 test only `unknownSize && unpacked === 0`. No duplicate found in other findings or work/todo.md (F98/F60 only name the lede words, not this).
- Severity: S3 (agrees)
- Fix hint: when `sums.unknownSize` is true and unpacked > 0, say "at least X" in the lede and card, and drop the ratio; test: open the planted zip, check the lede text.
- Checked by: verifier vcd, 2026-12-19

### VCD-02 verdict
- Verdict: CONFIRMED
- Proof: probes/VCD/card.verify.mjs, output card.verify.out: a non-RTF v.rtf and a bad v.crt open with kicker "A RICH TEXT DOCUMENT / A CERTIFICATE THE APP CANNOT READ" and verdict line "Unknown kind · from its name"; v.pdf reads "PDF · from its first bytes". Code: file.ts:108 returns 'Unknown kind' for any row whose kind is not binary (rtf, certificate are text rows) before rowVerdict. No doc says this is meant (file-kinds.md:268 gives "Unknown kind" only for a file nothing names).
- Severity: S3 (agrees)
- Fix hint: in verdictWords, for TEXT_ROWS ids (file.ts:119) use the kinds-table words (rowVerdict) before the 'Unknown kind' fallback; test on the card text for a bad .rtf and .crt.
- Checked by: verifier vcd, 2026-12-19

### VCD-03 verdict
- Verdict: CONFIRMED
- Proof: probes/VCD/zip.verify.mjs, drawn in the browser build (Outline panel, Alt+3, Archive card): zip of 15 files over 12 reading groups; "other kinds" 3.5 KB has fill width 189% (510 px) in a 270 px bar and is clipped to a full bar, equal to the top kind whose bytes are about half of it (output in zip.verify.out). Needs more than 8 groups to show.
- Severity: S3 (agrees)
- Fix hint: in archive-cards.ts the share of the folded row should use the largest of all rows as top, or cap share at 1 and compute top over the sorted-plus-folded list; test on the bar widths of a zip with 10+ groups.
- Checked by: verifier vcd, 2026-12-19

### GEO-01 verdict
- Verdict: CONFIRMED
- Proof: probes/GEO/geo-back.verify.mjs (a trimmed copy of the catcher's scenario, run as a test) reproduced 1 of 1 runs: P331 on the reading line before leaving, P328 after Alt+Left once an outside edit had inserted a paragraph above while the file was away (output in probes/GEO/geo-back.verify.out). Code reading: the stored place is a byte offset, `byteOfLanding` (rendered-view.ts:158) applies it to the new bytes with no mapping. No doc in docs/ says what place Back gives after an on-disk change while away; using-marxy.md:28-31 and data-on-disk.md:53 only say the page opens at the stored place and keeps it on reload of a shown file, so not BY-DESIGN. Not in work/todo.md or other findings.
- Severity: S3 (agrees)
- Fix hint: keep a text anchor or a stamp with the stored place, or say the place moved; start in rendered-view.ts landOn. A test would edit the file on disk while away, press Back, and check the reading-line block.
- Checked by: verifier geo, 2026-12-19

### REN-01 verdict
- Verdict: PLAUSIBLE
- Proof: probes/REN/pure.verify.mjs is pure.verify.mts, output pure.verify.out: recordOpen of C:\r\Notes.md then c:/r/notes.md gives two MRU lines though sameFilePath is true; togglePin with two spellings pins twice (also C:/r/Notes.md vs C:/R/NOTES.md). Code at session.ts:91,115,154 compares exactly. Whether a real session meets two spellings of one file needs the Windows window (CLI arg vs dialog/index case)
- Severity: S3 (agrees)
- Fix hint: compare with sameFilePath in recordOpen, markRead, togglePin and remapList's Set; test on session.ts pure functions
- Checked by: verifier ren, 2026-12-19

### REN-02 verdict
- Verdict: PLAUSIBLE
- Proof: pure.verify.out: effectForOpenDocument for C:/r/readme.md to C:/r/README.md returns reload (watch-events.ts:25 needs !samePath(to, open)), while remap() for the same move gives C:/r/README.md, so moved.ts's case-only branch is written for it but never reached. Needs the real Windows watcher to confirm it emits a renamed event with both names for a case change
- Severity: S3 (agrees)
- Fix hint: in classifyOne follow when to differs from openPath by spelling (normalizePath compare) even if samePath; test in watch-events tests with Windows paths
- Checked by: verifier ren, 2026-12-19

### REN-03 verdict
- Verdict: PLAUSIBLE
- Proof: code reading, store.ts:115 notes.get(path) and :160 are exact-key Maps while encoding.ts:27 keys by fileKey; catcher's case.out shows notesFor with another spelling empty. Not a duplicate of FMN-05: that is a rename not carrying notes; this is case-folding lookup with no rename. Same-spelling-after-restart needs the real Windows app
- Severity: S2 (was S2 data loss quiet; reads as S3 since notes are not lost, only hidden)
- Fix hint: key notes.json lookups by fileKey (keep stored spelling); test notesFor with a second spelling
- Checked by: verifier ren, 2026-12-19

### REN-04 verdict
- Verdict: PLAUSIBLE
- Proof: pure.verify.out: a folder rename event gives ignore for the open file under it, yet moveInSession with folder:true would move pin and Recent to C:/r/dir2/a.md. pane/index.ts:128,182 is the only moved.move caller and passes no folder. docs/data-on-disk.md:64 says a folder takes every path under it, but that sits with the planned file verbs (todo R29). A real external folder rename needs the Windows/macOS window; the file's own watch likely reports removed
- Severity: S3 (was S2; no data lost, entries stay under the old name)
- Fix hint: needs a watcher on the folder or the file verbs (R29) to call move with folder:true; test through moved.move
- Checked by: verifier ren, 2026-12-19

### IME-01 verdict
- Verdict: CONFIRMED
- Proof: probes/IME/ime.verify.mjs (output ime.verify.out): after typing a draft, a synthetic keydown Escape with isComposing:true, and one with keyCode 229, each close the note field; pressing n again opens an empty field (value ""), so the draft is gone (margin.ts:130-137 `finish(false)` never calls keepNote). No doc in docs/ speaks of IME or of Escape in a note; the placeholder's "Escape leaves it" covers a plain Escape, not one that belongs to the IME, so the loss is not sanctioned. Not named by HKY-04. Synthetic events only; a real IME was not driven
- Severity: S2 data loss (agrees)
- Fix hint: in margin.ts:87 return early when `e.isComposing || e.keyCode === 229`, as palette/view.ts:1828 does; ideally one shared helper for the guard
- Checked by: verifier ime, 2026-12-19

### IME-02 verdict
- Verdict: CONFIRMED
- Proof: probes/IME/ime.verify.mjs (output ime.verify.out): with "upp" in the picker filter, a keydown Enter with keyCode 229 (the WebKit shape, isComposing false) takes steps from [Sort lines] to [Sort lines, UPPERCASE]; composing Escapes sent to the filter and then the sheet leave the sheet closed. sheet.ts:575-600 has no composition test. Not named by HKY-04. Synthetic events only
- Severity: S2 (agrees)
- Fix hint: early return in transform/sheet.ts `onKeyDown` for isComposing or keyCode 229
- Checked by: verifier ime, 2026-12-19

### IME-03 verdict
- Verdict: PLAUSIBLE
- Proof: code reading confirms studio.ts:564-573 (root Escape runs escape()), fit.ts:364-373 (Escape ends Fit, Enter keeps via keyOwner, name input at :242 stops nothing) and tab-colours.ts:115 (Enter in hex) have no isComposing or 229 test, on this commit. The Studio was not driven; driving needs the Studio open, Fit run to its summary, and a composing Escape/Enter on the name field. Different lines from HKY-04's studio.ts:365, so not a duplicate
- Severity: S3 (agrees)
- Fix hint: guard in the Studio's root keydown and in fit's keyOwner
- Checked by: verifier ime, 2026-12-19

### IME-04 verdict
- Verdict: CONFIRMED
- Proof: probes/IME/ime.verify.mjs (output ime.verify.out), hex box on a 4 KB .bin: typing "0x" and a keydown Enter with isComposing:true shows the notice "No byte at 0x: the file has 4,096 bytes." (hex.ts:297-304). The PDF (pdf.ts:419-425) and database (sqlite.ts:374-376) boxes have the identical unguarded `e.key !== 'Enter'` shape, read but not driven (needs a PDF and a database in the browser build). Sites not named by HKY-04, so not a duplicate
- Severity: S3 (agrees)
- Fix hint: return on isComposing or keyCode 229 in the three handlers
- Checked by: verifier ime, 2026-12-19

### IME-05 verdict
- Verdict: PLAUSIBLE
- Proof: code reading: left/frame.ts:609, explorer/goto.ts:149, explorer/page.ts:802, kits/context-side.ts:225 and viewers/keys.ts:11 test isComposing only, while palette/view.ts:1828-1829 says WebKit sends the confirming keydown with keyCode 229 and isComposing false and tests both. Needs a real WebKit IME on macOS to see it; a synthetic keyCode 229 Enter would prove only that the guard is absent. HKY-04 named none of these as missing the guard (it cites goto.ts as correct), so not a duplicate, though its Actual line states the general WebKit point
- Severity: S3 (agrees)
- Fix hint: one shared composing-key test (isComposing || keyCode 229) used by all of these and the palette
- Checked by: verifier ime, 2026-12-19

### CRD-01 verdict
- Verdict: CONFIRMED
- Proof: probes/CRD/all.verify.mjs sweeps 60 s to 25 h at 0.1 s steps: 7,495 inputs give "N min 60 s" or "N h 60 min" (first 119.6 -> "1 min 60 s"; output in probes/CRD/all.verify.out). media.ts:69 and :72 floor then round. Not in todo (F98 and B158 do not cover it).
- Severity: S3 (agrees)
- Fix hint: round the total to whole seconds (or minutes) first, then split; add a sweep test to media tests.
- Checked by: verifier crd-a, 2026-12-19

### CRD-02 verdict
- Verdict: CONFIRMED
- Proof: probes/CRD/all.verify.mjs: with durationFrom 'bitrate' the line reads "... · 3 min 20 s" unhedged while the card's length row says "an estimate" and the data rate row prints "128 kbit/s", the very rate assumed (media.ts:94, :175; mediaLine never reads durationFrom). Output in probes/CRD/all.verify.out. Not in todo; F98 rewrites the media line but does not cover this.
- Severity: S3 (agrees)
- Fix hint: skip the data rate row when durationFrom is 'bitrate'; say "about" in mediaLine for it.
- Checked by: verifier crd-a, 2026-12-19

### CRD-03 verdict
- Verdict: CONFIRMED
- Proof: probes/CRD/all.verify.mjs: D:20250299 -> "99 Feb 2025", D:20250230 -> "30 Feb 2025" (also never a valid day), "24:60 UTC", "UTC+25:00" (pdf.ts pdfDateWords checks only the month). Output in probes/CRD/all.verify.out.
- Severity: S3 (agrees)
- Fix hint: range-check day against the month, hour <24, minute/second <60, offset hours <24 and minutes <60; return null otherwise.
- Checked by: verifier crd-a, 2026-12-19

### CRD-04 verdict
- Verdict: CONFIRMED
- Proof: probes/CRD/all.verify.mjs lists a 100,000 B gz: a 5 GiB+7 trailer lists 1,073,741,831; joined members list 5; zero padding lists 0; a gz cut 10 B short lists 2,102,744,405 (output in probes/CRD/all.verify.out). archive-lede.ts:33 prints that as "<size> unpacked" for any non-null size. Rust single_entry (mod.rs:718-722) reads the same last four bytes, by reading; Rust's own comment at mod.rs:775 says an ISIZE wraps and is not quoted. Not VCD-01 (that is entries with no size).
- Severity: S2 (agrees; a plain wrong figure, not data loss)
- Fix hint: single_entry and archive-read.ts:1047 return size null for gz (as for bz2/xz), or only when ISIZE is checked against a full inflate under the cap; test: the four cases above in a core archive test.
- Checked by: verifier crd-a, 2026-12-19

### CRD-05 verdict
- Verdict: CONFIRMED
- Proof: probes/CRD/all.verify.mjs feeds the real 10,240 B output of `tar cf - -T /dev/null` to listArchiveBytes: result null (not a tar); probes/CRD/cards.out shows the card "An archive the app cannot list". The Rust test mod.rs:1137 asserts a zero block is not a tar, so the refusal is pinned by a test, but no doc in docs/ calls it meant; the lede has words for an empty archive (archive-lede.ts:28) that this path can never reach.
- Severity: S3 (agrees)
- Fix hint: in looks_like_tar and looksLikeTar accept a block of 512 zeros only when the name ends .tar and the length is a multiple of 512 (or length >= 1024 all zero); a lone zero-filled file stays unlisted.
- Checked by: verifier crd-a, 2026-12-19

### CRD-06 verdict
- Verdict: CONFIRMED
- Proof: probes/CRD/crd-b.verify.mjs (output crd-b.verify.out): a tar of p/ and p/q/ gives "0 files, all inside p/q/. 2 KB in the file, 0 bytes unpacked." with the scale caption over an empty table. archive-lede.ts:20 only short-cuts when there are no entries at all; `wrapOf` (archive.ts:210) follows folders down regardless of files. No doc in docs/ describes folder-only archives
- Severity: S3 (agrees)
- Fix hint: in drawLede treat files === 0 as its own sentence ("N folders, no files"); hide the scale caption when no entry has a size; test: open a tar of folders only
- Checked by: verifier crd-b, 2026-12-19

### CRD-07 verdict
- Verdict: CONFIRMED
- Proof: probes/CRD/crd-b.verify.mjs: a tar with two files then 200 junk bytes gives "2 files... 10 bytes unpacked" beside "The listing stopped at a damaged part: failed to read entire block." (that phrase is the tar crate's wording, tar.rs:370 `{e}`; archive-read.ts:751 copies it). drawLede (archive-lede.ts:44-51) ignores listing.truncated when it totals
- Severity: S3 (agrees)
- Fix hint: when listing.truncated, say "at least N unpacked"; map the crate's messages to the app's words in tar.rs and archive-read.ts:751
- Checked by: verifier crd-b, 2026-12-19

### CRD-08 verdict
- Verdict: PLAUSIBLE
- Proof: code reading: media.ts:106 `.catch(() => null)` merges a rejected media_facts (commands/media.rs:77-85 returns Err(ShellError::io) on a read failure, Ok(None) for no reader) with "no reader", and media.ts:420 and :510 then say "Its container is not one the app reads". The null path is seen in probes/CRD/cards2.out (an ID3-only MP3 gets the sentence). The rejection path needs the real shell with an unreadable or vanished media file
- Severity: S3 (agrees)
- Fix hint: keep the rejection apart from null in mediaFactsFor and say "could not be read: <reason>"; test with a memory shell whose mediaFacts rejects
- Checked by: verifier crd-b, 2026-12-19

### CRD-09 verdict
- Verdict: CONFIRMED
- Proof: probes/CRD/crd-b.verify.mjs: a 12-byte sfnt header with no tables shows "TrueType", "...Invalid font data in ArrayBuffer.. Metadata lists..." (font.ts:520 appends `${d.why}.` to a reason that already ends in a stop) and a tables section with count 0 over an empty table. The doubled stop depends on the webview's message; Chromium's ends in a stop. The "not said to the em" part was read only, not driven
- Severity: S3 (agrees)
- Fix hint: strip a trailing stop from d.why before adding one; hide tablesSection when the directory is empty; test: open a header-only ttf
- Checked by: verifier crd-b, 2026-12-19

### CRD-10 verdict
- Verdict: DUPLICATE of CRD-04
- Proof: same cause: `single_entry` (mod.rs:716-722) and `singleEntry` (archive-read.ts:1047) read the last four bytes as ISIZE without checking the stream. My probe probes/CRD/crd-b.verify.mjs (junk.gz, header then 60 bytes of 0x09) shows "144.6 MB unpacked" then "could not be read: the archive is damaged". CRD-04 already lists a cut download whose last four bytes are read as a size. docs/file-kinds.md says nothing about a lone gz's size. The extra "then says damaged" is the same fix: no size until the stream is read
- Severity: S3 (agrees)
- Fix hint: as CRD-04; also drop the size when the entry read fails
- Checked by: verifier crd-b, 2026-12-19
