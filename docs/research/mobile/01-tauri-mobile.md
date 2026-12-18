---
corpus: mobile
id: 01
slug: tauri-mobile
prefix: TAU
title: Tauri 2 on iOS and Android
researched: 2026-12-17
confidence: medium
volatility: fast
status: active
keywords: [tauri 2, ios, android, mobile plugin, swift, kotlin, RunEvent::Opened, file associations, custom protocol, wry, dialog, single-instance, multi-window, safe area]
---

# 01 · Tauri 2 on iOS and Android

> Can Marxy's Tauri 2 app (Tauri 2.12 pinned in Cargo.toml, 2.13.1 current) build for iOS and Android, and how far will it get? The framework side is further along than its reputation: file associations, `RunEvent::Opened`, multiple windows and a way for native plugins to present UI all landed on mobile in 2.11 to 2.13. The shell's shape is the problem, not Tauri. The `dialog` plugin returns `content://` URIs (Android) and `file://` URLs (iOS) rather than paths, and Marxy's own commands (`std::fs`, `notify`, `realPath`, `readDir`) assume paths. A Tauri build is feasible; a path-based `Shell` on top of it will not work without a URI-aware file layer, which is a custom Swift/Kotlin plugin job.

## TL;DR
- Tauri 2.13.1 is current (blog post of 7 Dec 2026). Mobile is supported but still second-class: official docs call the plugin set thin, and I found no named, verified app shipping a desktop Tauri codebase to both stores (TAU-12).
- Of Marxy's three plugins only `dialog` and `clipboard-manager` run on mobile, and the clipboard one is plain text only. `single-instance` is desktop-only; `RunEvent::Opened` plus file associations replace it on mobile (TAU-03, TAU-04, TAU-05).
- The custom schemes `marxy-file:` and `marxy-remote:` should work: iOS uses `<scheme>://localhost`, Android uses `http://<scheme>.localhost`, both already in Marxy's CSP. Media over a custom scheme on iOS (Range requests) is the risk (TAU-07, TAU-08).
- The dialog plugin's file access is weak for an editor. Android uses `ACTION_GET_CONTENT` with no persisted permission. iOS offers `scoped` (open in place) or `copy`. Neither gives a path, so `readFile(path)`, `writeFileAtomic`, `watch` and `realPath` need a new native file plugin, custom or adapted from the community `tauri-plugin-android-fs` on Android (TAU-05, TAU-06, TAU-10; 03 ANF-14).
- The window model is one webview. Window APIs are "exposed" but several are ignored. Safe-area and keyboard handling are on the front end (TAU-09, TAU-11).

## Recommendation for this setup
1. **Try Tauri mobile first, as a spike, on the MacBook for iOS.** iOS builds need full Xcode on macOS [12]. Android builds work on the Windows hub (Android Studio, `JAVA_HOME`, `ANDROID_HOME`, `NDK_HOME`, four Rust targets) [12]. Run `tauri ios init` and `tauri android init` in `apps/desktop`, with the `Shell` front end unchanged.
2. **Ignore the Rust command surface at first.** Gate desktop-only plugins and commands with `#[cfg(desktop)]` (single-instance, notify watcher, Windows and macOS clipboard modules). Boot with a `memory.ts`-like shell backed by a few commands, to see that the front end, CSP, `marxy-file:` and IPC work in WKWebView and Android WebView.
3. **Plan for a `Shell` that is not path-based on mobile.** Treat the picked file as a handle (URI string) and add a small plugin per platform, custom or adapted from the community crate `tauri-plugin-android-fs` (listed on awesome-tauri; SAF file access on Android; see 03 ANF-14) as a reference or candidate (TAU-10): iOS Swift (`UIDocumentPicker` open in place, security-scoped bookmark stored, read and write through `NSFileCoordinator`), Android Kotlin (`ACTION_OPEN_DOCUMENT` plus `takePersistableUriPermission`, `ContentResolver` streams). Vectors 02 and 03 define the contract. Do not rely on `plugin-dialog` as the picker for an editor.
4. **Use `RunEvent::Opened` plus `bundle.fileAssociations`** (already in `tauri.conf.json`) for "Open in" and share-sheet opens, and store cold-start URLs in managed state as the guide shows (TAU-04).
5. Pin Tauri to 2.13.x, not the 3.0 alphas (tauri 3.0.0-alpha.7 appeared 13 Dec 2026, TAU-01). Reasons: 2.11 to 2.13 contain the mobile work Marxy needs, and 3.0 breaks the Android entry (`android_binding!` moved to `tauri_runtime_wry`).
6. What I would not do: keep `file://`-style paths through `std::fs` on Android; ship the dialog plugin's `copy` mode for an editor (it silently edits a copy); build for mobile before the front end passes in a phone-sized browser (that is vector 06's job).

