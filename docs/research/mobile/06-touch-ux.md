---
corpus: mobile
id: 06
slug: touch-ux
prefix: UXM
title: Touch UX for a reader-editor on phone and tablet
researched: 2026-12-17
confidence: medium
volatility: fast
status: active
keywords: [CodeMirror 6, iOS, Android, IME, composition, virtual keyboard, visualViewport, interactive-widget, adjustResize, iPad hardware keyboard, menu bar, UIKeyCommand, touch targets, reader-first, Obsidian mobile, iA Writer, Acode, Capacitor]
---

# 06 · Touch UX for a reader-editor on phone and tablet

> The question is how Marxy (reader first, CodeMirror 6 "Source" second, a keyboard-driven cursor and a command Line) should behave on a phone and a tablet, and which desktop parts to drop. The answer in brief: CodeMirror 6 is usable on both mobile platforms and its maintainers fix mobile input bugs steadily (the newest changelog read is 2026-05), so Source can ship as is, with a few known traps. The keyboard is the harder problem: iOS WebKit does not shrink the viewport when the on-screen keyboard opens, so keyboard avoidance must be written once in JavaScript against `visualViewport`. The first mobile Marxy should be a reader with light edits (tick a task, edit a block, open Source for a longer edit), driven by touch surfaces that replace the single-key "page keys", with iPad getting a real hardware-keyboard layer and a menu bar.

## TL;DR
- Ship **reader-first with light edits**; Source (CM6) is available but is a deliberate mode, not the landing view. This shape is an inference from Marxy's own reader-and-verb design and the layout comparison, not a finding of any source [UXM-09][UXM-15]; Obsidian's Capacitor precedent (UXM-12) shows only that a desktop app can run on a mobile web shell.
- CM6 on iOS and Android works but has a long tail of IME bugs; stay on a current `@codemirror/view` (6.43.0 of 2026-05-14 was the newest read) and avoid decorations or widgets next to the caret in Source [UXM-01][UXM-02].
- iOS gives no keyboard-resizes-the-viewport option at all; Android WebView changed in M139. Use one `visualViewport` path, not `interactive-widget` and not per-platform plugin modes [UXM-03][UXM-04].
- Single-key "page keys" and chord-only commands have no touch equivalent today. The verb bar, the Line, and a long-press menu must carry every verb on touch [UXM-09][UXM-10].
- On iPad, expect Cmd+W, Cmd+Tab, Cmd+Space and Globe chords to belong to the system, and plan to expose Marxy's commands in the iPadOS 26 menu bar rather than rely on chords alone [UXM-06][UXM-07].
- Comparable apps converge on: a row of extra keys above the keyboard, a command palette reachable by a gesture, and plain shortcut lists, with the full desktop chord set left out on phones. The palette and short list rest on iA Writer [UXM-08], the extra-keys row on Acode [UXM-11], and the swipe-to-palette gesture on Obsidian forum posts only, which is `[likely]` [UXM-10].

## Recommendation for this setup

