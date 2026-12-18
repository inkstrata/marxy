---
corpus: mobile
id: 05
slug: rust-on-mobile
prefix: RST
title: The Rust shell on iOS and Android targets
researched: 2026-12-17
confidence: medium
volatility: medium
status: active
keywords: [rust, aarch64-apple-ios, aarch64-linux-android, NDK, notify, kqueue, inotify, rusqlite, native-tls, openssl, file descriptor, binary size, 16 KB page, background execution]
---

# 05 · The Rust shell on iOS and Android targets

> Question: do the Rust shell's crates build and work on iOS and Android, how does Rust read a file it was handed by descriptor instead of path, and what do size and background limits allow? Answer in brief: the toolchain is fine (all six mobile targets are Tier 2 with `std`; Android builds from Windows, iOS only on a Mac). Almost every crate in `Cargo.toml` is pure Rust and will compile untouched. Four things do not carry over: `ureq` with `native-tls` (OpenSSL on Android), the macOS pasteboard module, user-defined `[[command]]` subprocesses, and everything built on paths (`atomic_write` staging beside the file, `notify`, `realPath`, the explorer). Reading by descriptor works and is how Tauri's own fs plugin does it, so the existing byte-level readers survive if they take `File`/`Read + Seek` rather than a path. Size is not a constraint; background time is.

## TL;DR
- Targets `aarch64-apple-ios`, `aarch64-apple-ios-sim`, `x86_64-apple-ios`, `aarch64-linux-android`, `x86_64-linux-android` are all Tier 2 with std (RST-01). Android can be built from the Windows hub; iOS needs Xcode on the MacBook (RST-02).
- The crate list is almost all pure Rust. Blockers are `ureq`+`native-tls` on Android, `objc2-app-kit` pasteboard, `Command`-based features, and the bin-only crate layout (RST-04, RST-05, RST-06).
- `notify` compiles on both: kqueue on iOS, inotify on Android. Neither backend is the problem; that `notify` will not help with files the user picked outside the app sandbox (SAF, security-scoped folders) is `[likely]` (RST-03).
- `rusqlite` bundled builds on both through `cc`; the sqlite build script already special-cases Android (RST-07).
- Fd-based reading is supported and proven: `tauri-plugin-fs` returns a `std::fs::File` made with `from_raw_fd` on Android and starts the security scope on iOS (RST-08).
- Binary size is far below every store limit; the real limits are 16 KB page alignment on Android and ~30 s of background time on iOS (RST-09, RST-10).

## Recommendation for this setup
1. **Order of work:** (a) split `main.rs` into `lib.rs` (`run()` with `#[cfg_attr(mobile, tauri::mobile_entry_point)]`) plus a thin `main.rs`, and add `[lib] crate-type = ["staticlib","cdylib","rlib"]`; (b) gate desktop-only code behind `cfg(desktop)` / `cfg(not(mobile))` so `cargo check --target aarch64-linux-android` and `--target aarch64-apple-ios` pass; (c) only then touch behaviour. Android can be iterated first on the Windows hub (Android Studio SDK + NDK, `ANDROID_HOME`, `NDK_HOME`); iOS must be built on the MacBook.
2. **Make the byte readers take `impl Read + Seek` (or `File`) instead of `&Path`.** `readHead`, `readRange`, archive entry reads, `image_facts`, decoders, `tablesOpen` (SQLite via path is the one exception, see RST-07) and `searchContent` should have a handle-taking core and a thin path wrapper. This is the single change that lets the existing readers work on both mobile file models (RST-08).
3. **Do not port `atomic_write` as is.** It stages a sibling file and renames or links it; a SAF document or a security-scoped Files URL does not let you create siblings. On mobile write through a handle: truncate-and-write to the picked file (Android mode `"wt"`; iOS through the scoped URL), or write a copy in the app container and then replace. Keep the desktop path code behind `cfg(desktop)`.
4. **Replace `ureq`+`native-tls` on mobile** (or drop remote-image fetch there): `native-tls` is OpenSSL on Android, which means cross-compiling OpenSSL. If the feature stays, use `ureq` with `rustls` and the platform verifier on Android only; the Cargo comment says rustls' bundled web roots fail the licence gate, but the platform verifier uses the system store (verify before relying on this; RST-05).
5. **Use `notify` for the app's own container only; plan polling or platform observers for picked locations** (RST-03). Keep the existing 2 s safety poll in `spawn_notify.rs`; it is already the right shape.
6. **Release profile for mobile:** keep `lto=true`, `codegen-units=1`, `strip=true`, add `panic="abort"` and consider `opt-level="s"` for the cdylib only after measuring decode speed; ship Android as an AAB or per-ABI split with arm64-v8a only for personal use. Do not spend effort on size before the first build exists (RST-09).
7. **Would not do:** a `jni`/Kotlin rewrite of the readers, vendoring OpenSSL for Android, or any attempt to keep `run_command` (arbitrary subprocess) on mobile.

