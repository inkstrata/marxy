# The designs against what has landed

Notes from a read-only survey of main at 801e18c7, 18 Dec 2026. The report above this folder cites them.

Nothing was edited, built or posted. Every claim is marked [read] or [inferred]. "Landed" means the work is on `main` and its row is gone from `work/todo.md` (inferred where no commit names the row).

**Checked afterwards (the report, section 1).** Orphan 12 is not one: the branch has six fix commits, and all six are on `main`. F89's worktree was no longer at `main`'s tip by the evening: a session was building it. B125, B126 and B128 are already removed on the plan's branch.

## A) Per report

- **2026-12-04-mods** (staged plan)
  - Stage 1 registry #874, stage 2 rail order #875, stage 5 Foot #877: LANDED [read: its section 11].
  - Stage 3 real pages: LANDED #896, #899, #904, #1005 [read].
  - Stage 4 Side rule: LANDED in part, #1050 and `kits/side.ts` [inferred]. Routing Changes, Compare, Read-beside and the archive entry through it has no row: ORPHAN.
  - Stage 6 Notes proof: LANDED #901.
  - Unruled: none. Section 12 says the narrow-window Changes page was never checked; no row.
- **2026-12-04-mod-pages**: hue test #896, tray and reply pages #904, folder page #1005 all LANDED [read]. `frame/app-page.ts` still exists, covered by ROW F52 [read].
- **2026-12-08-mods-next** (section 3 piece numbers)
  - 1: LANDED #875, #877.
  - 2: #896. 3: #899. 4: #901, #904. 5: #1005. 6: LANDED #1050 (partial, see above).
  - 7 (file beside the folder, in the Side): LANDED as the glance, #1054, #1056 [inferred].
  - 8 Settings as a page: ORPHAN. 9 transform result in the Side: ORPHAN.
  - History: LANDED #1022, #1035. Git spike: #1036 closed.
  - Binder, Commonplace, "your command in the Side", Kinds in Side/Foot: ORPHAN. F27 (workbook sheets in the Foot) is a ROW.
  - Read aloud: ROW P7 (Held). Backup: ROW R22 (owner). Git kit: ROW R27.
  - Decisions still unruled: "Beside the frame" (Binder, F27) and "Commonplace and Read aloud: wanted?" [read: section 7 boxes unticked]. Backup shape is R22.
- **2026-12-08-explorer**: the pieces are in the plan report below. Its decisions are ruled 10 Dec, but the boxes are still unticked [read]. Not designed, no row: a list view, a volume's free space, dragging a file out to another app.
- **2026-12-10-explorer-concepts**: all 11 decisions ruled [read].
  - Go in the Line, siblings in the Foot, Set beside: ROW F38 (Later).
  - Atlas as a kit: ROW R25. Atlas, Commander and Fleet are sketches only.
- **2026-12-10-explorer-plan**
  - F34 #911 and F37 #990: LANDED. F44 #998, F35 first slice #999, F45 #1005, F39 #1023, F46 #1027: LANDED.
  - F36 the glance: see orphan 12. F40 #1048. F41 #1052. F43 #1054. F42 #1049, but ROW F42 remains (stale, see B).
  - F35's rest: ROW. F38: ROW. F52: ROW. R25: ROW.
