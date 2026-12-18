---
corpus: mobile
updated: 2026-12-17
status: active
---

# Synthesis: Marxy on iOS and Android

## Bottom line

Marxy can go to iPhone, iPad and Android on **Tauri 2 mobile (2.13.x)**, keeping the front end and nearly all of the
Rust shell. No other route keeps the Rust shell, which is where Marxy's 63 registered commands live (decoders, archives,
SQLite, content search). Capacitor, a PWA or a hand-made WebView shell would each mean rewriting those (ALT-14, ALT-03,
ALT-09, RST-04). ==The hard part is the file model, not the framework.== Neither iOS nor Android gives an app paths to
the user's files, and Tauri's stock dialog and fs plugins are too thin for an editor: there is no folder picker on mobile,
iOS copies by default, Android keeps no persisted grant, and writes to Google Drive silently fail (TAU-06, IOF-04,
ANF-08, ANF-13). The first real piece of work is therefore a **grant-rooted `Shell`**: a folder the reader picks
becomes a grant (an iOS security-scoped bookmark, an Android SAF tree URI), paths live under that grant, and there is a
small native file plugin for each platform. Inside the grant, Rust keeps reading with `std::fs` or by file descriptor
(IOF-02, IOF-14, ANF-15, RST-08). Watching becomes polling on foreground (IOF-11, ANF-11). Saves are coordinated on
iOS and non-atomic on Android SAF (IOF-09, ANF-07). On the phone the app is reader-first with light edits; the iPad
gets Source and two panes (UXM-09, UXM-15). Builds reach the owner's iPhone through TestFlight for US$99 a year, built
on the MacBook. Android is emulator-only until a device exists (DST-02, DST-03, DST-04).

Three things would change this:
- Tauri's mobile runtime failing the spike: webview death not recovered, IPC or the custom scheme broken in
  WKWebView. Then Capacitor becomes the shell and the Rust readers go to WASM (ALT-04).
- Bookmarks on third-party iOS providers not surviving a relaunch, which would make "open a folder" unreliable
  outside iCloud (IOF-03, open).
- The iPhone's roughly 1.5 GB WebContent ceiling proving too low for real documents (WVW-04).

The findings hold no single number or sequence that carries the bottom line, so this synthesis opens with no figure.
The corpus is build notes, `audience: agents`.

## Answers to the brief

- **Q-01** · answered · TAU-01, TAU-02, TAU-03, RST-01, RST-02, RST-06 · yes, after a `lib.rs` split and gating the desktop-only code. Tauri 2.13.1 is current, and mobile is supported but second-class. iOS builds need Xcode on the MacBook; Android builds work on the Windows hub.
- **Q-02** · answered · TAU-04, TAU-05, TAU-06, TAU-07, TAU-08, TAU-09 · `dialog` and `clipboard-manager` (plain text only) run on mobile; `single-instance` does not, and `RunEvent::Opened` replaces it. `marxy-file:` and `marxy-remote:` work as `scheme://localhost` on iOS and `http://scheme.localhost` on Android, and the CSP already allows both. There is one webview, and several window APIs are ignored.
- **Q-03** · answered · IOF-01, IOF-02, IOF-03, IOF-07, IOF-09, IOF-11, IOF-12 · the document picker in open mode, with a folder pick for recursive access. Security-scoped bookmarks reopen access after relaunch. `NSFileCoordinator` wraps writes. `LSSupportsOpeningDocumentsInPlace` plus a declared Markdown type covers "Open in". There is no live watching of provider folders.
- **Q-04** · answered · ANF-01, ANF-02, ANF-03, ANF-05, ANF-06, ANF-07, ANF-10, ANF-11, ANF-12 · SAF tree grants, persisted (cap 512), and `content://` URIs. Listing is one `DocumentsContract` query per folder. Saves write `"rwt"` in place with no atomic replace. Intent filters handle Open with. Watching is unreliable. All-files access restores raw paths outside Play.
- **Q-05** · answered · IOF-14, ANF-15, RST-08, ALT-04b · paths become grant-rooted handles, and the shell gains `grants`, `openFolder`, path helpers (`join`/`parent`/`basename`) and per-handle capabilities (`seek`, `atomicReplace`, `watch`). The front end keeps string paths for relative links.
- **Q-06** · answered · WVW-01, WVW-02, WVW-03, WVW-04, WVW-05, WVW-08 · every feature Marxy uses exists in both engines. The differences are behavioural: `hanging-punctuation` is WebKit-only, scrollbars differ, and IPC on Android uses `postMessage`. Memory is about 1.5 GB per WebContent process on iPhone, and typed arrays live in a 2 GB cage.
- **Q-07** · answered · RST-03, RST-04, RST-05, RST-07, RST-09, RST-11 · the crates are almost all pure Rust and build unchanged, and bundled `rusqlite` builds on both. The blockers are `ureq` with `native-tls` on Android, the pasteboard and subprocess code, and `atomic_write`'s sibling staging. Size is far under store limits; Android needs 16 KB page alignment. No real build was measured.
- **Q-08** · answered · UXM-01, UXM-03, UXM-04, UXM-06, UXM-07, UXM-08, UXM-11, UXM-15 · CodeMirror 6 works on mobile with an IME tail. One `visualViewport` module handles the keyboard. On touch, the verb bar, a long-press menu and an extra-keys row carry the verbs. On iPad, the system reserves some chords and the iPadOS 26 menu bar should list the commands.
- **Q-09** · answered · DST-01, DST-02, DST-03, DST-04, DST-05, DST-06, DST-07, DST-09, DST-11, DST-12 · on iOS, the US$99 program plus TestFlight, built on the MacBook; Xcode Cloud or GitHub macOS runners can come later. On Android, an APK over ADB, which is exempt from the 2026 verification. Store review does not block a bundled-front-end file reader.
- **Q-10** · answered · ALT-01, ALT-03, ALT-04, ALT-05, ALT-07, ALT-09, ALT-13, ALT-14 · Tauri wins, and Capacitor 9 is the measured fallback. A PWA cannot be the iPhone route (no file picker, best-effort storage) but works as a test rig. Native shells and other frameworks would mean rewriting the UI or the shell.
- **Q-11** · partly · TAU-12, ALT-10, ALT-11, ALT-12 · I found no verified shipped app running a desktop Tauri codebase on both stores (absence). Obsidian and Logseq run a web codebase on Capacitor and confine iOS vaults to the app or iCloud folder. Joplin, Standard Notes and AppFlowy rewrote the mobile UI.

