# Hunt 07 axes

Small shape, written by the orchestrator (no planner): the budget gate left about 5% weekly headroom. All four
axes are the standard "changes since the last hunt" axis, split by what changed most since hunt 06 landed (3f54752c).

### MOD · the mods table, the rail config and the chords it now owns
- Round: 1
- Type: invariant
- Source: #874 (one table for rail, tips, drawer heads, commands, chords), #875 (rail in config.toml); AGENTS.md "One owner per concern", "A chord is a key on a command in the registry"
- Lens: Assume moving the rail, drawer heads, commands and chords into one table broke a path that used to work. Find chords, commands, palette entries or drawer panels that are missing, doubled or point at the wrong panel, and rail config in config.toml (unknown ids, duplicates, empty groups, every button left out, bad types) that crashes, hides a panel for good or is not reported.
- Start in: apps/desktop/src/mods/, apps/desktop/src/left/frame.ts, apps/desktop/src/left/registry.ts, apps/desktop/src/pane/keys.ts, apps/desktop/src/commands/frame.ts, packages/theme/src/config.ts, packages/theme/src/settings-schema.ts
- Model: sonnet

### FOOT · the foot strip under the page
- Round: 1
- Type: domain
- Source: #877 (view/foot.ts, 368 new lines; image and SQLite viewers draw a strip); AGENTS.md "every listener added is removed on destroy"
- Lens: Assume the new foot strip leaks or goes stale. Find listeners, timers or observers it leaves after a tab switch, a split, a close or a kind change; a strip that shows the last file's facts on the next file; and a strip that grows with the file (big images, large SQLite tables) or covers the page's last line.
- Start in: apps/desktop/src/view/foot.ts, apps/desktop/src/viewers/image.ts, apps/desktop/src/viewers/sqlite.ts, apps/desktop/src/viewers/types.ts, apps/desktop/src/viewers/signal.ts, apps/desktop/src/view/rendered-view.ts
- Model: sonnet

### LFE · line ends, byte-order marks and the LF copy of the parse
- Round: 1
- Type: invariant
- Source: #879 (lf-copy.ts, parse reuse for BOM and CR files), #853 (line-ending guard), #854 (byte map past 4 KB), #856; AGENTS.md "Bytes are the document"
- Lens: Assume the LF copy and the line-ending guard map a range to the wrong bytes. With files that have a BOM, CR-only, CRLF and mixed endings, and non-UTF-8 encodings, find a copy, transform, Copy as, outline move or Source edit whose result names or changes bytes the reader did not ask for, or is off by the BOM or by one per line end.
- Start in: packages/core/src/parse/lf-copy.ts, apps/desktop/src/source/line-ending-guard.ts, apps/desktop/src/document/store.ts, apps/desktop/src/commands/copy-as.ts, apps/desktop/src/commands/transform.ts, apps/desktop/src/left/transforms-model.ts, packages/core/src/encoding/byte-map.ts, packages/core/src/position/byte-model.ts
- Model: sonnet

### HIS · history, held keys, the Line, find and opening files
- Round: 1
- Type: domain
- Source: #864 (Alt+Left/Right history), #867 (a held page key runs once), #865 (Line :N and /), #869 (space matches a line break), #871 (system open of several files), #882 (first open starts at top), #868 (plain text cut as lines from 1 MiB)
- Lens: Assume each of these recent fixes is right for the case its test covers and wrong next to it. Find the neighbouring case: history across split panes and closed tabs, held keys that should repeat (arrows, scroll) and now don't, :N past the end or in a wrapped line, find spaces at a match's edges or across CRLF, several opens of the same file or of a missing one, a reopened file that should keep its place but starts at the top.
- Start in: apps/desktop/src/commands/navigation.ts, apps/desktop/src/commands/registry.ts, apps/desktop/src/selection/bind.ts, apps/desktop/src/line/go.ts, apps/desktop/src/find/query.ts, apps/desktop/src/startup/system-opens.ts, apps/desktop/src/view/rendered-view.ts, packages/core/src/reading/lines.ts
- Model: sonnet