## Findings

### RST-01 · Target tiers and toolchain  `[confirmed]`
The rustc book lists `aarch64-apple-ios` and `aarch64-apple-ios-sim` under "Tier: 2 (without Host Tools)", with `x86_64-apple-ios` as the Intel simulator target and `armv7s`/`i386` at Tier 3 [1]. The minimum supported iOS is "10.0" and "Xcode 12 or higher is required" for ARM64 [1]. The Android page puts the `*-linux-android` family at "Tier: 2", says "Android targets support std", lists `aarch64-linux-android`, `x86_64-linux-android` and `armv7-linux-androideabi`, and states Rust supports the most recent LTS NDK [2]. The Tier 2 tables in the platform-support page (read through a summarising fetch, not saved) list the same targets with std ticked. Tier 2 means prebuilt std through `rustup target add`, but the test suite is not run for them. Tauri's prerequisites page tells you to add `aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android` and, for iOS, `aarch64-apple-ios x86_64-apple-ios aarch64-apple-ios-sim` [3]. For the owner's devices only `aarch64-apple-ios` (iPhone 15 Pro Max), `aarch64-apple-ios-sim` (Apple Silicon simulator), `aarch64-linux-android` (any modern phone) and `x86_64-linux-android` (emulator on the Windows hub) are needed.

### RST-02 · Where each platform can be built  `[confirmed]`
Tauri's prerequisites say "iOS development requires Xcode and is only available on macOS" [3]; the rustc page says the iOS targets "require the corresponding iOS SDK (iPhoneOS.sdk or iPhoneSimulator.sdk), as provided by Xcode" [1]. Android is listed for Windows, macOS and Linux hosts, needing Android Studio, the "NDK (Side by side)", `JAVA_HOME`, `ANDROID_HOME` and `NDK_HOME` [3]. `cargo-ndk` describes itself as a way to "Compile Rust projects with the Android NDK without hassle", sets the environment `cc`-based build scripts need, and auto-detects the newest NDK under the default Android Studio location [16]. So the Windows hub can build, and CI-style loop, every Android Rust artefact; the MacBook is the only iOS build host (cross-lead: vector 07 for CI on a Mac runner). One caveat from a search, not a primary source: NDK clang on Windows is a `.cmd` wrapper (`aarch64-linux-android21-clang.cmd`), which `cc`-crate build scripts must be pointed at; Tauri's CLI and `cargo-ndk` set that up `[likely]`.