## Findings

### TAU-01 · Versions and release state, Dec 2026  `[confirmed]`
Tauri 2.13 was announced on 7 Dec 2026 [1]; docs.rs lists tauri 2.13.1 as latest [2]. The 2.13 MSRV is Rust 1.92 [1], and the dialog and clipboard plugin pages ask for Rust 1.94 [3][4]. Marxy pins `tauri = "2.12"`, so cargo will take 2.13.x on update. The repository's release list shows `tauri v3.0.0-alpha.7` dated 13 Dec [5], and 3.0.0-alpha.0 moved `android_binding!` to `tauri_runtime_wry` (secondary summary [20]). Treat 3.0 as not ready. A dated version table for Marxy's ceiling: Tauri 2.13.1, wry 0.58.2 [6][7], tauri-plugin-dialog 2.7.1 [8], tauri-plugin-fs 2.5.1 [9].

### TAU-02 · Mobile maturity: what 2.11 to 2.13 changed  `[confirmed]`
The core changelog records, for 2.11.0, file association implemented for Android and iOS and `RunEvent::Opened` triggered on Android [10]; multiple windows on Android (activity embedding) and iOS (scenes) [10]; suspend and resume events propagated on mobile. 2.11.1 exposed monitor APIs on mobile. 2.12 fixed Android crashes (activity destroyed, permission requests) and made `AppHandle::exit` finish the activity [10]. 2.12.3 marked iOS Swift entry points public for Xcode 27 release builds, and 2.13.0 made `tauri android dev` work on Android 17 [10]. The pattern is a steady stream of mobile fixes in minor releases; the 2.0 release candidate post had already said feature parity would come "in minor releases" (secondary search summary; not saved) `[likely]`. `[likely]` that mobile is usable for an owner's own devices but not as polished as desktop.

### TAU-03 · Toolchain: what the build needs  `[confirmed]`
iOS needs full Xcode on macOS, the Rust targets `aarch64-apple-ios`, `x86_64-apple-ios` and `aarch64-apple-ios-sim`, and CocoaPods from Homebrew [12]. Android needs Android Studio with SDK Platform, Platform-Tools, NDK (side by side), Build-Tools and Command-line Tools; `JAVA_HOME` is Android Studio's bundled JBR; `ANDROID_HOME` and `NDK_HOME` are set; four Android Rust targets are added [12]. The page gives no version numbers. The config reference defaults, `bundle > iOS > minimumSystemVersion = "15.0"` and `bundle > android > minSdkVersion = 24`, were read in a fetch summary and not saved `[likely]`. Multi-window needs iOS 13+ and Android 12L (API 32)+ [13]. A practitioner account of a Tauri 2 iOS companion app lists "No Account for Team" signing failures, a dev server that must bind to the LAN (`host: true` in Vite), Local Network permission, and re-signing every 7 days on a free Apple account [14] (secondary). Commands are `tauri ios|android init|dev|build`; `tauri ios build -t aarch64` produces the IPA [14].

