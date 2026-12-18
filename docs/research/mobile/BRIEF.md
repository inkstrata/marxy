---
corpus: mobile
title: Marxy on iOS and Android
kind: brief
created: 2026-12-17
---

# Research fleet: shared brief

Corpus: **mobile** (folder `D:\Dev\marxy-wt\mobile-research\docs\research\mobile`). You are one of 8 Sonnet
agents researching in parallel. The lead (Opus) writes the synthesis from your chapters, so write for a careful
reader who will act on what you say. Research date: **2026-12-17**. Prefer sources from 2025–2026. Say when the
newest source you found is older than that.

## The question behind the corpus

Marxy is a desktop reader and editor for Markdown and nearly every other file kind, built as a Tauri 2 app (a
TypeScript front end in the system webview, a Rust shell behind IPC). The owner wants to know **what it would take
to run Marxy on iOS (iPhone and iPad) and Android**: which route (Tauri 2's mobile targets, another shell around the
same front end, a web app, or something else), what breaks, what the platforms forbid, what the app would be on a
phone versus a tablet, how it gets onto the devices, and what the first step should be. Done is a decision the
owner can make and a first build plan an agent can start from.

**Your chapter is one input to that design. Recommend concrete choices for this setup, not generic advice.**

## Sub-questions

- **Q-01** · Can Marxy's current Tauri 2 app build and run on iOS and Android, and how mature is Tauri 2 mobile today? (01)
- **Q-02** · Which of Marxy's Tauri plugins, custom URI schemes, IPC and window features work on mobile, and which do not? (01)
- **Q-03** · How does an iOS app open, edit, save and watch the user's files (Files app, iCloud Drive, other providers, "Open in")? (02)
- **Q-04** · How does an Android app open, edit, save and watch the user's files (Storage Access Framework, content URIs, scoped storage, intents)? (03)
- **Q-05** · How must Marxy's path-based `Shell` interface change to fit both mobile file models? (02, 03)
- **Q-06** · Which web-platform features Marxy relies on behave differently or are missing in WKWebView and Android System WebView, and what are the memory limits for large files? (04)
- **Q-07** · Do the Rust shell's crates (watching, image decoders, archives, SQLite, Office/EPUB readers) build and work on iOS and Android, and at what binary size? (05)
- **Q-08** · How should a reader-editor like Marxy adapt to touch, small screens, virtual keyboards and iPad hardware keyboards, and how do comparable mobile apps do it? (06)
- **Q-09** · How does a build reach the owner's own devices and, optionally, the stores: signing, accounts, costs, review rules, building iOS without a Mac at hand, CI? (07)
- **Q-10** · What are the alternatives to Tauri mobile (Capacitor, a PWA from Marxy's browser build, a native shell around a webview, others), and which wins for this project? (08)
- **Q-11** · Which shipped apps run a Tauri (or similar Rust-plus-webview) desktop codebase on mobile, and what did they learn? (01, 08)

## Context map (read this instead of re-reading the files)

**Marxy** (repo checkout at `D:\Dev\marxy-wt\mobile-research`, read-only for you):
- Packages: `@marxy/core` (bytes, Markdown parse with micromark, readings, sanitiser, Shiki highlighting, diff,
  search, Office and EPUB read into Markdown; **no DOM, no Node built-ins**), `@marxy/typeset` (line breaking,
  hyphenation, hanging punctuation, baseline grid, in the DOM), `@marxy/theme` (CSS tokens, themes, `config.toml`),
  `@marxy/shell-api` (the `Shell` interface), `apps/desktop` (the app: Vite, CodeMirror 6, pdf.js, KaTeX, Mermaid,
  Tauri JS API). Only `apps/desktop/src/shell/` may import Tauri; `shell/memory.ts` is an in-memory shell used by a
  **browser build** (`vite` on port 1420) and the tests. So the front end already runs in a plain browser.
- The `Shell` interface (`packages/shell-api/src/index.ts`) is **path-based**: `readFile(path)`, `writeFileAtomic(path,
  bytes, expected)`, `writeFileNew`, `stat`, `readHead`, `readRange(path, offset, length)`, `watch`, `readDir`,
  `browseDir`, `realPath`, `openDialog`, `saveDialog`, `revealInExternalEditor`, clipboard read/write with multiple
  representations, `assetUrl(path)`, `onOpenFiles`, `args`, `quit`, `setTitle`, `setFullscreen`, `openExternal`,
  `configPaths`, `allowAssetScope`, `fetchRemoteImage`, `onCloseRequested`, archive listing/entry reads, `tablesOpen`/
  `tablesRows` (SQLite and spreadsheets), `imageFacts`, `searchContent(paths, query)` (a content search across files).
- Rust shell (`apps/desktop/src-tauri/`, Tauri **2.12**): ~63 commands; plugins `single-instance`, `clipboard-manager`,
  `dialog`; crates `notify` 8 (watching), `image` 0.25 (TIFF, TGA, EXR, HDR, QOI, PNM, DDS, JPEG), `jxl-oxide`,
  `png`, `flate2`, `tar`, `bzip2-rs`, `lzma-rust2`, `deflate64`, `ruzstd`, `sevenz-rust2`, SQLite compiled in
  (rusqlite, bundled), `toml`, `dunce`, `infer`, `unicode_names2`. Custom URI schemes `marxy-file:` (local images,
  fonts, media) and `marxy-remote:`; a strict CSP with no `http(s)` source; asset protocol off; one window.
- Large files matter: Markdown from 256 KB is parsed in a worker; text from 5 MiB is read as an indexed line list;
  pages mount progressively. Prior research: `docs/research/large-files/SYNTHESIS.md` (read only its bottom line).
- Docs a vector may open: `docs/architecture.md`, `docs/desktop-shell.md`, `docs/principles.md`, `docs/keys.md`,
  `docs/using-marxy.md`, `apps/desktop/src-tauri/Cargo.toml`, `apps/desktop/src-tauri/tauri.conf.json`,
  `packages/shell-api/src/index.ts`. Open only those your prompt names.

**The owner's devices:** an iPhone 15 Pro Max; a MacBook Air M5 (macOS 26, the only Mac, a laptop that sleeps and
travels); a Windows 11 workstation (the always-on hub where most builds and CI-like jobs run); Linux handhelds. **No
Android phone is on record**, so Android testing would be an emulator or a device to buy. The app is for the owner's
own use first; a public store release is optional, not assumed.