### RST-03 · `notify` on iOS and Android, and SAF  `[confirmed]` for backends, `[likely]` for the SAF consequence
In the 8.2.0 source `RecommendedWatcher` is `INotifyWatcher` under `any(target_os = "linux", target_os = "android")` and `pub type RecommendedWatcher = KqueueWatcher;` for a cfg that includes `target_os = "ios"` next to the BSDs and `all(target_os = "macos", feature = "macos_kqueue")` [4]. FSEvents is gated to `all(target_os = "macos", not(feature = "macos_kqueue"))` [4]. So the crate compiles on both, with kqueue on iOS and inotify on Android; the shell's `RecommendedWatcher::new(...)`/`watch(path, ...)` calls in `watch/spawn_notify.rs` need no change. The notify docs (current release 9.0.0 on docs.rs when read) name a polling fallback `PollWatcher` for filesystems that emit no events, default scan interval 30 s [5]. The consequence for picked files: inotify and kqueue watch **paths**. A Storage Access Framework tree or document is a `content://` URI with no path, so inotify cannot see it, and a file the iOS picker hands out lives outside the container and is reachable only while its scope is open. For SAF the only change signal is the provider's own `ContentResolver.notifyChange` observed via a `ContentObserver`; CommonsWare notes that "It would register a ContentObserver to find out about file changes" is what `queryChildDocuments()` is meant to enable but that `DocumentFile` does not expose it [17]. Whether a given provider (Google Drive, Dropbox, SD cards) actually sends it is provider-dependent `[unverified]`. Practical consequence: on mobile the watch contract should be "check `stat` (size, mtime) on foreground and on a timer for the open document", which the existing flat safety poll already approximates.

### RST-04 · Crate-by-crate verdict from `Cargo.toml`  `[confirmed]` (code reading, checked against the local files) / `[likely]` (mobile consequences)
Read from the local `Cargo.toml` and `src/`, with crate behaviour inferred from being pure Rust (not compiled for mobile by me):

| Crate / module | Mobile verdict |
|---|---|
| `image` (png, jpeg, tiff, tga, exr, hdr, qoi, pnm, ff, dds), `png`, `jxl-oxide` (no default features), `imagesize`, `infer` | Pure Rust, no OS APIs: build as is. Decodes are single-threaded by design (no rayon). |
| `flate2`, `crc32fast`, `tar`, `bzip2-rs`, `lzma-rust2`, `deflate64`, `ruzstd`, `sevenz-rust2`, `zip`, `calamine`, `quick-xml`, `cfb` | Pure Rust: build as is. The in-tree `archive/{ar,cab,iso,rar}.rs` readers use only `std`. |
| `encoding_rs`, `chardetng`, `unicode_names2`, `skrifa`, `wuff`, `serde*`, `toml`, `dunce` | Pure Rust: build as is. `dunce` is a no-op off Windows. |
| `rusqlite` (bundled) | C compile through `cc`: see RST-07. |
| `notify` 8 | Builds; kqueue / inotify (RST-03). |
| `libc` (cfg unix) | Present on both targets, `O_NOFOLLOW`/`O_NONBLOCK` exist `[likely]`. |
| `ureq` + `native-tls` | **Problem on Android** (RST-05). |
| `tauri-plugin-single-instance` | Desktop concept; gate with `cfg(desktop)` `[likely]`. |
| `tauri-plugin-clipboard-manager`, `tauri-plugin-dialog` | Have mobile implementations; text-only clipboard is the likely limit, multi-representation read/write must be rebuilt (RST-06) `[likely]`. |
| `objc2`, `objc2-app-kit` (`NSPasteboard`) | macOS only: not on iOS (UIKit has `UIPasteboard`). |
| `webview2-com`, `windows`, `windows-core` | `cfg(windows)`: irrelevant. |

Code beyond crates: `src/decode/wic.rs` (HEIC through Windows Imaging) is Windows-only, so on mobile HEIC must come from the system webview or be dropped `[likely]`; `commands/computer.rs` has a `cfg(not(any(windows, linux, macos)))` fallback that already compiles for `android`/`ios` but returns nothing useful; `commands/os.rs` spawns `open`/`xdg-open`/`explorer` (no meaning on mobile); `commands/run.rs` runs user `[[command]]` programs with a 10 s limit through `std::process::Command` (see RST-06).