### TAU-04 · File open events: `RunEvent::Opened` replaces `args` and single-instance on mobile  `[confirmed]`
The mobile file-associations guide says "When a file is opened with your app, Tauri emits a RunEvent::Opened event containing the file URLs. This event is available on macOS, iOS, and Android." [15]. The recipe: handle `RunEvent::Opened { urls }` in the `run` callback, push the URLs into managed state, expose an `opened_urls` command for cold start, and emit an `opened` event for warm opens [15]. Declare types in `bundle.fileAssociations`; the CLI writes `CFBundleDocumentTypes`/`UTExportedTypeDeclarations` on iOS and intent filters on Android, with `androidIntentActionFilters` of Send, SendMultiple, View [15]. Marxy's existing `fileAssociations` block already uses `ext`, `contentTypes`, `role`, `rank` and `exportedType`, so it is the right shape; the iOS-specific parts (`contentTypes` uses UTIs like `public.log`) will be reused as-is, `[unverified]` whether every entry is valid on iOS. One user report says adding `CFBundleDocumentTypes` by hand broke `tauri dev` (search summary, unresolved) so let the generator write it. **What the guide does not say:** whether the iOS URL is security-scoped and when access must be started. Treat it as `[unverified]` and test: the `fs` plugin starts scoped access itself only for URLs passed through it [9].

### TAU-05 · Official plugins on mobile  `[confirmed]`
Plugin matrix, from the plugin index and plugin pages [16][3][4][9][17][18]:
| Plugin | Android | iOS | Note |
|---|---|---|---|
| dialog | yes | yes | no folder picker; Android returns content URIs, iOS `file://` URLs [3] |
| clipboard-manager | yes | yes | "Only plain-text content support" on mobile [4]; Marxy's multi-representation clipboard cannot work |
| fs | yes | yes | access "restricted to Application folder by default" [9]; `watch` is behind a feature and backed by `notify` [19] |
| opener | yes | yes | open URLs and files in other apps |
| deep-link | yes | yes | URLs only (custom schemes, App/Universal Links), config-only registration on mobile [17] |
| single-instance | no | no | the docs register it under `cfg(desktop)` [18] |
| window-state | no | no | not marked for mobile in the plugin index [16] |
The plugin index page's check marks did not survive extraction; statuses for dialog, clipboard-manager, fs, opener, deep-link come from each plugin's page and the index asterisks [16]. Marxy has no use for `window-state` anyway.

### TAU-06 · The dialog plugin's pickers  `[confirmed]`
Dialog returns "On Android, content URIs are returned." and "On iOS, a file://<path> URIs are returned." [3]; folder picking is not supported on either [3]. The JS API has `fileAccessMode`: `copy` copies or moves the file to the app sandbox; `scoped` keeps it in place with security-scoped access "automatically managed" [8][21]. On Android the picker uses `Intent.ACTION_GET_CONTENT` (code comment "TODO: ACTION_OPEN_DOCUMENT ??") and save uses `ACTION_CREATE_DOCUMENT`; neither takes a persistable URI permission [22]. Consequence: a picked Android file is readable now, but not after a restart, and a save dialog gives one write target without a way to later reopen it. The iOS document picker path returns URLs without copying [23]; the PHPicker/image path copies into Caches [23].

### TAU-07 · The fs plugin on mobile  `[confirmed]`
On iOS, `fs` "will automatically start accessing a security-scoped resource if the path is a file URL" and the caller must call the stop function [9]; on Android its `open` goes through `ContentResolver` and a comment in lib.rs says create and create_new have no Android equivalent, since whether a missing file is created depends on the content provider [19]. So reads and writes of picked URIs can go through the fs plugin, but that is plugin-fs's API, not Marxy's `std::fs`-based commands. The `watch` module is gated only by the cargo feature `watch` [19]; `[unverified]` that it does anything for content URIs. Expect no change notification for provider files on either OS, and design `watch` as stat-on-focus polling (vector 02/03).