## Decisions

### D-01 · Take Marxy to mobile on Tauri 2.13.x, not another shell
- **Choice:** add iOS and Android targets to the existing `apps/desktop` Tauri app, pinned to 2.13.x and staying off the 3.0 alphas.
- **Because:** ALT-14, ALT-09, TAU-02, TAU-04, RST-01, RST-08. Every other route leaves the Rust shell behind. ALT-03 is an absence: there is no mature example of Rust in a Capacitor plugin.
- **Verified by the lead:**
  - `build.rs` registers 63 commands.
  - There is no `lib.rs` yet (`main.rs` only), so the split RST-06 names is real.
  - The `RunEvent::Opened` mobile example and the Apple recursive-folder quote were found in the saved sources.
- **Untested:** whether wry recovers a killed WebContent or renderer process (WVW-05, WVW-11). The spike settles it.
- **Falsifier:** the spike cannot boot the front end, IPC or `marxy-file:` in WKWebView or Android WebView, or webview death loses the page with no hook to recover.

### D-02 · Replace bare paths with grant-rooted handles, and write one file plugin per platform
- **Choice:**
  - `Shell` gains `grants()`, `openFolder()`, `forgetGrant(id)`, path helpers, and `caps(handle)` (`seek`, `atomicReplace`, `watch`, `write`, `online`). The desktop answers true everywhere.
  - iOS gets a Swift plugin: folder and file pick in open mode, bookmarks stored and resolved at launch, coordinated read and write, download status.
  - Android gets a Kotlin plugin: `ACTION_OPEN_DOCUMENT_TREE` with `takePersistableUriPermission`, `DocumentsContract` listing, descriptor open, and stream writes. Start from `tauri-plugin-android-fs` where it fits (ANF-14).
  - "Open folder" is the main flow, because a single-file grant cannot reach sibling images or links.
- **Because:** IOF-02, IOF-03, IOF-04, IOF-05, ANF-02, ANF-03, ANF-08, ANF-13, TAU-06.
- **Verified by the lead:** the Tauri dialog's iOS `asCopy` default and the missing mobile `pick_folder` are quoted in the saved sources (IOF-04). The Android 512 cap is one 2020 secondary source (ANF-03), and Marxy needs only a handful of tree grants, so the decision does not rest on it.
- **Untested:** that bookmarks to third-party providers survive a reboot. That `std::fs` on an iCloud placeholder fails cleanly rather than blocking.
- **Falsifier:** bookmarks go stale on relaunch for iCloud Drive itself, which would push Marxy to copy-in and export like Obsidian (ALT-10).

### D-03 · Make the Rust shell mobile-buildable before changing behaviour
- **Choice:**
  - Split `main.rs` into `lib.rs` (`run()` with `mobile_entry_point`) and a thin `main.rs`.
  - Put single-instance, the pasteboard modules, `run_command` and `revealInExternalEditor` behind `cfg(desktop)`.
  - On mobile, compile out remote-image fetch, or switch it to rustls with the platform verifier.
  - Make the byte readers take `Read + Seek` or `File`, with thin path wrappers.
  - Keep `atomic_write` desktop-only. On mobile, SQLite reads the file into memory when it has only a descriptor.
