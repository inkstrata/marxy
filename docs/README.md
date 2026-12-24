# Marxy documentation

What the software does, how it is built and how it is worked on. Each document describes the code as
it is, except [Where Marxy is going](direction.md); file paths are relative to the repository root.

## What it is for

| Document | Covers |
| --- | --- |
| [Where Marxy is going](direction.md) | what it is for, where it stops, platforms, what it will never do, the next releases, and who decides what |
| [What has been decided](decisions.md) | the decisions it is built on, one line each, as they stand now |

## Using it

| Document | Covers |
| --- | --- |
| [Using Marxy](using-marxy.md) | opening files, Read and Source, the cursor and its verbs, the Line, the window, panels, editing and saving, notes, versions, export, settings |
| [Keys](keys.md) | every key and chord, by where it applies |
| [File types, kinds and readings](file-kinds.md) | how a file is recognised, the readings and viewers, size limits, adding a file type |

## How it works

| Document | Covers |
| --- | --- |
| [Architecture](architecture.md) | the packages, the path from bytes to page, editing and saving, the shell boundary, the front end's modules |
| [Design principles](principles.md) | the owner of each concern, and the reasons behind the rules every change follows |
| [The desktop shell](desktop-shell.md) | the Rust side: startup, commands, file access, watching, archives and decoders, OS integration |
| [Themes, looks and type](themes-and-type.md) | theme sheets, the look engine, tokens, the Look kit, colour per language, typesetting, fonts |
| [What Marxy keeps on disk](data-on-disk.md) | the config and data folders and every file in them |
| [Big files](big-files.md) | what a 1 to 5 MB file goes through, the rules every feature follows so it stays usable, and the checks that hold them |

## Working on it

| Document | Covers |
| --- | --- |
| [Development](development.md) | toolchain, running in a browser and as the app, building, signing, an installed build, common changes |
| [Testing and checks](testing.md) | test layers, `pnpm verify`, the real-window check, `pnpm check`, gates, fixtures, measurement tools |
| [Working on Marxy](working.md) | the workspace, the tracker, the cycle from picking work to clearing its worktree, who decides, `pnpm work` |

## Releases

| Document | Covers |
| --- | --- |
| [0.2.0](releases/0.2.0.md) | the first release of this code base: macOS on Apple silicon, Windows and Linux, how to install each, known limits |

## Research behind the design

| Folder | Holds |
| --- | --- |
| [research/reader-typography](research/reader-typography/) | the Reader Typography Handbook: how a reading page is set, with sources and lab pages |
| [research/reader-artifacts](research/reader-artifacts/) | the Reader Artifacts Handbook: reading tasks and the artifacts agents produce (transcripts, structured output, code, diffs): how a reader should present them |
| [research/large-files](research/large-files/) | big files in a desktop reader: best practice for 1 to 50 MB in a webview, how editors, Markdown apps, e-book readers and data viewers handle them, and how projects keep scale from regressing; the research behind [Big files](big-files.md) |
| [research/windowed-pages](research/windowed-pages/) | windowed Markdown pages: one geometry table for every page, the node budget measured in WebKit and Chromium, why `content-visibility` alone fails with the typesetter, and the build order; a delta on research/large-files |
| [research/mobile](research/mobile/) | Marxy on iOS and Android: Tauri 2 mobile, each platform’s file model, the mobile webviews, the Rust shell on mobile targets, touch and keyboards, distribution, and the alternatives to Tauri; the route and the first build plan |
| [research/audit-2026-10](research/audit-2026-10/) | an audit of the earlier architecture (October 2026); kept as history, not a description of this code |

The tracker and the records of how the work was carried out are in [work/](../work/README.md), not here.

## Each level's own README

A README sits beside the code it describes and lists that level's layout, commands and tools.

| README | Level |
| --- | --- |
| [scripts](../scripts/README.md) | every tool run from the root, and the rule for where a tool goes |
| [scripts/auto](../scripts/auto/README.md) | the standing automation: what runs where, the merge gate, the budget, how to stop it |
| [apps/desktop](../apps/desktop/README.md) | the app, its package scripts and its tools |
| [packages/core](../packages/core/README.md) | parsing, kinds, readings, operations |
| [packages/theme](../packages/theme/README.md) | tokens, themes, looks, settings |
| [packages/typeset](../packages/typeset/README.md) | the typesetter |
| [packages/shell-api](../packages/shell-api/README.md) | the `Shell` interface |

Coding agents start with [AGENTS.md](../AGENTS.md); the rules for each part of the tree are in `.claude/rules/`.