### TAU-08 · Custom URI schemes on WKWebView and Android WebView  `[confirmed]`
Tauri's `register_uri_scheme_protocol` docs: origin is `http://<scheme_name>.localhost/<path>` on Windows and Android by default, and "macOS, iOS and Linux: <scheme_name>://localhost/<path>" [24]. `useHttpsScheme` switches Windows and Android to `https://<scheme>.localhost` [10]. Android has no custom protocol API, so wry intercepts requests; wry 0.58.1 added `with_custom_protocol_host` to serve from `https://<host>` instead [7][6]. Marxy's CSP already lists both `marxy-file:` and `http://marxy-file.localhost` (and the `marxy-remote` pair, plus `ipc:` and `http://ipc.localhost`), which is the right set for iOS plus Android (HTTP) as long as `useHttpsScheme` stays false. Two things to verify in a spike: (a) 2.11.1 fixed the custom-protocol .localhost origin handling on Windows and Android [10], so test on 2.13.1 not older; (b) the app's own origin on Android is `http(s)://tauri.localhost` unless `androidTauriProtocolHostname` is set, which also changes IndexedDB and localStorage origin [1]. Range requests: WebKit has long-standing bugs about WKURLSchemeHandler requests lacking Range headers (WebKit bug 203302, secondary search summary) `[likely]` and Tauri has had range/streaming issues with large media (issue threads, summary only) `[likely]`: audio and video through `marxy-file:` on iOS may fail to seek or play; plan a blob/`<audio src>` fallback or serve whole files for small media only. 2.13 only fixed Linux media over `asset://` [1], not iOS.

### TAU-09 · Window model on mobile  `[confirmed]`
One webview fills the screen. The multi-window PR states "All window APIs are now exposed on mobile too. Some of them are still ignored though (like setting a title)." [25]. So `setTitle`, `setFullscreen`, size and minimum size calls will not throw but do nothing useful, and `minWidth`/`minHeight` in `tauri.conf.json` do not apply. Marxy's `Shell` already has `setTitle` and `setFullscreen`; keep them as no-ops. `onCloseRequested` has no equivalent for a swipe-away; use the 2.11 `Suspended`/`Resumed` events and the page's `visibilitychange`/`pagehide` for save-on-leave `[likely]`. Multi-window needs Android 12L+ and iOS 13+ and manual setup (split rules, scene delegate) [13]. iPad Stage Manager windows and Android split screen would use this; not needed for a first build. On Android 16+, the back callback is enabled only while the WebView can go back or a listener is registered [1], so register a back-button listener if Marxy wants Back to close panels.

### TAU-10 · Writing native mobile plugins  `[confirmed]`
The plugin guide: Kotlin plugins extend `Plugin(activity)` annotated `@TauriPlugin`, commands are `@Command fun x(invoke: Invoke)` with `@InvokeArg` classes and `invoke.resolve(JSObject)`; Swift plugins subclass `Plugin` in a Swift package with `@objc public func x(_ invoke: Invoke) throws`, `Decodable` args, `invoke.resolve([...])`; Rust calls them through `run_mobile_plugin("name", payload)` [26]. "On Android native commands are scheduled on the main thread", so blocking IO goes on `Dispatchers.IO` [26]. Plugins emit events with `trigger` and JS listens with `addPluginListener`, gated by a capability [26]. A plugin can present UI: 2.13 adds `run_mobile_plugin_with_webview` so the native side gets `invoke.viewController` (iOS) or `invoke.activity` (Android), with `Invoke.presentingViewController()` and `Plugin.presentingActivity(invoke)` [1]. On Android, `startActivityForResult` and `startIntentSenderForResult` are tied to the calling activity [1]. The existing dialog plugin is the template: `showFilePicker` is a `run_mobile_plugin` call [8]. The community crate `tauri-plugin-android-fs` (listed on awesome-tauri) covers Android SAF file access and is a reference or candidate to adapt; chapter 03 ANF-14 discusses it. A Marxy file plugin would add: iOS `UIDocumentPickerViewController(forOpeningContentTypes:asCopy:false)` with a stored bookmark and `NSFileCoordinator`; Android `ACTION_OPEN_DOCUMENT` with `takePersistableUriPermission`, `ContentResolver.openFileDescriptor("rw")`, and a returned handle string. A community crate `tauri-plugin-ios-bookmark` exists as a pattern for bookmarks (iOS only, third party, 0.1.x) [27]. Effort, if custom or adapted from that crate: roughly two small plugins of a few hundred lines each, `[likely]`; not measured.

