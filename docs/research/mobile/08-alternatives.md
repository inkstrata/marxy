---
corpus: mobile
id: 08
slug: alternatives
prefix: ALT
title: Alternatives to Tauri mobile (Capacitor, PWA, native shell, others)
researched: 2026-12-17
confidence: medium
volatility: fast
status: active
keywords: [Capacitor, PWA, File System Access API, OPFS, WKWebView, uniffi, React Native, Dioxus, Obsidian, Logseq, Joplin, security-scoped bookmark]
---

# 08 · Alternatives to Tauri mobile (Capacitor, PWA, native shell, others)

> Q-10 and Q-11: what else could carry Marxy's front end to iPhone, iPad and Android, and which wins. Short answer: nothing else keeps the Rust shell. Capacitor, a PWA and a hand-made WebView shell all host the same Vite front end, but each leaves Marxy's 63 registered commands (`apps/desktop/src-tauri/build.rs`, `COMMANDS`) (image decoders, archives, SQLite, content search, watching) behind, to be rewritten in Swift and Kotlin, compiled to WASM, or bridged to Rust by hand. Capacitor's real advantage is mature file-picker plugins with iOS bookmarks and Android persisted folders, and that advantage is smaller than it looks. The shipped Capacitor note apps (Obsidian, Logseq) show that no webview shell escapes iOS's file model. A PWA is a cheap read-only spike and an Android-only partial route, not a way to ship to the owner's iPhone.

## TL;DR
- **Stay on Tauri 2 mobile as the main route.** Marxy's `Shell` interface is the seam; Tauri keeps the Rust side, and its plugin model runs Kotlin and Swift beside Rust in one project [ALT-01][ALT-09].
- **Capacitor 9 (Active since 2026-11-30) is the credible fallback**, mainly for its file plugins. It does not run Rust, so adopting it means a second shell implementation and either a rewrite of the Rust readers or a hand-built Rust bridge for which no mature or shipped example was found (only small unshipped repositories) [ALT-01][ALT-02][ALT-03].
- **A PWA cannot be the iPhone route.** Safari and iOS do not implement `showOpenFilePicker`; only `<input type=file>` and a copy into OPFS remain, and the Home Screen share-target and file-handler paths are Android-only [ALT-05][ALT-06][ALT-07].
- **The shipped comparables confirm the file-model limit, not the shell choice.** Obsidian and Logseq (Capacitor) confine iOS vaults to the app folder or its iCloud folder; Joplin, Standard Notes and AppFlowy rewrote the UI for mobile [ALT-10][ALT-11][ALT-12].
- **Cheap, useful spike:** run the existing browser build (`shell/memory.ts` plus an OPFS or picker-backed shell) as an installed PWA on the iPhone to test touch and layout before any native work. It costs nothing and needs no Mac build.