## Rules for every agent

1. **Use the web** (WebSearch, WebFetch) and the local files your prompt names. Prefer primary sources: official
   docs (v2.tauri.app, developer.apple.com, developer.android.com, capacitorjs.com, WebKit and Chromium release
   notes, MDN, caniuse/webstatus.dev, crate docs and GitHub repos and issues), then practitioner writing (blogs,
   talks, forum threads). Label secondary sources as such.
2. **Cite everything.** Every finding gets numbered sources with URL and access date. If a page is blocked or
   JS-only, say so; `curl -sL` with a plain descriptive User-Agent sometimes works.
   **Keep every page you quote:** `node D:\Dev\research-corpora\tools\save-source.mjs
   D:\Dev\marxy-wt\mobile-research\docs\research\mobile <url>` keeps its text in `sources/`. Copy the quotation from
   that text, word for word, and put the citation in the same sentence (`the docs call it "a behavioral signal" [6].`).
   Before you finish, `node D:\Dev\research-corpora\tools\check-corpora.mjs --web
   D:\Dev\marxy-wt\mobile-research\docs\research\mobile` must show no FAIL for your chapter.
3. **Privacy.** Never put the owner's name, email, repo names ("marxy", "inkstrata"), device names or addresses
   into a web search or fetch. Search generic terms only ("Tauri 2 iOS file picker security scoped").
4. **Separate fact from inference.** Tag each finding `[confirmed]` (read in a primary source), `[likely]` (strong
   secondary evidence or direct inference) or `[unverified]`. A claim that something does **not** exist or was **not**
   found is tagged `[absence]` and lists at least two places searched under `**Searched:**`.
5. **Version-date everything that changes fast:** Tauri, plugin and crate versions, iOS/Android and WebView versions,
   store rules and prices. Give the version or date you read.
6. **Read-only.** Do not install, build, run servers, change settings, commit or touch any file other than your own
   chapter and, through the save command, `sources/`.
7. **Budget:** about 25–40 tool calls. Go deep on what changes the recommendation.
8. **Write your chapter** to `D:\Dev\marxy-wt\mobile-research\docs\research\mobile\<NN>-<slug>.md` using the template
   below.
9. **Reply** to the lead in at most 10 lines: recommendation, 3–5 headline finding IDs, cross-leads by vector number.

## Chapter template

```markdown
---
corpus: mobile
id: <NN>
slug: <slug>
prefix: <PRE>
title: <Human title>
researched: 2026-12-17
confidence: <high | medium | low>
volatility: <fast | medium | slow>
status: active
keywords: [terms, someone, would, search, for]
---

# <NN> · <Human title>

> One-paragraph abstract: the question, and the answer in brief.

## TL;DR
- Three to six bullets.

## Recommendation for this setup
What to do for Marxy, in what order, and why. Name versions, APIs, settings. Say what you would not do.

## Findings

### <PRE>-01 · Short title  `[confirmed]`
Two to eight sentences. Numbers with units. Citations like [1][3].

## Options compared
| Option | Fit | Cost | Risk | Verdict |
|---|---|---|---|---|

## Open questions

## Cross-links

## Sources
1. Title, org — https://example.org/page (accessed 2026-12-17) — what it gave
```

## The vectors

| NN | Slug | Prefix | Question | Sub-questions |
|---|---|---|---|---|
| 01 | tauri-mobile | TAU | Tauri 2's iOS and Android targets: maturity, toolchain, plugins, URI schemes, IPC, windows, shipped apps | Q-01, Q-02, Q-11 |
| 02 | ios-files | IOF | The iOS file model: document picker, security-scoped URLs and bookmarks, Files and iCloud, open-in, coordination and watching | Q-03, Q-05 |
| 03 | android-files | ANF | The Android file model: SAF, content URIs, persisted permissions, scoped storage and all-files access, intents, watching | Q-04, Q-05 |
| 04 | mobile-webviews | WVW | WKWebView and Android System WebView versus what Marxy's front end needs; memory and large files | Q-06 |
| 05 | rust-on-mobile | RST | The Rust shell's crates on iOS and Android targets; watching; binary size | Q-07 |
| 06 | touch-ux | UXM | A reader-editor on touch: CodeMirror on mobile, keyboards, phone versus tablet, comparable apps | Q-08 |
| 07 | distribution | DST | Getting builds onto the owner's devices and the stores: signing, accounts, review, CI, building iOS | Q-09 |
| 08 | alternatives | ALT | Capacitor, a PWA, native shells around a webview, others, against Tauri mobile | Q-10, Q-11 |