### TAU-11 · Safe areas, keyboard, first paint  `[likely]`
Tauri gives no safe-area or keyboard API. Secondary sources: without `viewport-fit=cover` the `env(safe-area-inset-*)` values are 0; the bottom inset stays applied while the software keyboard is up (WebKit bug 217754); community plugins `tauri-plugin-ios-webview-insets` and `tauri-plugin-ios-keyboard` exist; WebKit bugs 301108 and 300523 report `viewport-fit=cover` problems on iOS 26 (search summaries, not saved). wry 0.57.0 made the iOS webview follow the system background colour so it no longer flashes white [7]. Marxy's `backgroundColor: "#000000"` and `visible: false` window flags are desktop concepts; set the app background in CSS and `<meta name="viewport" content="..., viewport-fit=cover">`. Vector 04 and 06 own the detail.

### TAU-12 · Shipped apps running a desktop Tauri codebase on mobile (Q-11)  `[absence]`
I found no named, verified app that ships a desktop Tauri 2 codebase to both iOS and Android stores, with a write-up. Anecdotal claims exist (tool apps on Google Play from a Japanese studio, WebView apps passing review) but no names or sources I could verify. The one practitioner account found is a single-developer iOS companion app: all HTTP in Rust, polling, secrets stored in a JSON file because Keychain wiring was missing, WebView crashes when the Rust backend panics, and the advice to test production builds early since dev mode hides issues [14] (secondary). A review judged mobile plugin support as "genuinely behind desktop" (secondary search summary). So the lesson is the one in this chapter, not an app's.
**Searched:** WebSearch "Tauri iOS app shipped App Store Tauri 2 mobile production app lessons learned"; WebSearch "built with Tauri iOS app App Store Android Google Play ... Show HN"; WebSearch "Tauri mobile apps built with Tauri 2 on App Store Google Play showcase". Not searched: the Tauri Discord, GitHub Discussions showcase, awesome-tauri list. Vector 08 should cover these.

### TAU-13 · What the current Marxy Rust shell needs for a mobile build  `[likely]`
Read from `Cargo.toml` and `tauri.conf.json` (checkout of 17 Dec 2026). Desktop-only today: `tauri-plugin-single-instance`; `webview2-com`, `windows` (cfg windows); `objc2*` NSPasteboard (cfg macos, so on iOS it must be a new module or dropped); `libc` O_NOFOLLOW (cfg unix, fine on both); `notify` 8 (compiles for Android/iOS but gives nothing on provider files); `rusqlite` with `bundled` needs a C compiler per target, which the NDK and Xcode provide. `ureq` with `native-tls-no-default` and the comment about Security.framework/OpenSSL: on Android native-tls needs OpenSSL, which is a build problem; vector 05 should check it. `bundle.targets` lists only dmg, appimage, deb, nsis, which do not affect mobile. `bundle.fileAssociations` apply to iOS and Android. The one-window `app.windows[0]` with `visible:false`, size and min size is desktop-shaped.

