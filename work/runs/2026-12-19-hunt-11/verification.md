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