## Recommendation for this setup
1. **Do not switch shells.** Marxy has one seam, `Shell`, and one Rust implementation behind it. A Capacitor or native-WebView build means writing a third implementation of about 44 `Shell` methods (the `Shell` interface in `packages/shell-api/src/index.ts`), and the heavy ones are the Rust ones: `imageFacts`, `listArchive`, `readArchiveEntry`, `tablesOpen`/`tablesRows`, `searchContent`, `watch` [ALT-14]. Tauri keeps those crates (their build on iOS/Android is vector 05's question).
2. **Use Capacitor only as a measured fallback**, and only if vectors 02 and 03 find that Tauri's dialog and fs plugins cannot hold a security-scoped bookmark on iOS or a persisted SAF tree on Android and writing that plugin is too costly. Capacitor's File Picker (8.1.0 and later) returns a base64 security-scoped bookmark from `pickDirectory()` on iOS [ALT-04], but persisting and using it needs the paid File Manager plugin [ALT-04b]. That plugin's own docs say a persisted directory URI is "Not accepted by plugins that only support plain file paths" and must be copied to the sandbox first [ALT-04b]. Marxy would be writing its own `Shell` over those URIs either way.
3. **Run the PWA spike first** (a day of work, no Apple toolchain): serve the browser build over HTTPS, "Add to Home Screen" on the iPhone, and see how the front end (CodeMirror 6, typeset, pdf.js) behaves on touch and in WKWebView. It answers vector 04 and 06 questions for free. Treat it as a test rig, not a product: on iOS it can only open files through `<input type=file>` (one copy in memory, no write-back to the original) [ALT-05][ALT-07].
4. **Do not pursue** a hand-made Swift/Kotlin WebView shell (it is Capacitor without the plugin ecosystem), Flutter, Lynx, Dioxus or Slint (each means rewriting the UI, which is the largest part of Marxy), or Electron (no mobile target).
5. **If Rust must reach a non-Tauri shell**, the least-bad route is WASM for the pure readers (archives, images, xlsx) inside a worker, not uniffi through a plugin: the front end already runs a "browser build" where 7z, bzip2 and xz archives are not read [ALT-14], so some of this work is half done in TypeScript. SQLite would need an official SQLite WASM build rather than rusqlite. [likely: inference, not tested]

## Findings

### ALT-01 · Capacitor is at version 9, Active since 2026-11-30  `[confirmed]`
The support policy lists "v9 Active November 30, 2026"; v8 is "Maintenance" (released 2025-12-08, maintenance ends 2027-05-30) and v7 is already End of Support [1]. v9 needs Node 24, Xcode 27.0 and Android Studio 2026.1.4, and sets minimum iOS 16.0 and Android 8.0 (API 26) [1]. The v9 upgrade guide makes the Cordova layer optional: it "is now only included in your app when your project actually has a Cordova plugin installed" [2]. The owner's iPhone 15 Pro Max is far above the iOS floor; Xcode 27 means a Mac (the MacBook Air) is needed for iOS exactly as with Tauri. Capacitor 8.5 shipped in July 2026 per a vendor blog title; I did not read its notes.

### ALT-02 · Capacitor hosts an existing Vite app as static assets behind a local scheme  `[likely]`
Capacitor serves the built web directory in WKWebView and Android WebView under a local origin. The config page exposes `server.hostname`, `iosScheme` and `androidScheme`, and warns that the iOS scheme "Can't be set to schemes that the WKWebView already handles, such as http or https" [3]. Marxy's `marxy-file:` and `marxy-remote:` custom URI schemes (local images, fonts, media) are Tauri-specific; under Capacitor they would need a native scheme handler or blob URLs fed by a plugin, and the strict CSP (no `http(s)` source) needs the Capacitor origin added. Capacitor's documented path for native code is "Custom Native Code" in Swift and Kotlin inside the generated projects [4][5]. [likely: from config and plugin docs, not built]

### ALT-03 · No mature or shipped example of Rust inside a Capacitor plugin  `[absence]`
Capacitor plugins are Swift and Kotlin classes called from JS [4][5]. Calling Rust from them is ordinary FFI (JNI on Android, a C ABI or uniffi-generated Swift on iOS) and nothing prevents it. I found no Capacitor-specific Rust-plugin guide, template or shipped app, and no mature example. Small unshipped repositories do exist (GitHub search, not saved `[likely]`): `rogelioRuiz/capacitor-lancedb`, described as a native LanceDB vector database plugin for Capacitor powered by Rust FFI, and `rogelioRuiz/capacitor-wasm-agent-tools`, described as a Rust-backed Capacitor plugin; both are tiny, with no stars, from Feb to Mar 2026. The other hit, `capacitor_bindings`, is the reverse (Rust web app calling Capacitor APIs). Tauri documents the reverse direction as a first-class case: its plugin docs say it is "often preferable to write plugin code in Rust" while Kotlin and Swift handle the mobile specifics [9]. Mozilla and Filament's uniffi-bindgen-react-native shows the uniffi route is proven for React Native, which needs its own binding generator [13]. So a Rust bridge in Capacitor is possible and hand-built, with no mature precedent to copy.
**Searched:** WebSearch "Capacitor Rust uniffi plugin native iOS Android"; WebSearch "Rust library in Capacitor plugin Swift Kotlin JNI bridge example mobile app web UI" (hits were jffi, rustbridge, Tauri docs, capacitor_bindings); DuckDuckGo "capacitor plugin rust jni swift ffi" and "capacitor rust plugin uniffi"; GitHub repository search "capacitor plugin rust" (found the two small repositories above).

### ALT-04 · Capacitor's file plugins: bookmarks on iOS, SAF folders on Android, partly paid  `[confirmed]`
The Capawesome File Picker's `pickDirectory()` returns "The base64-encoded security-scoped bookmark of the selected directory" on iOS, from version 8.1.0 [4a]; its docs also warn that the `readData` option "can lead to app crashes" for large files and recommend a fetch-to-Blob path [4a]. The File Manager plugin adds `persistDirectoryAccess`, `readDirectory`, `readFileAsBlob` and random-access reads, "Play-policy-compliant on Android, sandbox-correct on iOS" [4b]. It installs from a private registry with a license key [4b], so it is a paid dependency, and the repository's own dependency allow-list and licence gate (AGENTS.md) would need an explicit decision. See ALT-15 for the stock `@capacitor/filesystem` plugin. None of these plugins watches a folder. A `Shell.watch` would be polling on both platforms.

### ALT-04b · File Manager persisted URIs do not interoperate with path-only plugins  `[confirmed]`
The File Manager docs say persisted directory URIs ("content:// on Android, security-scoped file:// on iOS") are "Not accepted by plugins that only support plain file paths" and the bridge is to copy into a sandbox directory, operate, and copy back [4b]. For Marxy this is the same finding as for Tauri: the path-based `Shell` becomes URI-based (vector 02 and 03, Q-05); Capacitor does not remove that change.

### ALT-05 · Safari and iOS do not implement the File System Access picker  `[confirmed]`
The web-features page lists the showOpenFilePicker, showDirectoryPicker and showSaveFilePicker group as "Limited availability" with Firefox and Safari both "Not supported", Safari's position "oppose", and says it is "very unlikely to ever become Baseline in this current form" [6]. Chrome desktop has it since 86 [6]. So on the owner's iPhone a web app has `<input type=file>` (returns a `File`, no handle, no write-back), the OPFS (sandboxed, invisible to the Files app), and the download/share sheet for saving.

### ALT-06 · Chrome on Android has had the picker since 132 (Jan 2025); WebView apps must wire it  `[confirmed]`
The Chrome 132 post says: "From Chrome 132, the API" is available on Android and in WebViews [7]. The blink-dev intent thread adds that apps hosting a WebView "will need to implement WebChromeClient#onShowFileChooser()" for the picker functions, and that files handed over that way "are considered to have edit permissions" [8]. So an Android PWA in Chrome can open and write back a file or folder with a handle, but a self-made Kotlin WebView shell must implement the chooser itself. The web-features page shows Chrome Android as 132 [6]; caniuse tables I saw disagreed, so test on a device before depending on it. Directory and watch behaviour on Android in Chrome is unverified here (early bug reports of unresponsive large-folder opens were listed in [8]). No Android phone is on record, so this is emulator-only today.

### ALT-07 · PWA on iOS: storage is best-effort unless persisted; OPFS is the only real file store  `[confirmed]`
WebKit's policy (Safari 17 and iOS 17 onward): by default "all origins use a best-effort mode, which means their persistence is not guaranteed and their data can be evicted", eviction is least-recently-used by last user interaction, and an origin can ask for persistence with `StorageManager.persist()`, where "WebKit currently grants a request based on heuristics like whether the website is opened as a Home Screen Web App" [10]. A Home Screen web app has the same origin and overall quota as in the browser; for non-browser apps the overall quota is up to 20% of disk, per origin limits differ [10]. MDN adds that in Safari "If an origin has no user interaction, such as click or tap, in the last seven days of browser use, its data created from script will be deleted" [11]; the Home Screen exemption from that rule is widely reported but I found no Apple statement (forum threads said the same). OPFS gives private files with a sync access handle in workers [12], which suits an indexed cache, not the owner's real documents. Service-worker offline works for the app shell; on iOS, treat any user data held only in the PWA as disposable.

### ALT-08 · PWA integration on Android is real, on iOS it is thin  `[likely]`
web.dev describes the file handling API as "experimental" (manifest `file_handlers`, installed PWAs), notes the Web Share API exists on Android, iOS, iPadOS, Windows and ChromeOS, and says URL capture is automatic on Android WebAPK and not possible for iOS Home Screen PWAs [14b]. A late-2025 note found in search says iOS Safari does not support Web Share Target (WebKit bug 194593, open since 2019) while Chrome has since about 2019 [secondary, not saved]. So "Open in Marxy" from the Files app or the share sheet works for an Android PWA and not for an iPhone PWA. I did not confirm the current Chrome status of `file_handlers` on Android.

### ALT-09 · Tauri's plugin model already puts Swift/Kotlin beside Rust  `[confirmed]`
The Tauri 2 plugin docs say plugins "can run native mobile code written in Kotlin (or Java) and Swift", with an Android plugin as a Kotlin class extending `app.tauri.plugin.Plugin` and an iOS plugin as a Swift class callable from Rust or JavaScript [9]. This is the route by which a missing security-scoped bookmark or SAF tree plugin would be written for Marxy. It is the same amount of native code as a Capacitor plugin, with the Rust crates still reachable. (Maturity, version and shipped apps are vector 01's.)

### ALT-10 · Obsidian mobile is Capacitor; its iOS vault is confined to the app and its iCloud folder  `[confirmed]`
An Obsidian developer on the forum answers "Yes, its Capacitor" and says most things work the same on both platforms "as they don't depend on Electron" [15]. On the iOS file model, the forum thread titled "Full File System Access For The iOS App" has the reply "No, you cannot pick an arbitrary location. This limitation is due to iOS sandboxing and the way Obsidian access files (a whole vault at time)" and users complain they can only load vaults from iCloud Drive/Obsidian or via Obsidian Sync [16]. Lesson: choosing Capacitor did not give Obsidian a broader file model; the model is the platform's and the app's access pattern (a whole vault at once). Marxy is a per-file reader, which suits Files-app "Open in" and the document picker better than a vault.

### ALT-11 · Logseq mobile (Capacitor) hit the same walls, plus plugin bugs  `[likely]`
Forum and GitHub threads (2022 to 2024) say Logseq's graph must live in Logseq's own iCloud folder on iOS, that the document picker cannot open a read-write folder whose parent is read-only, and that `Filesystem.readdir` failed on an iCloud path that worked on Android. Its Android build used SAF and had asked for "Manage All Files". Secondary sources, newest 2024; I did not read the current Logseq code. Not saved as sources.

### ALT-12 · Joplin, Standard Notes, AppFlowy: shared core, separate mobile UI  `[confirmed]` (Joplin) / `[likely]` (Standard Notes and AppFlowy)
Joplin: "The desktop, mobile and CLI applications have the same architecture and mostly the same backend. The main difference is for the UI" and "The mobile application is developed using React Native" [17]. Standard Notes shares the SNJS client library across web, Electron desktop and a React Native mobile app `[likely]` (GitHub READMEs, secondary, not saved). AppFlowy puts a Rust core behind a Flutter UI via FFI, built as a static library for iOS and a shared library for Android, with a mobile-specific UI layer `[likely]` (docs mirrors, secondary, not saved). None of the three shipped the desktop webview UI unchanged on a phone (the Joplin part is `[confirmed]`; the other two rest on the `[likely]` statements above). Obsidian and Logseq are the only two in the set that did, and both are Capacitor.

### ALT-13 · Other frameworks need a UI rewrite  `[likely]`
React Native with uniffi-bindgen-react-native lets Rust be called from TypeScript, but it runs Hermes with native views, so CodeMirror 6, typeset and the whole DOM-based front end would not run (a webview component would host them, which reduces to Capacitor with extra layers). The uniffi RN project is active (0.31.0 series in 2026, adding Node and WASM flavours) [13]. Dioxus 0.7 added iOS and Android targets and uses the native webview via Wry, but is a Rust UI framework, so Marxy's TypeScript front end would not be reused (docs.rs and mirror pages, alpha-era notes called Android "quite experimental"; secondary). I did not research Lynx, Slint or Flutter-webview in depth: each either replaces the UI or adds a webview layer with fewer file plugins than Capacitor. Electron has no mobile target.

### ALT-14 · The browser build already shows what a PWA would lose  `[confirmed]`
From Marxy's own `Shell` documentation: 7z, bzip2 and xz are not read in the browser build, a compressed tar is walked to 256 MB there versus 1 GB on desktop, and `imageFacts` can decode TIFF, EXR, JXL and others only in the Rust shell (`show: 'decoded'`). Counting the `Shell` methods that need native code beyond plain file read/write gives 14: `imageFacts`, `imageSize`, `listArchive`, `readArchiveEntry`, `readArchiveHeads`, `tablesOpen`, `tablesRows`, `tablesBlob`, `searchContent`, `watch`, `fetchRemoteImage`, `clipboardTypes`, `clipboardRead` and `clipboardWriteItem` (my judgement from reading the interface; the 63 registered commands are counted from `build.rs`). Watching, `searchContent` over folders and `realPath` have no web equivalent beyond an in-memory shell. A PWA is therefore a reduced Marxy (Markdown, code, PDF, basic images), not the whole reader [local: `packages/shell-api/src/index.ts`, read 2026-12-17].

### ALT-15 · The stock `@capacitor/filesystem` plugin has no persisted picked folders  `[likely]`
Split out of ALT-04. The stock `@capacitor/filesystem` plugin covers only the app sandbox and shared directories, with no persisted picked folders `[likely]`: this is from general knowledge of the plugin and I did not save its docs, so it is unverified against a primary page. It is why the picker and File Manager plugins in ALT-04 matter.

## Options compared
| Option | Reuses Rust shell | File access (iOS / Android) | Effort | Risk | Verdict |
|---|---|---|---|---|---|
| **Tauri 2 mobile** (baseline) | Yes, all commands and crates | Needs own bookmark / SAF plugin (Swift, Kotlin) | Medium: new `Shell` file model, plugins | Mobile plugins younger than Capacitor's; vector 01 rates maturity | **Main route** |
| **Capacitor 9** | No: rewrite or hand-bridge Rust | Mature picker + bookmark (8.1.0+); persisted folders in a paid plugin [4][4b] | High: third `Shell` implementation, rewrite or bridge the 14 members that need native code beyond plain file read/write (the archive, table, image, search and watch members, plus `fetchRemoteImage` and the three multi-representation clipboard members; ALT-14), custom scheme handlers | Paid dependency; no mature or shipped Rust precedent [ALT-03]; Xcode 27 gate | **Fallback** if Tauri file plugins fail |
| **PWA** (browser build, installed) | No (WASM at best) | iOS: `<input type=file>` and OPFS only; Android Chrome 132+: handles | Low: needs an OPFS/picker shell | iOS eviction; no Share Target or file handler on iOS [ALT-05][ALT-07][ALT-08] | **Spike and Android bonus**, not the iPhone route |
| **Native shell** (WKWebView / WebView + uniffi) | Yes via uniffi, by hand | Full native APIs | Very high: two apps, bridging, scheme handlers, Swift and Kotlin both written | Rebuilds what Tauri/Capacitor provide | Dismiss |
| **React Native + uniffi-bindgen-react-native** | Yes (uniffi) | Native, good | UI rewrite | Webview needed for editor; project still pre-1.0 [13] | Dismiss |
| **Flutter / Lynx / Dioxus / Slint** | Dioxus only (Rust UI) | Varies | UI rewrite | Large; Dioxus Android "experimental" in alpha docs | Dismiss |
| **Electron** | n/a | No mobile target | n/a | n/a | Not applicable |

## Open questions
- Does `tauri-plugin-dialog` / `tauri-plugin-fs` on iOS return security-scoped URLs and keep access across launches? If yes, Capacitor's one advantage vanishes (vectors 01, 02).
- Is the Capawesome File Manager licence acceptable under Marxy's dependency allow-list and licence gate if Capacitor is ever used? (Not read: its price.)
- Chrome on Android: does `showDirectoryPicker` give stable recursive access, and what are the write semantics of `FileSystemWritableFileStream` against a SAF provider? Needs a device (none on record) or emulator.
- Whether a Home Screen PWA on current iOS (iOS 26) is exempt from the 7-day script-storage cleanup; no Apple statement found.
- WASM feasibility of Marxy's Rust readers (image, 7z, xlsx, SQLite) and their size; not measured.

## Cross-links
- 01 (Tauri mobile): maturity, shipped Tauri apps, plugin parity, custom schemes on mobile.
- 02 and 03 (iOS and Android files): the path-to-URI change that applies to every route; bookmark and SAF details.
- 04 (webviews): PWA spike and Capacitor both run in WKWebView and Android WebView, so the same limits apply.
- 05 (Rust on mobile): whether the crates build; decides how costly leaving Rust would be.
- 06 (touch UX): the PWA spike is the quickest way to test CodeMirror on the iPhone.
- 07 (distribution): Capacitor 9 needs Xcode 27 and Node 24; a PWA needs no signing or review.

## Sources
1. Support Policy, Capacitor — https://capacitorjs.com/docs/main/reference/support-policy (accessed 2026-12-17) — v9 Active 2026-11-30, v8 Maintenance, minimum Node, Xcode, iOS 16, Android API 26.
2. Updating from Capacitor 8 to 9, Capacitor — https://capacitorjs.com/docs/updating/9-0 (accessed 2026-12-17) — Cordova layer optional.
3. Capacitor Configuration, Capacitor — https://capacitorjs.com/docs/config (accessed 2026-12-17) — `iosScheme`, `androidScheme`, `hostname`.
4. Custom Native iOS Code, Capacitor — https://capacitorjs.com/docs/ios/custom-code (accessed 2026-12-17); and Custom Native Android Code — https://capacitorjs.com/docs/android/custom-code (accessed 2026-12-17) (cited as [5]).
4a. File Picker plugin, Capawesome — https://capawesome.io/docs/sdks/capacitor/file-picker/ (accessed 2026-12-17) — `pickDirectory()` bookmark (8.1.0), `readData` warning.
4b. File Manager plugin, Capawesome — https://capawesome.io/docs/sdks/capacitor/file-manager/ (accessed 2026-12-17) — persisted directories, license key, URI interoperability.
5. See 4.
6. File system access, web-features explorer — https://web-platform-dx.github.io/web-features-explorer/features/file-system-access (accessed 2026-12-17) — support table, Safari opposed, Chrome Android 132.
7. New in Chrome 132, Google — https://developer.chrome.com/blog/new-in-chrome-132 (accessed 2026-12-17) — File System Access on Android and WebView.
8. Intent to Ship: File System Access on Android and WebView, blink-dev — https://groups.google.com/a/chromium.org/g/blink-dev/c/x3IcFv2jY6c/m/HxuEfzBHAAAJ (accessed 2026-12-17) — `onShowFileChooser`, edit permission.
9. Mobile Plugin Development, Tauri — https://v2.tauri.app/develop/plugins/develop-mobile/ (accessed 2026-12-17) — Kotlin and Swift plugins, Rust-first.
10. Updates to Storage Policy, WebKit — https://webkit.org/blog/14403/updates-to-storage-policy/ (accessed 2026-12-17) — quotas, best-effort, `persist()` heuristics.
11. Storage quotas and eviction criteria, MDN — https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria (accessed 2026-12-17) — Safari seven-day rule.
12. Origin private file system, MDN — https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system (accessed 2026-12-17) — `createSyncAccessHandle`.
13. Introducing Uniffi for React Native, Mozilla — https://hacks.mozilla.org/2024/12/introducing-uniffi-for-react-native-rust-powered-turbo-modules/ (accessed 2026-12-17) — uniffi to React Native Turbo Modules; 0.31.0-series status from a release feed search (secondary).
14. `packages/shell-api/src/index.ts`, local checkout (read 2026-12-17) — browser-build limits quoted in ALT-14. 14b: OS Integration, web.dev — https://web.dev/learn/pwa/os-integration (accessed 2026-12-17) — file handling "experimental", Share API, iOS URL capture (the saved copy is a Polish translation).
15. What technology obsidian mobile is developed with?, Obsidian Forum — https://forum.obsidian.md/t/what-technology-obsidian-mobile-is-developed-with/40125 (accessed 2026-12-17) — "Yes, its Capacitor".
16. Full File System Access For The iOS App, Obsidian Forum — https://forum.obsidian.md/t/full-file-system-access-for-the-ios-app-open-existing-vault-folder/28266 (accessed 2026-12-17) — arbitrary location not possible.
17. Joplin architecture spec — https://joplinapp.org/help/dev/spec/architecture (accessed 2026-12-17) — shared backend, React Native mobile.