### RST-05 · `ureq` with `native-tls` fails on Android  `[confirmed]`
`Cargo.toml` selects `ureq = { default-features = false, features = ["native-tls-no-default"] }` and its comment names SChannel, Security.framework and OpenSSL as the backends. The `native-tls` docs say it uses "SChannel on Windows", "Secure Transport on OSX" and "OpenSSL (via the openssl crate) on all other platforms" [6]. Android falls under that last clause, so building needs OpenSSL headers and libs for each Android ABI, or the `vendored` feature, which "will compile and statically link to a vendored copy of OpenSSL" [6]; ureq's own `vendored` feature does the same [7]. Cross-compiling OpenSSL for Android from Windows is the classic way to lose a day. Secure Transport (via `security-framework`) is documented for OSX; I did not confirm iOS support from a primary page, though `security-framework` is widely used on iOS `[unverified]`. ureq's default TLS is rustls with aws-lc-rs, and its docs refer to "rustls-platform-verifier" for platform trust roots [7]; that crate is the usual Android answer but I did not read its Android requirements (it needs a small JNI/Kotlin shim) `[unverified]`. Simplest: compile the remote-image fetch out on mobile (`cfg(desktop)`), and have the TypeScript side fetch nothing, since CSP has no `http(s)` source anyway. The "no network" rule in the repo makes this cheap.

### RST-06 · Desktop-only OS code to gate or replace  `[confirmed]` (code reading, checked against the local files) / `[likely]` (mobile consequences)
From the `cfg` map of `src-tauri/src` (read locally):
- **Crate layout:** the app is a binary (`src/main.rs`, with `RunEvent::Opened`, single-instance, close handling, `args()`). Tauri mobile loads a library: the crate-type list third-party guides give is `["staticlib","cdylib","rlib"]` and the entry attribute is `#[cfg_attr(mobile, tauri::mobile_entry_point)]` (secondary sources), and Tauri's plugin docs say the Android side loads the shared library built as a `cdylib` [18]. Splitting `main.rs` into `lib.rs` + thin `main.rs` is unavoidable `[likely]`.
- **`atomic_write.rs` (3,000+ lines):** unix branches use `renamex_np` on `target_os = "macos"` and `renameat2` on `target_os = "linux"`; any other unix (iOS, and Android, whose `target_os` is `"android"`, not `"linux"`) falls to the `Unsupported` arm and then the hard-link fallback. It compiles but is untested there, and hard links can fail on FAT/FUSE volumes. It also depends on a sibling staging file, which mobile pickers do not allow (see Recommendation 3).
- **`commands/run.rs`:** user-defined commands launched through `std::process::Command`, process group, 10 s limit. iOS does not let an app start arbitrary executables and Android's exec restrictions on app-written binaries make it pointless; remove on mobile.
- **`commands/os.rs`, `browse.rs`, `computer.rs`:** launch or list through OS tools and volume APIs (home from `HOME`/`USERPROFILE`); on mobile the explorer's "volumes" idea gives way to the picked folders (cross-lead 02, 03).
- **`pasteboard/macos.rs`:** the multi-representation clipboard (HTML, RTF) is `NSPasteboard`; mobile needs `UIPasteboard` through `objc2-ui-kit` (iOS) and `ClipboardManager` through a Kotlin shim (Android) or accept text-only.
- **`drop_windows.rs`, `wic.rs`, installer hooks:** Windows only; ignore.

### RST-07 · `rusqlite` bundled on iOS and Android  `[confirmed]` for the build script, `[likely]` otherwise
`libsqlite3-sys`'s `build.rs` compiles `sqlite3.c` with `cc::Build::new()` and has an Android case: "on android sqlite can't figure out where to put the temp files." followed by `cfg.flag("-DSQLITE_TEMP_STORE=3")` (temp tables in memory) [8]. So the bundled amalgamation is expected to build on both targets (C compiler from the NDK on Android; Xcode's clang on iOS, only possible on the Mac). The features Marxy uses (`serialize`, `hooks`, `blob`, `limits`, `column_decltype`) are all compile-time options of the amalgamation `[likely]`. The catch is path-based opening: Marxy reads SQLite databases in place, read-only, and holds a `serialize`d copy when locked. A picked file on mobile is a descriptor, not a path, and SQLite needs a path (or `/dev/fd/N`, which is unreliable on iOS and Android `[unverified]`). Use the existing in-memory route: read the whole file through the handle, then `deserialize` into an in-memory connection. Fine for databases up to the memory limit; large databases need a copy into the app container first.