- **Because:** RST-04, RST-05, RST-06, RST-07, RST-08.
- **Verified by the lead:** the local facts the verifier also checked: the `Cargo.toml` crates, `atomic_write.rs` and the 2 s poll (verify/05.md).
- **Untested:** none of this has been cross-compiled; `cargo check --target aarch64-linux-android` is the first test.
- **Falsifier:** a crate in the tree that fails to build for `aarch64-apple-ios` and has no pure-Rust replacement.

### D-04 · Watch by polling, and save honestly
- **Choice:**
  - `watch` re-checks with `stat` when the app comes to the foreground, on a timer while in front, and after each of Marxy's own writes. An `NSFilePresenter` runs only for the open iOS document.
  - iOS saves run through `NSFileCoordinator` (`forReplacing`), with the `expected` comparison inside the accessor.
  - Android SAF saves compare against `expected`, keep a recovery copy, write with `"rwt"`, then check the size. If a provider fails the size check, Kotlin writes through `openOutputStream`. The UI says the save is not atomic there.
- **Because:** IOF-09, IOF-11, ANF-06, ANF-07, ANF-08, ANF-11, RST-03.
- **Verified by the lead:** no separate check beyond the verifiers' (verify/02.md, verify/03.md found both).
- **Untested:** whether any real provider delivers change notifications.
- **Falsifier:** a provider that truncates or loses a `"rwt"` write even after the size check passes.

### D-05 · Move bytes by the custom scheme, budget memory, survive webview death
- **Choice:**
  - On mobile, serve `readFile` and `readRange` through `marxy-file:` fetches, or a `Channel` on Android, not `invoke` returning byte arrays.
  - Budget about 1 GB on iPhone: cap pdf.js canvas pixels, keep the line-index design for big text, and refuse files above a device limit.
  - Persist the open file, place and unsaved splices on every pause.
  - On iOS, Range requests may be missing from custom-scheme media loads, so serve media from a copy, or test before relying on seeking.
- **Because:** WVW-04, WVW-08, TAU-08, WVW-05.
- **Verified by the lead:**
  - Found the Apple engineer's "1.5GB" quote in the saved source.
  - Found the `ipc-protocol.js` Android comment, quoted in WVW-08 from a saved source.
  - The CSP in `tauri.conf.json` already lists `http://marxy-file.localhost`, so the Android scheme form is allowed, which settles the doubt WVW-08 raised.
- **Untested:** IPC throughput on a device. The real ceiling on the owner's iPhone.
- **Falsifier:** a 5 MiB Markdown file in Read crashing the WebContent process on the iPhone.

### D-06 · Reader-first on the phone, Source and two panes on the iPad
- **Choice:**
  - The phone is a reader with light edits, and Source is a deliberate mode.
  - The iPad gets Source and two panes when the width allows.
  - One `visualViewport` module owns the keyboard edge.
  - The verb bar is the primary touch surface, with 44 pt targets, plus long-press for the verb menu and a visible Line button.
  - Source gets an extra-keys row.
  - On iPad, the command registry feeds the iPadOS 26 menu bar, and Marxy binds no system-reserved chords.
  - No Studio and no sequence keys on touch.
- **Because:** UXM-01, UXM-03, UXM-06, UXM-07, UXM-08, UXM-09, UXM-11, UXM-13, UXM-15. The phone/tablet split is an inference (UXM-15 `[likely]`).
- **Verified by the lead:** no separate check beyond the verifiers'.
- **Untested:** which chords reach a WKWebView in a Tauri host. Whether Tauri's iOS host can install a `UIMenuBuilder` menu.
- **Falsifier:** the owner reading on the iPhone and wanting Source as the landing view.

### D-07 · Distribute to the owner only: TestFlight for iOS, ADB for Android
- **Choice:**
  - iOS:
    - Join the Apple Developer Program (US$99 a year).
    - Use `tauri ios dev` over cable for the inner loop.
    - Ship through `tauri ios build --export-method app-store-connect`, uploaded to TestFlight.
    - Build on the MacBook. Add Xcode Cloud (25 h a month) or a manual GitHub macOS job when that becomes tiresome.
  - Android: work on an emulator until there is a device, then install an APK over ADB.
  - No public store release for now.
- **Because:** DST-01, DST-02, DST-03, DST-05, DST-06, DST-09, DST-12.
- **Verified by the lead:** no separate check. The verifier found the US$99 fee and TestFlight's 90-day builds. The 1-year paid profile is `[likely]`.
- **Untested:** that Tauri's generated Xcode project uploads cleanly with a privacy manifest (DST-08 `[likely]`).
- **Falsifier:** the free 7-day route proving enough for the owner's use, which saves the US$99.