- **2026-12-10-pane-scroll**: B110 LANDED #992, #1028. An app page over the document was never checked; no row.
- **2026-12-09-git-spike**: History LANDED #1022, #1035. The choice between gix status and a guarded `git` for the Git kit has no row of its own; it is inside R27 [inferred].
- **2026-12-12-git-kit**: 12 pieces, none built.
  - Pieces 1 to 12 sit under ROW R27, which says rows come when it is ruled. All 7 decisions are unruled.
  - Piece 11 (a registry for the head's chips) may be partly there, since `frame/head-chips.ts` exists [inferred].
- **2026-12-12-look-kit**
  - 1 look-session #972, 2 look-preview #983, 3 side-panel #1050: LANDED.
  - 4 ROW F50 (L). 5 ROW F51. All decisions ruled (R26).
  - "it is a code" wording in `look.ts`: ORPHAN. Why the old panel of cards was retired: unknown, no row.
- **2026-12-13-margins**: F53 to F56 are gone from the tracker, via #1011 and #1012 [inferred]. RTL (F57) is LANDED as #1026. "Fill" is ruled "not now" and has no row.
- **2026-12-17-context-menu**
  - menu-owner #1058 (F86). menu-shape #1059 (F87). menu-panels #1065 (F88).
  - file-menu ROW F89 (a worktree exists at `main`'s tip, 0 commits ahead). menu-frame ROW F90. menu-fields ROW F91. menu-viewers ROW F92. menu-viewers-data ROW F93.
  - R29, the writing verbs: ROW. All decisions ruled (R32).
- **2026-12-17-html-pages**
  - Spike #1043 and srcdoc guard #1046: LANDED. Where-from #1057 (F77): LANDED.
  - ROW: F71, F72, F73, F74, F75, F76, F78, F79, F80, F81, F82, F83, F84, F85. All ruled (R30).
- **2026-12-17-keys-and-kits**
  - Kits #1037 (F63), kits-settings #1042 (F64), keymap #1051 (F65): LANDED.
  - ROW F66, F67, F68, F69, F70. The docs piece is folded into F64 and F67.
  - Not now: key sets. No rows, as ruled.
- **2026-12-17-owner-triage**
  - B171 and F61 #1038. F62 #1044. R28 #1047: LANDED.
  - ROW: B172, F58, F59, F60, R29.
- **2026-12-17-run-spike**: all consequences sit in ROW F71, F73, F74, F81. The Mac Lockdown check is in F72.
- **2026-12-18-file-words**: ROW F94 to F98. The owner approved it as written. R28 is done.
- **2026-12-18-hunt-10-plan**
  - ROW: B174, B177 to B183, B195, B175, B176, B196, B197, B185, B186, B198, B187 to B194.
  - Its own notes say B125's patch half is unchecked and F42 is stale.

## B) Orphans (designed or promised, unbuilt, no row)

1. mods-next section 3, piece 8: Settings as a page.
2. mods-next section 3, piece 9: a transform's result in the Side, with Apply and Discard.
3. mods-next section 5: a `[[command]]`'s output in the Side as a page.
4. mods-next section 5: an archive entry, mail attachment or PDF facing page in the Side.
5. mods-next section 5: Binder (Foot; feeds Outline, crumbs, Export).
6. mods-next section 5: Commonplace (no ruling).
7. mods stage 4: Changes, Compare, Read-beside and the transform sheet routed through the Side's one owner.
8. mods section 12: the Changes page in a window too narrow to split (never checked).
9. explorer section 9: list view, free space on a volume, drag-out to other apps.
10. explorer-concepts section 9: Commander (two folders) is F38, but Fleet (devices read each other) was ruled out [read].
11. look-kit section 9: the "it is a code" wording.
12. The `explorer-glance` branch: PR #1036 was closed, and the branch carries 10 later fixes (chunked drawing, kept-online guard, unsaved Side guard). Their status is unknown, and no row or PR covers them. Check whether #1056 superseded them [inferred].
13. file-words B178 tail: free chords for Toggle comment and Toggle task. The row calls it "a later choice"; no row.
14. pane-scroll: whether an app page over the document scrolls the page behind it (unchecked).
15. git-kit sections 8 and 11: piece 11 (the head chips registry). A structure change meant to stand alone; it has no row until R27 is ruled.

Possibly stale rows [inferred]:
- F42, because #1049 merged.
- B126, because #1018 merged.
- B128, because #1003 merged.
- B125's log half (patch half unchecked).
- B112 is listed as "left" in the tracker but partly landed (#961).
- B89 is partly landed (#997).

## C) Kits

Existing, from `kits/registry.ts` [read]:

| id | Place | Optional? |
| --- | --- | --- |
| places, metadata, outline, links, search, transforms, export, versions | rail group, drawer panel | always on |
| notes | rail group, drawer panel, Side | optional (proposal `notes`) |
| look | rail foot; opens the Studio dialog | always on |
| clip | no button; drawer branch | always on |
| kits | no button; drawer branch (rail arranger) | always on |
| settings | rail foot; drawer branch; `global` | always on |

Other Side holders found: the glance (`kits/context-glance.ts`) and `kits/side.ts` (a kit's panel in the Side, #1050). History lives inside Versions, not as its own kit.

Named but missing:

| Kit | Designed | Ruled | Rows |
| --- | --- | --- | --- |
| Git | yes (2026-12-12-git-kit) | no, 7 decisions open | R27 only |
| Atlas | questions only | places and timing ruled; optional-ness open | R25 |
| Backup | no | no | R22 (owner) |
| Pages | yes | yes (R30) | F78 (also F71 to F76, F79 to F81) |
| Keys | yes | yes | F66 to F70 |
| Binder | words only | no | none |
| Commonplace | words only | no | none |
| Read aloud | words only | no (held) | P7 (Later) |
| Look as a full kit | yes | yes | F50, F51 |

## D) The 2026-12-18 queue (plan on `origin/agent/plan-2026-12-18`; PR #1033 still open) [read]

Not started (row present, no branch or PR):
- H1 B195, H2 B174, H3 B177, H4 B179, H5 B180, H6 B178, H7 B183, H8 B181.
- H9 B182: #1064 `move-section-blank` fixes something different, the blank line when a section is moved, so B182 is not done.
- 2 B172 (piece 6). 7 R29. 8 F60. 13 F35. 17 B112. 18 B130.

Landed:
- 2 R28, #1047.
- 3 B171 and 4 F61, #1038.
- 5 F62, #1044.
- 10 F40, #1048.
- 12 F41, #1052.
- 15 and 16 B166 to B169, #1035.
- 9 F36: the glance is on `main` via #1050, #1054, #1056, though #1036 was closed [inferred].
- 11 F42: #1049 merged, but ROW F42 remains.

In flight:
- 1 B123: branch `agent/raw-html-part`, 6 commits ahead of `main`, no PR. It is the earlier #1001, which was merged and then reverted by #1031 [inferred].

Carry-over:
- #1030 and #1026 landed. #1024 landed. #1006 (B161) and #949 (B58) are still open drafts.

The 2026-12-11 plan [read]: its pieces 24 to 38 are mostly landed. Still rows: B58, B89 (part), B112 (part), B117, B123, B125, B161. B126 and B128 landed but their rows are stale.

Unmerged local branches with commits ahead [read]:
- `agent/explorer-glance` (11 commits ahead, no open PR)
- `raw-html-part` (6)
- `move-section-blank` (4, merged by squash)
- `file-words` (3, merged by squash)
- `source-open-stall` (1)
- `palette-hold` (1)
- `hunt-10-plan` (1, merged by squash)

## E) Merged since 2026-12-17 (the query returned 40, #993 to #1065)

- #1065 menu-panels - right-click in left section
- #1064 move-section-blank - keep blank line on move
- #1063 hunt-10-plan - rows ready
- #1062 select-all-window - Select all copies every row
- #1061 test-reds-win - mend 3 browser tests
- #1060 hunt-10 - 58 findings, 22 rows
- #1059 menu-shape - one menu shape
- #1058 menu-owner - one right-click owner
- #1057 page-source - where a file came from
- #1056 glance-read - glance as Read draws it
- #1055 geometry-table-6 - table splices a change
- #1054 explorer-narrow - one column, glance sheet
- #1053 explorer-sort-cache - sort from kept order
- #1052 explorer-places - go to a folder by path
- #1051 keymap - one keymap owner
- #1050 side-panel - a kit's panel in the Side
- #1049 explorer-metadata - Metadata follows cursor
- #1048 explorer-table - table view
- #1047 file-words - writing rule
- #1046 srcdoc-guard - HTML pages on macOS
- #1045 context-menu - menu design
- #1044 columns-command - Show in columns
- #1043 run-spike - sealed frame holds
- #1042 kits-settings - Rail row to Kits
- #1041 test-waits-6 - timer waits off
- #1040 mobile-research - iOS/Android corpus
- #1039 typeset-distance - typeset nearest first
- #1038 file-card - card actions at top
- #1037 kits-branch - Kits arranges rail
- #1035 history-edges - renames, submodules, grafts
- #1034 hotkeys-kits-design - Keys and Kits design
- #1032 html-pages - HTML pages design
- #1031 fix-main-revert-1001 - revert raw HTML part
- #1030 owner-triage - triage of owner reports
- #1029 todo-q5-branch - Q5 has no branch
- #1028 drawer-wheel - wheel off page
- #1027 explorer-pictures - pictures in rows
- #1026 article-direction - direction of first strong block
- #1024 browser-launcher - one Chromium launcher
- #1022 git-history - History
- #1013 auto-docs - nightly 240 min
- #1001 raw-html-part - raw HTML part (reverted by #1031)
- #993 export-structure - keep heading ids

Open: #1033 plan-2026-12-18, #1006 source-open-stall, #949 palette-hold.

Not verified: the two exact pieces of #1049 versus ROW F42, and which of the `explorer-glance` fixes #1056 already covers.
