# Hunt coverage

Where each bug hunt has looked, with what lens, and what it confirmed, so the next hunt does not sweep the same
empty ground again. One row per axis run. `bug-triage` appends a hunt's rows when it lands; the planner reads the
table first (`bug-catch`, "Plan the axes"). Paths are relative to the repository root; `apps/desktop/src` is
written `src`. Commit is the `main` commit the hunt ran on (hunts 02 and 03: the commit its pull request landed on
top of). Source is `planner` or `proposed:<run-id>`, so the table shows whether proposed axes pay off. Confirmed is the number of confirmed findings the axis found, duplicates of known rows included.

| Date | Hunt | Axis | Lens | Area (paths) | Commit | Confirmed | Source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-11-27 | 01 | EXP | domain: export, print, copy out, the tray | `src/left/panels/export.ts`, `src/export/`, `src/tray/`, `src/commands/copy-*.ts` | 14aefa0a | 3 | planner |
| 2026-11-27 | 01 | EDT | domain: editing and saving | `src/source/`, `src/paste/`, `src/save.ts`, `packages/core/src/buffer/` | 14aefa0a | 1 | planner |
| 2026-11-27 | 01 | VWR | domain: viewers and file kinds | `src/viewers/`, `src/kinds/`, `packages/core/src/kind/` | 14aefa0a | 4 | planner |
| 2026-11-27 | 01 | NAV | domain: navigation and panes | `src/pane/`, `src/left/`, `src/find/`, `src/position/` | 14aefa0a | 2 | planner |
| 2026-11-27 | 01 | RDR | domain: reading and rendering | `src/render/`, `src/view/`, `packages/typeset/`, `packages/core/src/parse/` | 14aefa0a | 2 | planner |
| 2026-11-27 | 01 | SHL | domain: the Rust shell | `src-tauri/src/`, `src/shell/` | 14aefa0a | 2 | planner |
| 2026-11-27 | 02 | NAV | freezes: the rail and the first four drawer panels over a big file | `src/left/`, `src/rail/` | 1b433a4b | 1 | planner |
| 2026-11-27 | 02 | RDR | freezes: what a page-width change costs (drawer docking, rail, split, resize) | `src/view/`, `src/layout/`, `packages/typeset/` | 1b433a4b | 2 | planner |
| 2026-11-27 | 02 | CMD | freezes: menus, then the last four drawer panels and their keys | `src/left/panels/`, `src/commands/`, `src/menu/` | 1b433a4b | 3 | planner |
| 2026-11-27 | 03 | MEA | shape: big files, every shape at 0.5 to 5.1 MB, where work outgrows the file | whole app, by measurement (`scripts/measure-scale.mjs`) | 03ece1cd | 9 | planner |
| 2026-11-27 | 03 | RDR | shape: big files, the read path for 1 to 5 MB Markdown | `packages/core/src/parse/`, `src/render/`, `packages/typeset/` | 03ece1cd | 3 | planner |
| 2026-11-27 | 03 | EDT | shape: big files, edit, copy and save | `src/source/`, `src/save.ts`, `packages/core/src/buffer/` | 03ece1cd | 8 | planner |
| 2026-11-27 | 03 | NAV | shape: big files, find and place | `src/find/`, `src/line/`, `src/left/`, `src/position/` | 03ece1cd | 6 | planner |
| 2026-11-27 | 03 | VWR | shape: big files, readings and viewers | `src/viewers/`, `packages/core/src/reading/` | 03ece1cd | 2 | planner |
| 2026-11-27 | 03 | SHL | shape: big files, reading, decoding and writing in Rust and across IPC | `src-tauri/src/`, `src/shell/` | 03ece1cd | 5 | planner |
| 2026-11-28 | 04 | WRK | invariant: a Markdown file parsed in the worker equals the page's parse | `src/document/parse-worker.ts`, `src/document/open.ts`, `packages/core/src/parse/` | 93977776 | 1 | planner |
| 2026-11-28 | 04 | ENC | invariant: the compact byte map names the wrong bytes in non-UTF-8 files | `packages/core/src/encoding/`, `packages/core/src/buffer/`, `src-tauri/src/encoding/` | 93977776 | 2 | planner |
| 2026-11-28 | 04 | DIF | diff: the latest merges broke something they did not touch | `src/left/panels/links.ts`, `src/view/reading-rows.ts`, `scripts/verify.mjs` | 93977776 | 2 | planner |
| 2026-11-28 | 04 | AUTO | spec: the merge gate, governor and weekly clean against the written policy | `scripts/auto/`, `scripts/lib/stale*.mjs` | 93977776 | 5 | planner |
| 2026-11-28 | 04 | FND | spec: find, select all and copy on a long page still mounting | `src/find/`, `src/selection/copy-text.ts`, `src/render/progressive.ts` | 93977776 | 4 | planner |
| 2026-11-28 | 04 | CAP | invariant: a size cap drops content silently or fails at its limit | `packages/core/src/office/`, `packages/core/src/reading/`, `packages/core/src/mail/`, `src/source/paste.ts` | 93977776 | 4 | planner |
| 2026-11-28 | 05 | PRS | pattern: a whole-file Markdown parse outside the store's kept parse | `src/commands/kind-tools.ts`, `src/frame/model/outline.ts`, `src/left/transforms-model.ts`, `src/source/notes.ts`, `src/left/doc-links.ts` | dc90c90f | 4 | planner |
| 2026-11-28 | 05 | TWO | shape: two opens at once around the changed open path | `src/document/open.ts`, `src/document/parse-worker.ts`, `src/frame/document-signal.ts`, `src/shell/tauri.ts`, `src/pane/` | dc90c90f | 4 | planner |
| 2026-11-28 | 05 | SCH | pattern: work moved onto the one scheduler lost its place in line or its cancellation | `src/scheduler/index.ts`, `src/startup/yield.ts`, `src/render/highlight-queue.ts`, `src/view/reading-rows.ts`, `src/view/reading-lines.ts` | dc90c90f | 1 | planner |
| 2026-11-28 | 06 | EDT | domain: editing at ordinary sizes (line endings, BOM, undo, save, close guard) | `src/source/`, `src/paste/`, `src/save.ts`, `src/close.ts`, `packages/core/src/buffer/` | dc90c90f | 3 | planner |
| 2026-11-28 | 06 | VWR | domain: viewers for small files (archives, office, mail, notebooks) | `src/viewers/`, `src/kinds/`, `packages/core/src/kind/`, `packages/core/src/office/`, `packages/core/src/mail/` | dc90c90f | 10 | planner |
| 2026-11-28 | 06 | NAV | domain: tabs, panes, place, history, links | `src/pane/`, `src/left/`, `src/position/`, `src/layout/`, `src/selection/` | dc90c90f | 6 | planner |
| 2026-11-28 | 06 | CMD | domain: commands, keys, the Line, the palette | `src/commands/`, `src/line/`, `src/menu/`, `src/palette/` | dc90c90f | 5 | planner |
| 2026-11-28 | 06 | LOK | domain: look, Studio, settings, config.toml | `src/studio/`, `src/settings/`, `src/look/`, `packages/theme/` | dc90c90f | 3 | planner |
| 2026-12-08 | 07 | MOD | invariant: the one mods table broke a chord, command, panel or the rail config | `src/mods/`, `src/left/frame.ts`, `src/left/registry.ts`, `src/pane/keys.ts`, `src/commands/frame.ts`, `packages/theme/src/config.ts` | 1e481bde | 2 | planner |
| 2026-12-08 | 07 | FOOT | domain: the foot strip under the page (lifecycle, stale facts, growth) | `src/view/foot.ts`, `src/viewers/image.ts`, `src/viewers/sqlite.ts`, `src/viewers/types.ts` | 1e481bde | 2 | planner |
| 2026-12-08 | 07 | LFE | invariant: line ends, BOMs and the LF copy map a range to the wrong bytes | `packages/core/src/parse/lf-copy.ts`, `src/source/line-ending-guard.ts`, `src/source/replace.ts`, `src/commands/copy-as.ts`, `src/selection/input.ts` | 1e481bde | 3 | planner |
| 2026-12-08 | 07 | HIS | domain: the case next to each recent fix (history, held keys, the Line, find, opens) | `src/commands/navigation.ts`, `src/frame/window-tabs.ts`, `src/selection/bind.ts`, `src/line/`, `src/find/`, `src/startup/system-opens.ts` | 1e481bde | 6 | planner |
| 2026-12-10 | 08 | UND | invariant: many scattered edits, undo and redo to the end, then an outside change, against a fresh open | `packages/core/src/buffer/`, `packages/core/src/parse/byte-offsets.ts`, `src/document/store.ts`, `src/document/live-reload.ts`, `src/document/encoding.ts` | 6fa943bb | 2 | proposed:now-20261209-1954 |
| 2026-12-10 | 08 | UNS | invariant: unsaved work is never dropped, whatever takes the document away | `src/close.ts`, `src/frame/tabs.ts`, `src/frame/window-tabs.ts`, `src/pane/narrow.ts`, `src/pane/pane-set.ts`, `src/document/open.ts`, `src/save.ts` | 6fa943bb | 2 | planner |
| 2026-12-10 | 08 | PGS | spec: notes, the tray and the reply page as kits and `marxy:` pages | `src/left/panels/notes.ts`, `src/notes/`, `src/viewers/app-pages.ts`, `src/document/page-address.ts`, `src/tray/page.ts`, `src/kits/` | 6fa943bb | 7 | planner |
| 2026-12-10 | 08 | VWR | domain: viewers for small files, the half hunt 06 did not reach | `src-tauri/src/archive/`, `src-tauri/src/tables/`, `src-tauri/src/font/`, `src-tauri/src/facts/`, `src/viewers/`, `packages/core/src/viewer/`, `packages/core/src/mail/` | 6fa943bb | 10 | planner |
| 2026-12-10 | 08 | EMP | shape: empty, one-byte, BOM-only, line-ending-only and unterminated files everywhere | `src/viewers/`, `src/kinds/`, `src/left/panels/`, `src/document/new-file.ts`, `src/document/untitled.ts`, `packages/core/src/reading/` | 6fa943bb | 5 | planner |
| 2026-12-10 | 08 | ASK | pattern: a check made when an action is asked, acted on when it lands | `src/read-as/reopen.ts`, `src/document/live-reload.ts`, `src/save.ts`, `src/close.ts`, `src/versions/restore.ts`, `src/pane/narrow.ts`, `src/left/panels/places.ts` | 6fa943bb | 3 | planner |
| 2026-12-10 | 08 | ANC | invariant: what is pinned to lines, through a delete, undo and an outside change | `src/notes/anchor.ts`, `src/notes/store.ts`, `src/tray/`, `src/source/notes.ts`, `src/position/` | 6fa943bb | 5 | planner |
| 2026-12-10 | 08 | FMT | pattern: the rest of the sheet's number and date formats | `packages/core/src/viewer/tables.ts`, `src-tauri/src/tables/` | 6fa943bb | 5 | planner |
| 2026-12-10 | 08 | UNF | invariant: every form of unsaved (store, unfolded Source, held) is honoured wherever "unsaved" is decided | `src/left/held.ts`, `src/frame/window-tabs.ts`, `src/frame/tab-row.ts`, `src/commands/compare.ts`, `src/left/panels/export.ts`, `src/left/panels/places.ts`, `src/left/panels/transforms.ts` | 6fa943bb | 5 | planner |
| 2026-12-10 | 08 | IDN | pattern: an object or index held across a pass that replaces it | `src/tray/`, `src/left/panels/`, `src/left/doc-model.ts`, `src/frame/tab-row.ts` | 6fa943bb | 5 | planner |
| 2026-12-10 | 08 | BAD | invariant: a state file that does not parse, or a write that fails, loses nothing silently | `src/palette/history.ts`, `src/notes/store.ts`, `packages/core/src/position/`, `packages/core/src/reading/`, `packages/core/src/layout/`, `src-tauri/src/atomic_write.rs` | 6fa943bb | 3 | planner |
| 2026-12-10 | 08 | PLC | invariant: every way a file comes back to a pane keeps its place | `src/position/`, `src/document/open.ts`, `src/read-as/reopen.ts`, `src/line/go-rows.ts`, `src/viewers/html-page.ts`, `packages/core/src/position/` | 6fa943bb | 3 | proposed:2026-12-08-hunt-07 |
| 2026-12-10 | 08 | FLD | pattern: a whole-store writer that does not fold Source first | `src/versions/`, `src/changes/`, `src/left/panels/transforms.ts`, `src/left/panels/search.ts`, `src/commands/edits.ts`, `src/render/tasks.ts` | 6fa943bb | 4 | planner |