### RST-08 · Reading by descriptor  `[confirmed]`
Tauri's own `tauri-plugin-fs` 2.5.1 (Android) opens a `FilePath::Url` by asking the Kotlin plugin: `resolve_content_uri` runs `getFileDescriptor` and returns `std::fs::File::from_raw_fd(fd)` [9]. Its docs for `open` say, for iOS, "This method will automatically start accessing a security-scoped resource if the path is a file URL", and you must call `stop_accessing_security_scoped_resource` afterwards [9]. Where the provider returns no descriptor the 2.5.1 source hits `unimplemented!()` [9]; I saw a changelog line about a fix for that in a search result, not read in full. The third-party `tauri-plugin-android-fs` offers a richer API (picker, tree, `open_file` returning `File`, a custom provider) under MIT/Apache and says by default it adds no permissions needing Google Play review [10]. Two hand-offs matter for Marxy: on Android, `ParcelFileDescriptor.detachFd()` gives Rust sole ownership of the descriptor (else both sides close it) `[likely]`, and a SAF fd is a file you can `read`/`seek` but not always `stat` the same way, and writing mode `"w"` may or may not truncate, so pass `"wt"` `[likely]`. On iOS, after `startAccessingSecurityScopedResource` the URL's `path` can be opened with ordinary `std::fs` until the scope is released; the plugin's own `open` does this for you [9]. Conclusion: the Rust side can honour `readFile`, `readRange`, `readHead`, archive and decoder reads over a `File` obtained this way. Anything that walks siblings (`readDir`, `searchContent` across files, relative image links, `marxy-file:` for neighbours) needs a tree handle (SAF) or a folder bookmark (iOS), not a descriptor (cross-lead 02, 03).

### RST-09 · Binary size and store limits  `[confirmed]` for limits, `[unverified]` for Marxy's size
I found no published size for a Tauri 2 mobile build; the search results gave only desktop figures (secondary and promotional). The shell has no embedded engine: the webview is the system's, so the mobile payload is the Rust library plus the Vite bundle (CodeMirror, pdf.js, KaTeX, Mermaid, Shiki grammars), probably dominated by the front end, not Rust `[likely]`. The desktop release profile already has `lto = true`, `codegen-units = 1`, `opt-level = 3`, `strip = true`; Tauri's size page recommends exactly those plus `opt-level = "s"` ("Prioritizes small binary size") and mentions `panic` for removing unwinding [14]. Limits: App Store Connect's table gives iOS a 4 GB maximum uncompressed app size and a 500 MB maximum for the total of `__TEXT` sections in the executable on iOS 9 and later [13]; Google Play's AAB FAQ says "the maximum cumulative total compressed download size that any individual device receives is not over 4 GB" and, from a search summary I could not find in the saved FAQ text, that the base module is capped at about 200 MB compressed `[unverified]`. The App Store limits come from a table that was flattened in the saved page: the values 4 GB, 500 MB and 60 MB follow the row labels, so reading iOS 9 and later as 4 GB and 500 MB is plausible but not unambiguous; recheck on the live page. Marxy will not approach any of these. Ways to save anyway: build only `arm64-v8a` (plus `x86_64` for the emulator), publish an AAB (Play splits per ABI), keep `strip`, drop `armv7`. Size changes nothing in the decision.