1. **Product shape.** Phone: reader with light edits. Tablet (iPad first, since the owner has an iPhone 15 Pro Max and no Android phone on record): reader plus Source, two panes when the width allows. Do not build Studio, Read-beside-Source on a phone, multi-pane layouts below a tablet width, or the sequence keys (`g g`, `g t`) as touch features.
2. **Keep CM6 for Source**, unmodified apart from: `drawSelection` on (since CM `@codemirror/view` 6.39.17, per the changelog, it draws its own selection handles on iOS; Marxy's `apps/desktop/package.json` pins `^6.43.12`, which is later than that change, so the change is already in range, but check the lockfile-resolved version when building) [UXM-01]; no widgets or replace decorations beside the caret; a mobile extra-keys bar above the keyboard (Tab, brackets, arrows, Esc, Undo) following the Acode QuickTools model [UXM-11]. Test `EditorView.EDIT_CONTEXT` only if scrolling misbehaves on Android; a 2026-06 fix (EditContext.updateControlBounds no longer called) removed the usual cause [UXM-02].
3. **Keyboard avoidance.** One module, owned by the layout, that reads `window.visualViewport` (`height`, `offsetTop`) and sets a CSS variable for the lower edge, and moves bottom-anchored UI (verb bar, Line, extra-keys bar, find) above the keyboard. Make it robust against the iOS 26 stale-offset bug by recomputing on `visualViewport` `resize`, `scroll` and on `focusout` [UXM-03]. Do not rely on `interactive-widget`: it does nothing on iOS, and on Android the WebView now resizes the visual viewport itself [UXM-03][UXM-04]. On Android set `adjustResize` only if the shell is edge-to-edge-aware; otherwise a visible white band or ghost padding appears [UXM-05].
4. **Touch replacements for keyboard verbs.** The verb bar already names every verb; make it the primary touch surface (large targets, 48 dp / 44 pt minimum with 8 dp gaps), add long-press on a part to open the verb menu (today `Enter` or right-click), and give the Line a visible button plus a pull-down or edge gesture, as Obsidian does [UXM-10]. Text selection for copy: leave native selection alone in Read (CM6 changelog notes it deliberately does not override double/triple-tap so "the mobile selection menu pops up properly") [UXM-01]; add "Copy part" to the verb menu instead of replacing selection.
5. **iPad hardware keyboard.** Treat Cmd as `Mod` (already so on macOS). Avoid binding what the system reserves (Cmd+W, Cmd+M, Cmd+Tab, Cmd+Space, Globe+letters). Expose commands in the iPadOS 26 menu bar via a native menu builder in the Swift layer, because Apple says the menu "should show all commands from your app" and must not be the only route [UXM-06][UXM-07]. Alt+W (close tab) already avoids Cmd+W.
6. **Do not spend time yet on**: Android hardware-keyboard chords (no Android device on record), an Android-specific layout, or dictation/Scribble tuning.

## Findings

### UXM-01 · CM6 on mobile: actively maintained, fixes arrive monthly  `[confirmed]`
The `@codemirror/view` changelog (read up to 6.43.0, 2026-05-14) carries many mobile entries: "draw our own selection handles on iOS" (a `drawSelection` change) and "Improve touch tap-selection on line wrapping boundaries" (6.39.17, 2026-03-10); "Fix a bug that caused Shift-Enter/Backspace/Delete on iOS to lose the shift modifier" (6.40.0); "Fix an issue where scrolling the cursor into view sometimes wouldn't work on Chrome Android" (6.39.15); a workaround for Chrome Android not firing composition end events, which left CodeMirror believing the user was still composing; "Don't override double/triple tap behavior on touch screen devices, so that the mobile selection menu pops up properly" [1]. The bulk of entries concern composition (IME) next to widgets and decorations: "Fix an issue where composition near a widget could get unnecessarily interrupted" and "Fix an issue where changing decorations right before a composition could end up corrupting the visible DOM" [1]. Inference `[likely]`: Marxy's Source marks invisible characters, non-UTF-8 bytes and find hits as decorations, so it has more exposure than a plain editor; test CJK and Samsung/Gboard input with those marks on.

### UXM-02 · Open Android problems are in Chrome's EditContext and autocomplete  `[confirmed]`
In June 2026 a developer reported that on Android WebView, tapping a blank line made the editor scroll unexpectedly; the workaround was `EditorView.EDIT_CONTEXT = false`, and the maintainer shipped a fix: "Work around an issue where Chrome Android scrolled the editor up when tapping an empty line to focus it" [2]. A separate thread reports autocomplete that "gets stuck" and breaks Enter after quick backspacing on Android (including Samsung's keyboard), reported fixed by a later `@codemirror/view` [3]. The changelog also lists a workaround for a Chrome EditContext issue that appears when autocompleting while composing with Samsung's virtual keyboard [1]. Takeaway: pin to the latest view package at build time and re-run an Android IME smoke test on each bump; the Android System WebView version moves independently of the app.

### UXM-03 · iOS WebKit never resizes the viewport for the keyboard  `[confirmed]`
A WebKit bug states: "On WebKit-based mobile browsers (i.e. all browsers on iOS), there remains no option to make the viewport resize to the actual visible region when a virtual keyboard is shown; The keyboard simply overlays the webpage with no option for opt-out" [4]. The bug's thread shows `interactive-widget=resizes-content` not working as expected on iOS [4]. Chrome's own note says its Android viewport changes "do not affect WebView" [5], and the `interactive-widget` property is defined for the viewport meta tag with values resizes-visual, resizes-content, overlays-content [5]. The community reports (search summary, Apple forums thread 800125, not saved as text) say iOS 26 leaves `visualViewport` offsets stale after the keyboard closes in Safari and WKWebView `[likely]`. Capacitor documents `resize` modes `native`, `body`, `ionic`, `none` for iOS only: "native: The whole native Web View will be resized when the keyboard shows/hides. This affects the vh relative unit", and `none`: "Neither the app nor the Web View are resized" [6]. A Tauri-on-iOS community guide (not fetchable) says `window.innerHeight` does not shrink and fixed bottom bars hide under the keyboard `[likely]`.

### UXM-04 · Android WebView resizes the visual viewport from M139, bottom only  `[confirmed]`
Android's WebView insets page says that from M139 the input method editor (IME) "directly resizes the visual viewport", and that the resizing is "only applied to the bottom of the WebView" [7]. So on current Android the same `visualViewport` code as iOS works, whereas the layout viewport (and `100vh`) is not shrunk. Older WebViews and a floating keyboard are exceptions (Android's keyboard doc, search summary: a floating keyboard produces no window insets) `[likely]`.

### UXM-05 · Android adjustResize and edge-to-edge interact badly  `[likely]`
`android:windowSoftInputMode="adjustResize"` is the documented way to receive IME insets in views [8], but the WebView page warns that consuming insets wrongly leaves "ghost padding" after the keyboard hides [7]. Capacitor's keyboard plugin shipped fixes for white space above the keyboard on Android 15+ edge-to-edge (7.0.2) and a SystemBars interaction (8.0.3), per a Capgo skills note that I could not tie to a primary changelog `[unverified]`. No Tauri-specific guidance found.
**Searched:** developer.android.com (WebView insets, keyboard visibility); WebSearch "Tauri Android edge-to-edge keyboard" returned nothing Tauri-specific.

### UXM-06 · What an iPad app receives and the system keeps  `[confirmed]` (Apple chord list) / `[likely]` (delivery to a web view)
Apple's iPad shortcut page assigns, among others: "Command-W: Close a window", "Command-Tab: Switch to the next most recently used app", "Command-Space bar: Show or hide Spotlight", "Command-K: Add a web link" (text-editing), "Globe-M: Show Menu Bar", "Globe-F: Enter or exit full screen" [9] `[confirmed]`. Marxy's desktop chords that collide or risk colliding: Mod+K (the Line) overlaps the text-editing Command-K; Mod+W is not used (Alt+W closes); Mod+Tab-like cycling uses Ctrl+Tab on macOS. Whether a given key reaches a WKWebView `keydown` or a UIKit key command first depends on the host app's responder chain and menu `[likely]`; see UXM-16 for the absence of a list. WebKit history is useful: a bug filed 2018 says `preventDefault` on Cmd+F did not stop Find on iOS ("App key commands, like Command + F, should only be prevented from a key press handler to match Mac and the UIEvents spec") [10]; and since iOS 18.5 some dual-mode Bluetooth devices stop delivering JS key events [11]. Bottom line: test every chord on a real iPad with a Magic Keyboard before assuming it arrives. (A sentence in the first draft about Mod+P and print under the iPadOS 26 menu is dropped: it was `[unverified]`.)

### UXM-07 · iPadOS 26 menu bar: the discovery layer  `[confirmed]`
WWDC25 session 243: "Now a swipe from the top reveals your app's full menu even without a hardware keyboard", the menu "should show all commands from your app, even those without keyboard shortcuts", and "You should also ensure that your app's functionality remains accessible without the menu bar, since the menu bar will not always be present" [12]. Menus defined in storyboards no longer launch; menus must be built programmatically (UIKit) [12]. `UIKeyCommand.repeatBehavior` can be set non-repeatable per command, relevant to Marxy's rule that a held key runs its command once [12]. iA Writer documents the discovery ladder by OS: iPadOS 27 and later tap or hover on the app name in the status bar; iPadOS 26 swipe from the top edge; iPadOS 18 and earlier press and hold Cmd [13]. Implication: Marxy's command registry (each command has a `key`) should export a flat list for a Swift menu builder, so one registry feeds the Line, the menu bar and the verb menu. Needs the shell vector's input on whether Tauri's iOS host allows `UIMenuBuilder` hooks `[unverified]`.

### UXM-08 · iA Writer: palette plus short list, no custom chords on iPad  `[confirmed]`
iA Writer's iPad page lists Quick Search as Shift+Cmd+O and a command palette at Shift+Cmd+P, with "Command Palette shows keyboard shortcuts when a hardware keyboard is connected"; and states "Custom keyboard shortcuts are not supported on iPhone or iPad" and "App and Library navigation shortcuts are not available on iPhone or iPad" [13]. So a mature editor limits mobile chords and leans on search/palette. Marxy's Mod+K/Mod+P Line fits this model.

### UXM-09 · Marxy's page keys have no touch equivalent  `[likely]`
From `docs/keys.md`: single-character keys act "only when the page or nothing has focus" and verbs live in the verb bar and Enter menu [local]. On touch, no key is pressed with the page focused, so `j/k/l/h`, `g g`, `c`, `d`, `t`, `x`, `z` are unreachable unless the verb bar exposes them. The verb bar already "names every verb" per the doc; use it as the touch surface.

### UXM-10 · Obsidian mobile: gesture to palette, toolbar of commands, sidebars  `[likely]`
Forum threads (secondary) describe: swipe down from the top of a note opens the command palette (a configurable quick action), a toolbar row of icons appears above the keyboard while editing and can be customised with any command, and the "Find…" menu item is the command "Search current file" which can be added to that toolbar [14]. Official help page `obsidian.md/help/mobile` did not return text to the saver tool, so the gesture details rest on forum posts `[likely]`.

### UXM-11 · Acode: a two-row extra-keys bar for touch  `[confirmed]`
Acode's docs describe QuickTools as "a customizable toolbar that provides quick access to commonly used keys and symbols, especially useful on touch devices without a physical keyboard", two rows, brackets, symbols, Tab/Ctrl/Esc and arrows, each row swipeable, with a floating toggle [15]. This is the right template for Source's accessory bar.

### UXM-12 · Obsidian ran its Electron-style app on Capacitor, with a reduced surface  `[likely]`
Forum replies identify the mobile app as Capacitor ("I believe the mobile app is based on Capacitor, not Electron like the desktop app") and note most features behave the same because they do not rely on Electron, "export to PDF being a notable exception" [16]. Obsidian's plugin docs state `isDesktopOnly` exists because Node and Electron APIs are not on mobile (search summary; docs page not fetchable as text) `[likely]`. Lesson for Marxy: keep the front end free of shell calls outside `shell/`, as it already is, and treat desktop-only features (external editor, archive reading, SQLite viewer, if the Rust side cannot build) as capability-gated rather than hidden bugs.

### UXM-13 · Touch target size  `[confirmed]`
Android guidance: "at least 48x48dp, separated by 8dp of space or more", about 9 mm [17]. Apple's 44 pt figure is from secondary sources only `[likely]`. Marxy's verb bar and rail buttons should be sized to the larger figure on both.

### UXM-14 · Comparable apps not researched in primary sources  `[absence]`
The search was thin: I had no general search engine for the verification pass, only page fetches. I found nothing usable on 1Writer, Textastic, Runestone's keyboard handling (App Store reviews only: tab does not indent a selection), Markor, Kodex or Documents by Readdle. A native editor (Runestone, Textastic) is not a CM6 comparison anyway; the useful finding is that mature editors on iOS/Android ship an extra-keys row (UXM-11).


**Searched:** WebSearch "Runestone iOS text editor TextKit performance; iA Writer; Textastic iPad" (Runestone App Store and GitHub only); page fetches of github.com/simonbs/Runestone, textasticapp.com and docs.1writerapp.com, grepped for keyboard accessory and extra-key wording (no hits); WebSearch "Acode OR Kodex OR Markor ... extra keys toolbar" (Acode docs only).

### UXM-15 · Phone vs tablet layout  `[likely]`
`using-marxy.md` describes panes, a Rail (Places, Metadata, Outline, Links, Search, Transforms, Export, Versions), a drawer and tabs, with Read beside Source [local]. Inference from Obsidian's and iA's layouts: phone shows one pane and the Rail as a slide-over sheet (swipe from the left edge), Outline as a bottom sheet, tabs as a switcher list; tablet in regular width shows Rail as a persistent side panel and allows two panes (Mod+Alt+\ already means open beside) but never three. The "Column" and measure settings already let a narrow pane centre the page, so Read maps to phone without a separate typeset path.

### UXM-16 · No page lists which chords reach a WKWebView  `[absence]`
Split out of UXM-06. I found no authoritative page, Apple or WebKit, that says which hardware-keyboard chords are delivered to a `keydown` handler in a WKWebView on iPad and which are taken by UIKit or the system first. Only individual bug reports exist (UXM-06 [10][11]).
**Searched:** WebKit Bugzilla (bugs 191768 and 301563); Apple Support, "Learn iPad keyboard shortcuts" (102393); WWDC25 session 243 page; Apple developer forums via search summaries. Not searched: the WebKit source for `UIKeyCommand` handling, and Tauri's or Capacitor's issue trackers for iOS key events.

## Options compared
| Option | Fit | Cost | Risk | Verdict |
|---|---|---|---|---|
| Reader-first, light edits (verb bar, block edit, tick task), Source on demand | Matches Marxy's identity (bytes are the document, verbs) | Low: reuses Read and verb bar | Verb bar must be touch-sized | **Recommended for phone** |
| Full editor (CM6 as the landing view) | Familiar but not Marxy's strength | Medium: IME and keyboard work everywhere | CM6 mobile long tail; Source decorations next to caret | Later, tablet only |
| Read-only viewer | Smallest | Lowest | Loses edit and tick; no reason to drop CM6 once built | Fallback for a first spike |
| Keyboard avoidance via `interactive-widget` | Works on Chrome Android only | Trivial | Does nothing on iOS | No |
| Keyboard avoidance via `visualViewport` JS | Works on both | One module | iOS 26 stale offsets | **Yes** |
| Keyboard avoidance via Capacitor `resize` mode | Only if Capacitor is chosen | Plugin dependency | Per-version regressions | Only as fallback |

## Open questions
- Which of Marxy's chords reach WKWebView on iPad inside a Tauri iOS host versus a Capacitor host (vector 08), especially with the iPadOS 26 default menu present? Needs a device test with a hardware keyboard.
- Can Tauri's iOS template host a programmatic `UIMenuBuilder` menu and `UIKeyCommand`s? (cross-link vector 01)
- iOS 26 `visualViewport` stale offsets: fixed in 26.x? Not confirmed.
- Android: no device on record; emulator IME behaviour (Gboard, Samsung) differs from real keyboards.
- Text selection on touch inside Read (not CM6): Marxy's byte-range ranges depend on DOM selection; touch handles on a custom-rendered page need a test.

## Cross-links
- 01 tauri-mobile: UIMenuBuilder, key commands, status of iOS keyboard issues in Tauri.
- 04 mobile-webviews: WebView versions (M139 behaviour), `visualViewport`, selection and scrolling in WKWebView.
- 08 alternatives: Capacitor Keyboard plugin modes versus a custom `visualViewport` module; Obsidian's Capacitor precedent.
- 02/03 files: light-edit flows depend on save semantics (security-scoped URLs, SAF).

## Sources
1. @codemirror/view CHANGELOG (to 6.43.0, 2026-05-14), via jsDelivr — https://cdn.jsdelivr.net/npm/@codemirror/view@6.43.0/CHANGELOG.md (accessed 2026-12-17) — mobile and composition fixes
2. "The unusual scrolls on Android Webview", discuss.codemirror.net, June 2026 — https://discuss.codemirror.net/t/the-unusual-scrolls-on-android-webview/9807 (accessed 2026-12-17) — EditContext scroll bug and fix
3. "Autocomplete gets stuck ... on Android", discuss.codemirror.net — https://discuss.codemirror.net/t/autocomplete-gets-stuck-and-permanently-breaks-enter-key-when-quickly-backspacing-on-android/9514 (accessed 2026-12-17) — Android autocomplete bug
4. WebKit Bugzilla 259770 — https://bugs.webkit.org/show_bug.cgi?id=259770 (accessed 2026-12-17) — iOS keyboard overlays, no opt-out
5. Chrome for Developers, "Prepare for viewport resize behavior changes coming to Chrome on Android" — https://developer.chrome.com/blog/viewport-resize-behavior (accessed 2026-12-17) — interactive-widget, WebView note
6. Capacitor Keyboard API — https://capacitorjs.com/docs/apis/keyboard (accessed 2026-12-17) — resize modes
7. Android Developers, "Understand window insets in WebView" — https://developer.android.com/develop/ui/views/layout/webapps/understand-window-insets?hl=en (accessed 2026-12-17) — M139 IME visual viewport resize, ghost padding
8. Android Developers, "Control and animate the software keyboard" — https://developer.android.com/develop/ui/views/layout/sw-keyboard (accessed 2026-12-17) — adjustResize
9. Apple Support, "Learn iPad keyboard shortcuts" — https://support.apple.com/en-us/102393 (accessed 2026-12-17) — system chords
10. WebKit Bugzilla 191768 — https://bugs.webkit.org/show_bug.cgi?id=191768 (accessed 2026-12-17) — preventDefault on app key commands on iOS
11. WebKit Bugzilla 301563 — https://bugs.webkit.org/show_bug.cgi?id=301563 (accessed 2026-12-17) — key events not firing for some Bluetooth devices
12. Apple WWDC25 session 243 — https://developer.apple.com/videos/play/wwdc2025/243/ (accessed 2026-12-17) — iPadOS 26 menu bar
13. iA Writer support, "Keyboard Shortcuts iPad" — https://ia.net/writer/support/basics/shortcuts/keyboard-shortcuts-ipad (accessed 2026-12-17) — palette, menu-bar discovery, no custom chords
14. Obsidian Forum, "Is there a quick way to open Find... on mobile" — https://forum.obsidian.md/t/mobile-is-there-a-quick-way-to-open-find-command-on-mobile-to-search-for-text-on-a-note/65960 (accessed 2026-12-17) — secondary: toolbar commands
15. Acode Docs, QuickTools — https://docs.acode.app/user-guide/quicktools (accessed 2026-12-17) — extra-keys toolbar
16. Obsidian Forum, "What technology obsidian mobile is developed with?" — https://forum.obsidian.md/t/what-technology-obsidian-mobile-is-developed-with/40125 (accessed 2026-12-17) — Capacitor, PDF exception (secondary)
17. Android Accessibility Help, "Touch target size" — https://support.google.com/accessibility/android/answer/7101858 (accessed 2026-12-17) — 48dp, 8dp