## Options compared
| Option | Fit | Cost | Risk | Verdict |
|---|---|---|---|---|
| Tauri 2.13 mobile, current Rust shell with `cfg(desktop)` gating | front end and CSP reused; Rust commands mostly reused | low to start, medium to finish | path-based file model does not fit; media on iOS | start here, as a spike |
| Tauri mobile plus custom Swift/Kotlin file plugin (handles, bookmarks, SAF) | fits editor semantics | two small native plugins | owner writes Swift/Kotlin; iOS needs the Mac | the real target if the spike passes |
| Tauri mobile with `plugin-dialog` `scoped`/`copy` only | read-only viewing works | lowest | silent edits to copies (copy), no persistence (Android) | viewer only |
| Tauri 3.0 alpha | none yet | migration | alpha, Android entry changed | no |

## Open questions
- Does `RunEvent::Opened` on iOS hand over a URL the app may read, and is scoped access already started? Needs a device test (the owner's iPhone with a dev build).
- Do `marxy-file:` media loads survive Range and large files in WKWebView and Android WebView (4.x MiB images are fine; audio and video are the risk)?
- Does `tauri android` work from Windows with the NDK for Marxy's crates (`rusqlite` bundled, `ureq`)? Vector 05.
- How much of the 63 commands compile unmodified for `aarch64-apple-ios` and Android targets? Needs a `cargo check --target` run, which this read-only pass could not do.
- Whether the Tauri GitHub open-issue list has blockers for the dialog and fs plugins on mobile. I could not query GitHub issues directly; no issue numbers are cited.

## Cross-links
- 02 iOS files and 03 Android files: the handle model and bookmarks a custom plugin must implement (TAU-06, TAU-10).
- 04 mobile webviews: safe areas, keyboard, Range and media, `viewport-fit` (TAU-08, TAU-11).
- 05 Rust crates on mobile: `ureq`/native-tls on Android, `rusqlite` bundled, `notify` (TAU-13).
- 07 distribution: Xcode on the Mac only, signing team (`bundle > iOS > developmentTeam`), Android builds on Windows (TAU-03).
- 08 alternatives: Q-11 shipped apps (TAU-12), whether Capacitor's picker and `Filesystem` plugins beat writing the two plugins above.

## Sources
1. Announcing Tauri 2.13 (7 Dec 2026), Tauri — https://v2.tauri.app/blog/tauri-2.13/ (accessed 2026-12-17) — MSRV 1.92, `RunEvent::ActivityRequested`, `androidTauriProtocolHostname`, `run_mobile_plugin_with_webview`.
2. tauri `RunEvent` on docs.rs — https://docs.rs/tauri/latest/tauri/enum.RunEvent.html (accessed 2026-12-17) — latest version 2.13.1 (the docs.rs page is saved).
3. Dialog plugin guide, Tauri — https://v2.tauri.app/plugin/dialog/ (accessed 2026-12-17) — content URIs, `file://`, no folder picker, Rust 1.94.
4. Clipboard plugin guide, Tauri — https://v2.tauri.app/plugin/clipboard/ (accessed 2026-12-17) — plain text only on mobile.
5. tauri releases, GitHub — https://github.com/tauri-apps/tauri/releases (accessed 2026-12-17) — `tauri v3.0.0-alpha.7` published 13 Dec 2026, confirmed from the GitHub releases API (the HTML page is saved only as a summary).
6. wry `custom_protocol_workaround.rs` (0.58.2), docs.rs — https://docs.rs/crate/wry/latest/source/src/custom_protocol_workaround.rs (accessed 2026-12-17) — Android has no custom protocol API; host mapping.
7. wry CHANGELOG, GitHub — https://raw.githubusercontent.com/tauri-apps/wry/dev/CHANGELOG.md (accessed 2026-12-17) — 0.58.1 `with_custom_protocol_host`, 0.57.0 iOS background colour.
8. `@tauri-apps/plugin-dialog` JS reference — https://v2.tauri.app/reference/javascript/dialog/ (accessed 2026-12-17) — `FileAccessMode` copy/scoped.
9. tauri-plugin-fs 2.5.1 `ios.rs`, docs.rs — https://docs.rs/crate/tauri-plugin-fs/2.5.1/source/src/ios.rs (accessed 2026-12-17) — security-scoped start/stop; and File system plugin guide, https://v2.tauri.app/plugin/file-system/ — "Access is restricted to Application folder by default."
10. tauri core CHANGELOG, GitHub — https://raw.githubusercontent.com/tauri-apps/tauri/dev/crates/tauri/CHANGELOG.md (accessed 2026-12-17) — 2.11 to 2.13 mobile items, `useHttpsScheme`.
11. Reserved (no source).
12. Prerequisites, Tauri — https://v2.tauri.app/start/prerequisites/ (accessed 2026-12-17) — Android Studio, NDK, JBR, Rust targets, Xcode on macOS.
13. Multi-Window on Mobile, Tauri — https://v2.tauri.app/learn/mobile-multiwindow/ (accessed 2026-12-17) — "Multi-window requires Android 12L (API 32)+ and iOS 13+."
14. Building an iOS App with Tauri: A Practical Guide (practitioner blog) — https://juancrg90.me/posts/building-ios-app-with-tauri/ (accessed 2026-12-17) — signing, dev server, 7-day resign, Keychain gap.
15. File Associations on Mobile, Tauri — https://v2.tauri.app/learn/mobile-file-associations/ (accessed 2026-12-17) — `RunEvent::Opened` on macOS, iOS, Android; cold-start recipe.
16. Plugins index, Tauri — https://v2.tauri.app/plugin/ (accessed 2026-12-17) — platform matrix (symbols lost in extraction).
17. Deep Linking plugin, Tauri — https://v2.tauri.app/plugin/deep-linking/ (accessed 2026-12-17) — URLs only; mobile needs config registration.
18. Single Instance plugin, Tauri — https://v2.tauri.app/plugin/single-instance/ (accessed 2026-12-17) — registered under `#[cfg(desktop)]`.
19. tauri-plugin-fs 2.5.1 `lib.rs`, docs.rs — https://docs.rs/crate/tauri-plugin-fs/2.5.1/source/src/lib.rs (accessed 2026-12-17) — `watch` feature, Android ContentResolver mode comment.
20. tauri 3.0.0-alpha.0 release notes (secondary, search summary) — https://newreleases.io/project/github/tauri-apps/tauri/release/tauri-v3.0.0-alpha.0 (accessed 2026-12-17) — `android_binding!` moved. Not saved.
21. Same page as 8.
22. tauri-plugin-dialog Android `DialogPlugin.kt`, GitHub — https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/dialog/android/src/main/java/DialogPlugin.kt (accessed 2026-12-17) — `ACTION_GET_CONTENT`, `ACTION_CREATE_DOCUMENT`.
23. tauri-plugin-dialog iOS `FilePickerController.swift`, GitHub — https://raw.githubusercontent.com/tauri-apps/plugins-workspace/v2/plugins/dialog/ios/Sources/FilePickerController.swift (accessed 2026-12-17) — document picker vs. PHPicker copy (read via fetch summary).
24. `Builder::register_uri_scheme_protocol`, docs.rs — https://docs.rs/tauri/latest/tauri/struct.Builder.html (accessed 2026-12-17) — per-platform origins.
25. Multi-window on mobile PR #14484, GitHub — https://github.com/tauri-apps/tauri/pull/14484 (accessed 2026-12-17) — "Some of them are still ignored".
26. Develop a mobile plugin, Tauri — https://v2.tauri.app/develop/plugins/develop-mobile/ (accessed 2026-12-17) — Kotlin and Swift plugin API.
27. tauri-plugin-ios-bookmark README, docs.rs — https://docs.rs/crate/tauri-plugin-ios-bookmark/0.1.2/source/README.md (accessed 2026-12-17) — third-party bookmark plugin.