### RST-10 · Memory, threads and background limits for long decodes  `[confirmed]` for iOS timing, `[likely]` for Android
Threads: `std::thread` works on both; the shell's watcher and process threads are ordinary. The decoders are single-threaded by design (no rayon), so a long decode occupies one core and can be moved to `spawn_blocking` as the commands do now. iOS: Apple says that after `applicationDidEnterBackground(_:)` "That method has five seconds to perform any tasks and return", after which the app is suspended, and `beginBackgroundTask(withName:expirationHandler:)` must be called before the long task starts [15]; forum reports give roughly 30 s, not guaranteed and not a documented number (secondary). A decode, an archive scan or a content search that is still running when the user switches away should therefore be cancelable and resumable, not assumed to finish. Android: the app process stays alive in the background for a short while, then becomes a candidate for being killed; long work belongs in WorkManager or a foreground service whose type (for example `dataSync`) the platform restricts since Android 14/15 (I read this only in non-English copies of the Android pages: treat as `[likely]`) [19]. For Marxy's use (foreground reader), the right design is: run decodes in the foreground, make them cancelable, show progress, and never rely on background completion; this matches the existing "work yields and can be cancelled" rule in `AGENTS.md`. Memory: no figures found for per-app limits (iOS jetsam limits are device-dependent and undocumented; vector 04 covers webview memory) `[unverified]`; the 5 MiB indexed-line-list approach and progressive mounting are already the right mitigations.

### RST-11 · Android 16 KB page size  `[confirmed]`
Google's page-size guide says apps targeting Android 15 (API 35) and higher "must support 16 KB memory page sizes on 64-bit devices on Google Play", with updates that do not support it blocked from February 1, 2027 [11]. "NDK version r28 and higher compile 16 KB-aligned by default"; on r27 and lower you need `-Wl,-z,max-page-size=16384` [11]. Rust's cdylib uses the NDK linker, so use NDK r28+ (side-by-side install) and every `.so` in the APK/AAB will be aligned; check with the APK Analyzer. Matters mostly if a Play release is ever wanted; for sideloading to the owner's devices it matters only on Android 15+ hardware with 16 KB pages.

## Options compared
| Option | Fit | Cost | Risk | Verdict |
|---|---|---|---|---|
| Keep the Rust shell, gate desktop-only code with `cfg(desktop)`, add handle-based readers | Best: reuses every decoder, archive and table reader | Medium (lib split, `File`-taking cores, new write path) | Low-medium | **Do this** |
| Compile the Rust readers to WebAssembly and run in the webview | Removes the native shell, bytes come from the web `File` API | High: rebuild of archives, SQLite (needs wasm sqlite), no threads | Memory, speed on mobile webviews | Only for a PWA route (vector 08) |
| `uniffi`/JNI bindings and a fully native UI | Not applicable: front end stays web | High | High | No |
| Vendor OpenSSL for Android to keep `ureq` | Keeps one code path | Day or more of build work | Maintenance | No: compile the fetch out, or use rustls |
| Keep `atomic_write` unchanged on mobile | Looks free | Low | Silent data-safety gaps (siblings impossible under SAF) | No: new handle-based write |

## Open questions
- Does `native-tls` on iOS use Secure Transport with the current `security-framework`? Likely yes; unread.
- Do the owner's real SAF providers (Drive, SD card, Termux, Syncthing-Fabric) send change notifications on `notifyChange`? Needs a device or emulator test.
- Actual release-size numbers for a Marxy Android `.so` (arm64) and iOS binary: first build will tell; the lead can ask an agent to run `cargo build --release --target aarch64-linux-android` on the Windows hub.
- Whether SQLite files above a few hundred MB should be copied into the container; needs a product decision.
- Exact behaviour of `ParcelFileDescriptor` modes on non-local providers (truncation, seekability).

## Cross-links
- 01 (tauri-mobile): `lib.rs` split, `cfg(desktop)` plugin gating, plugin-fs / dialog behaviour on mobile.
- 02 (ios-files) and 03 (android-files): the path-to-handle and tree-handle redesign of `Shell`; watching by `stat` polling.
- 04 (mobile-webviews): memory ceilings in WKWebView/Android WebView; HEIC and font decoding from the system.
- 07 (distribution): Mac build host for iOS, Android builds on Windows, NDK r28 requirement for Play.
- 08 (alternatives): WASM readers for a PWA would replace most of this chapter.