## Reconciled conflicts

| Topic | What the chapters said (IDs) | Use | Why |
|---|---|---|---|
| First platform | 03 says Android first, with a sideloaded all-files build (ANF-05). 05 says iterate Android on the Windows hub (RST-02). 06 says iPad first (UXM-15). | iOS first (iPhone and iPad), Android second on an emulator | The owner has an iPhone and no Android device; the brief says the app is for the owner's own use first. |
| First spike | 08 says a PWA of the browser build on the iPhone (ALT-14). 01 says a Tauri iOS spike booting a memory-like shell (TAU-03). | Both, in that order: a phone-sized and touch pass of the browser build (free), then the Tauri iOS spike | The PWA tests layout and touch for nothing but runs in Safari, not in an app's WKWebView with a custom scheme; only the Tauri spike tests IPC, schemes and process death. |
| Reading by descriptor | RST-08: the fs plugin's `from_raw_fd` reading is proven. ANF-08: detached descriptors write nothing on Drive. | Read by descriptor in Rust; write through Kotlin streams on Android | The failure in ANF-08 is in writes through the detached descriptor, not in reads. |
| Android all-files access | ANF-05: Build A (sideloaded, `MANAGE_EXTERNAL_STORAGE`) as the first milestone. | Keep it as a shortcut only if an Android device is bought before the SAF plugin exists | It does not reach cloud providers and cannot go to Play; the SAF plugin is needed anyway (ANF-14). |
| CSP and Android schemes | WVW-08 doubts the brief's "no http(s) source". TAU-08 says both forms are already allowed. | TAU-08 | The lead read `tauri.conf.json`: `http://marxy-file.localhost` is in `img-src`, `font-src`, `media-src` and `connect-src`. |

## Risks

| Risk | Likelihood | Impact | Evidence | Mitigation |
|---|---|---|---|---|
| Tauri mobile is second-class; few shipped peers | Medium | High | TAU-12 (absence), TAU-01 | Spike first; Capacitor fallback kept in reserve (ALT-04) |
| WebContent killed on iPhone with large files or PDFs | Medium | Medium | WVW-04, WVW-05 | Memory budget, persisted state, device-based size limit |
| Bookmarks or grants silently go stale | Medium | Medium | IOF-03, ANF-03 | Validate grants on launch; re-pick flow; recents list |
| A cloud provider loses a write | Medium | High | ANF-08 | `expected` check, recovery copy, size verification, warning in the UI |
| Media seeking breaks over the custom scheme on iOS | Medium | Low | TAU-08, WVW-08 | Test early; serve media from a temp copy if needed |
| IME bugs in Source on Android | Medium | Low | UXM-02 | Current `@codemirror/view`; Android an emulator smoke test |
| Apple rejects or delays a TestFlight build (privacy manifest) | Low | Low | DST-08 | Add `PrivacyInfo.xcprivacy` with the file-timestamp reason |

## Actions

- [ ] 2026-12: a phone-width and touch pass of the browser build on the desktop and on the iPhone. List what breaks in layout, the keyboard edge and selection (UXM-03, ALT-14).
- [ ] 2026-12/2027-01: on the MacBook, a Tauri iOS spike: split out `lib.rs`, gate desktop code, `tauri ios init`, and boot with the memory shell. Check IPC, `marxy-file:`, fonts, and a 5 MiB file's memory (D-01, D-03, D-05).
- [ ] 2027-01: `cargo check --target aarch64-linux-android` and `--target aarch64-apple-ios` on the shell crate. Fix or gate each failure (RST-04).
- [ ] 2027-01: design the grant-rooted `Shell` change in its own pull request, since it is a structure change (D-02). It needs a tracker row in `work/todo.md`.
- [ ] 2027-01: the Swift file plugin: pick folder, bookmarks, coordinated write. Then a device test of bookmark survival on iCloud Drive and one third-party provider (IOF-03).
- [ ] When the spike passes: enrol in the Apple Developer Program and send the first TestFlight build (D-07).
- [ ] Later: the Kotlin SAF plugin and an Android emulator build on the Windows hub (D-02, ANF-14).

## Open questions

- Does wry recover from a killed WebContent process (iOS) or `onRenderProcessGone` (Android), and can Marxy hook it? (WVW-05)
- Are the URLs delivered by `RunEvent::Opened` on iOS already security-scoped, or in place? (IOF-06, absence)
- Which hardware-keyboard chords reach a WKWebView in a Tauri iOS host? (UXM-06)
- How big is a real Marxy mobile build, and how fast does IPC move bytes on a device? (RST-09, WVW-08)
- Does `std::fs` on an iCloud placeholder block, fail, or trigger a download? (IOF-12)
- Is it worth buying an Android device, or is the emulator enough until a Play release is wanted?

## Superseded

Nothing yet.