## Sources
1. The rustc book, "*-apple-ios" — https://doc.rust-lang.org/rustc/platform-support/apple-ios.html (accessed 2026-12-17) — tiers, Xcode 12, iOS 10.0 minimum, SDK requirement.
2. The rustc book, "*-linux-android and *-linux-androideabi" — https://doc.rust-lang.org/rustc/platform-support/android.html (accessed 2026-12-17) — Tier 2, std, NDK policy.
3. Tauri v2, Prerequisites — https://v2.tauri.app/start/prerequisites/ (accessed 2026-12-17) — iOS macOS only, Android SDK/NDK on Windows, `rustup target add` lists.
4. notify 8.2.0 `lib.rs` — https://docs.rs/crate/notify/8.2.0/source/src/lib.rs (accessed 2026-12-17) — cfg gating of inotify, kqueue, FSEvents, `RecommendedWatcher`.
5. notify crate docs (9.0.0 when read) — https://docs.rs/notify/latest/notify/ (accessed 2026-12-17) — PollWatcher and filesystem caveats; read through a summarising fetch, not saved.
6. native-tls 0.2.18 docs — https://docs.rs/native-tls/latest/native_tls/ (accessed 2026-12-17) — per-platform backends, `vendored`.
7. ureq docs — https://docs.rs/ureq/latest/ureq/ (accessed 2026-12-17) — TLS features, rustls default, `vendored`.
8. libsqlite3-sys `build.rs` — https://docs.rs/crate/libsqlite3-sys/latest/source/build.rs (accessed 2026-12-17) — `cc` build, Android temp-store flag.
9. tauri-plugin-fs 2.5.1 `android.rs` — https://docs.rs/crate/tauri-plugin-fs/2.5.1/source/src/android.rs (accessed 2026-12-17) — content URI to `File::from_raw_fd`, iOS security-scoped note.
10. tauri-plugin-android-fs README — https://docs.rs/crate/tauri-plugin-android-fs/latest/source/README.md (accessed 2026-12-17) — third-party SAF API (secondary).
11. Android Developers, "Support 16 KB page sizes" — https://developer.android.com/guide/practices/page-sizes?hl=en (accessed 2026-12-17) — requirement and NDK r28.
12. Android App Bundle FAQ — https://developer.android.com/guide/app-bundle/faq?hl=en (accessed 2026-12-17) — 4 GB cumulative limit.
13. App Store Connect, Maximum build file sizes — https://developer.apple.com/help/app-store-connect/reference/maximum-build-file-sizes/ (accessed 2026-12-17) — 4 GB app, 500 MB `__TEXT`.
14. Tauri v2, App Size — https://v2.tauri.app/concept/size/ (accessed 2026-12-17) — release-profile advice.
15. Apple, Extending your app's background execution time — https://developer.apple.com/documentation/uikit/extending-your-app-s-background-execution-time.md (accessed 2026-12-17) — five seconds, `beginBackgroundTask`.
16. cargo-ndk — https://github.com/bbqsrc/cargo-ndk (accessed 2026-12-17) — NDK build wrapper, auto-detection.
17. CommonsWare, "Scoped Storage Stories: listFiles() Woe" — https://commonsware.com/blog/2019/12/14/scoped-storage-stories-listfiles-woe.html (accessed 2026-12-17) — SAF change observers (secondary, 2019).
18. Tauri v2, Mobile Plugin Development — https://v2.tauri.app/develop/plugins/develop-mobile/ (accessed 2026-12-17) — Android loads a cdylib.
19. Android Developers, foreground service types required — https://developer.android.com/about/versions/14/changes/fgs-types-required (accessed 2026-12-17) — saved in a non-English rendering; used as a pointer only.
